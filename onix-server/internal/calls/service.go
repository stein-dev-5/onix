// Package calls owns the call lifecycle and server-side per-second billing.
//
//	client POST /calls            → ringing  (operator gets WS + push "call.incoming")
//	operator accept               → active   (billed every second of talk)
//	operator decline              → declined
//	client cancel while ringing   → canceled
//	nobody answers in RingTimeout → missed
//	either side ends / no money   → ended
package calls

import (
	"context"
	"errors"
	"log/slog"
	"strconv"
	"sync"
	"time"

	"github.com/google/uuid"

	"onix/server/internal/model"
	"onix/server/internal/push"
	"onix/server/internal/realtime"
	"onix/server/internal/store"
)

var (
	ErrForbidden = errors.New("not a participant")
	ErrBadState  = errors.New("call is not in a valid state for this action")
)

type Service struct {
	store       *store.Store
	hub         *realtime.Hub
	push        *push.Sender
	ice         []model.ICEServer
	ringTimeout time.Duration
	feePercent  int64
	interval    time.Duration // how often elapsed seconds are charged
	minStart    int           // seconds of talk the client must afford to start a call

	// Optional: counts unanswered calls per operator (auto-offline).
	Missed interface {
		MissedCall(ctx context.Context, operatorID string)
	}

	mu      sync.Mutex
	billing map[string]context.CancelFunc
	ringing map[string]*time.Timer
	wg      sync.WaitGroup
}

type Options struct {
	RingTimeout     time.Duration
	FeePercent      int64
	BillingInterval time.Duration
	MinStartSeconds int
}

func NewService(st *store.Store, hub *realtime.Hub, ps *push.Sender, ice []model.ICEServer, o Options) *Service {
	if len(ice) == 0 {
		ice = []model.ICEServer{{URLs: "stun:stun.l.google.com:19302"}}
	}
	return &Service{
		store: st, hub: hub, push: ps, ice: ice,
		ringTimeout: o.RingTimeout, feePercent: o.FeePercent, interval: o.BillingInterval, minStart: o.MinStartSeconds,
		billing: map[string]context.CancelFunc{},
		ringing: map[string]*time.Timer{},
	}
}

// Start: calls cannot survive a restart (no billing loop owns them), so close them.
func (s *Service) Start(ctx context.Context) error {
	ids, err := s.store.CloseStaleCalls(ctx)
	if len(ids) > 0 {
		slog.Warn("closed calls left over from previous run", "count", len(ids))
	}
	for _, id := range ids {
		s.event(id, "server", "server_restart", nil)
	}
	return err
}

// Shutdown stops billing loops and waits for in-flight charges.
func (s *Service) Shutdown() {
	s.mu.Lock()
	for _, cancel := range s.billing {
		cancel()
	}
	for _, t := range s.ringing {
		t.Stop()
	}
	s.mu.Unlock()
	s.wg.Wait()
}

type Started struct {
	Call *model.Call `json:"call"`
	Join *model.Join `json:"join"`
}

func (s *Service) Create(ctx context.Context, clientID, operatorID, kind string) (*Started, error) {
	channel := "onix_" + uuid.NewString()
	fees, err := s.store.FeeSettings(ctx, s.feePercent)
	if err != nil {
		return nil, err
	}
	call, err := s.store.CreateCall(ctx, clientID, operatorID, kind, channel, s.minStart, fees["calls"])
	if err != nil {
		return nil, err
	}
	join := s.joinInfo(call.ID)

	s.mu.Lock()
	s.ringing[call.ID] = time.AfterFunc(s.ringTimeout, func() { s.expire(call.ID) })
	s.mu.Unlock()

	s.event(call.ID, "server", "created", map[string]any{"kind": call.Kind, "pricePerMinute": call.PricePerMinute})
	delivered := s.hub.Send(operatorID, realtime.Event{Type: "call.incoming", Data: call})
	s.event(call.ID, "server", "incoming_sent", map[string]any{"websockets": delivered})
	title := "Входящий звонок"
	if call.Kind == "video" {
		title = "Входящий видеозвонок"
	}
	go func() {
		n := s.push.Notify(context.Background(), operatorID, title, call.ClientName+" хочет с вами поговорить", map[string]string{
			"type":       "call.incoming",
			"callId":     call.ID,
			"kind":       call.Kind,
			"clientName": call.ClientName,
			"price":      strconv.FormatInt(call.PricePerMinute, 10),
			"expiresAt":  strconv.FormatInt(time.Now().Add(s.ringTimeout).UnixMilli(), 10),
		}, s.ringTimeout)
		s.event(call.ID, "server", "push_sent", map[string]any{"devices": n, "pushEnabled": s.push.Enabled()})
	}()

	return &Started{Call: call, Join: join}, nil
}

func (s *Service) Accept(ctx context.Context, operatorID, callID string) (*Started, error) {
	if err := s.ensureRole(ctx, callID, operatorID, false); err != nil {
		return nil, err
	}
	call, err := s.store.Transition(ctx, callID, []string{model.CallRinging}, model.CallActive, "")
	if err != nil {
		return nil, mapState(err)
	}
	s.stopRinging(callID)
	s.dismissIncoming(call)
	s.event(callID, "operator", "accepted", nil)
	if err := s.store.ResetMissed(ctx, operatorID); err != nil {
		slog.Error("reset missed", "err", err)
	}
	join := s.joinInfo(call.ID)
	s.hub.Send(call.ClientID, realtime.Event{Type: "call.accepted", Data: call})
	s.startBilling(call.ID)
	return &Started{Call: call, Join: join}, nil
}

func (s *Service) Decline(ctx context.Context, operatorID, callID string) (*model.Call, error) {
	if err := s.ensureRole(ctx, callID, operatorID, false); err != nil {
		return nil, err
	}
	call, err := s.store.Transition(ctx, callID, []string{model.CallRinging}, model.CallDeclined, "declined")
	if err != nil {
		return nil, mapState(err)
	}
	s.stopRinging(callID)
	s.dismissIncoming(call)
	s.event(callID, "operator", "declined", nil)
	s.hub.Send(call.ClientID, realtime.Event{Type: "call.declined", Data: call})
	return call, nil
}

// End hangs up from either side. While ringing, a client hang-up is a cancel
// and an operator hang-up is a decline.
func (s *Service) End(ctx context.Context, userID, callID string) (*model.Call, error) {
	call, err := s.store.CallByID(ctx, callID)
	if err != nil {
		return nil, err
	}
	if userID != call.ClientID && userID != call.OperatorID {
		return nil, ErrForbidden
	}
	switch call.Status {
	case model.CallRinging:
		if userID == call.OperatorID {
			return s.Decline(ctx, userID, callID)
		}
		return s.finish(ctx, callID, []string{model.CallRinging}, model.CallCanceled, "canceled")
	case model.CallActive:
		reason, source := "hangup_client", "client"
		if userID == call.OperatorID {
			reason, source = "hangup_operator", "operator"
		}
		s.event(callID, source, "hangup", nil)
		// Charge the seconds since the last tick so the caller pays exactly what was used.
		if _, err := s.store.BillElapsed(ctx, callID, s.feePercent); err != nil && !errors.Is(err, store.ErrConflict) {
			slog.Error("final bill", "call", callID, "err", err)
		}
		return s.finish(ctx, callID, []string{model.CallActive}, model.CallEnded, reason)
	default:
		return call, nil // already over: idempotent
	}
}

// Join returns the ICE servers for a participant of a live call.
func (s *Service) Join(ctx context.Context, userID, callID string) (*model.Join, error) {
	call, err := s.store.CallByID(ctx, callID)
	if err != nil {
		return nil, err
	}
	if userID != call.ClientID && userID != call.OperatorID {
		return nil, ErrForbidden
	}
	if call.Status != model.CallRinging && call.Status != model.CallActive {
		return nil, ErrBadState
	}
	s.event(callID, sourceOf(call, userID), "ice_issued", nil)
	return s.joinInfo(call.ID), nil
}

func (s *Service) joinInfo(callID string) *model.Join {
	return &model.Join{CallID: callID, IceServers: s.ice}
}

// AdminEnd lets support stop a stuck or abusive call. Billing is settled to the second.
func (s *Service) AdminEnd(ctx context.Context, adminID, callID, note string) (*model.Call, error) {
	call, err := s.store.CallByID(ctx, callID)
	if err != nil {
		return nil, err
	}
	s.event(callID, "admin", "admin_end", map[string]any{"adminId": adminID, "note": note})
	switch call.Status {
	case model.CallRinging:
		return s.finish(ctx, callID, []string{model.CallRinging}, model.CallCanceled, "admin")
	case model.CallActive:
		if _, err := s.store.BillElapsed(ctx, callID, s.feePercent); err != nil && !errors.Is(err, store.ErrConflict) {
			slog.Error("final bill", "call", callID, "err", err)
		}
		return s.finish(ctx, callID, []string{model.CallActive}, model.CallEnded, "admin")
	default:
		return call, nil
	}
}

// AddClientEvent stores a diagnostic event reported by a participant's app.
func (s *Service) AddClientEvent(ctx context.Context, userID, callID, typ string, details map[string]any) error {
	call, err := s.store.CallByID(ctx, callID)
	if err != nil {
		return err
	}
	if userID != call.ClientID && userID != call.OperatorID {
		return ErrForbidden
	}
	source := sourceOf(call, userID)
	if n, err := s.store.CountCallEvents(ctx, callID, source); err != nil || n >= 100 {
		return err // silently cap noisy clients
	}
	return s.store.AddCallEvent(ctx, callID, source, typ, details)
}

func sourceOf(call *model.Call, userID string) string {
	if userID == call.OperatorID {
		return "operator"
	}
	return "client"
}

// event appends to the call's support timeline; failures are logged, never fatal.
func (s *Service) event(callID, source, typ string, details map[string]any) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := s.store.AddCallEvent(ctx, callID, source, typ, details); err != nil {
		slog.Error("call event", "call", callID, "type", typ, "err", err)
	}
}

func (s *Service) finish(ctx context.Context, callID string, from []string, to, reason string) (*model.Call, error) {
	call, err := s.store.Transition(ctx, callID, from, to, reason)
	if err != nil {
		return nil, mapState(err)
	}
	s.stopRinging(callID)
	s.dismissIncoming(call)
	s.stopBilling(callID)
	s.event(callID, "server", to, map[string]any{"reason": reason, "billedSeconds": call.BilledSeconds, "total": call.Total})
	ev := realtime.Event{Type: "call.ended", Data: call}
	if to == model.CallCanceled {
		ev.Type = "call.canceled"
	}
	s.hub.Send(call.ClientID, ev)
	s.hub.Send(call.OperatorID, ev)
	return call, nil
}

func (s *Service) expire(callID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	call, err := s.store.Transition(ctx, callID, []string{model.CallRinging}, model.CallMissed, "no_answer")
	s.mu.Lock()
	delete(s.ringing, callID)
	s.mu.Unlock()
	if err != nil {
		return // answered or canceled in the meantime
	}
	s.dismissIncoming(call)
	s.event(callID, "server", "missed", map[string]any{"ringSeconds": int(s.ringTimeout.Seconds())})
	ev := realtime.Event{Type: "call.missed", Data: call}
	s.hub.Send(call.ClientID, ev)
	s.hub.Send(call.OperatorID, ev)
	if s.Missed != nil {
		s.Missed.MissedCall(ctx, call.OperatorID)
	}
}

func (s *Service) startBilling(callID string) {
	ctx, cancel := context.WithCancel(context.Background())
	s.mu.Lock()
	s.billing[callID] = cancel
	s.mu.Unlock()

	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		ticker := time.NewTicker(s.interval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
			if !s.charge(ctx, callID) {
				return
			}
		}
	}()
}

// charge bills the seconds elapsed since the last tick; returns false when the loop must stop.
func (s *Service) charge(ctx context.Context, callID string) bool {
	if ctx.Err() != nil {
		return false
	}
	res, err := s.store.BillElapsed(ctx, callID, s.feePercent)
	if err == nil {
		c := res.Call
		s.hub.Send(c.ClientID, realtime.Event{Type: "call.billed", Data: map[string]any{
			"call": c, "balance": res.Balance, "feePercent": c.FeePercent,
			// How long the balance lasts, so the app can warn before the call drops.
			"secondsLeft": model.AffordableSeconds(c.PricePerMinute, c.BilledSeconds, res.Balance) - c.BilledSeconds,
		}})
		s.hub.Send(c.OperatorID, realtime.Event{Type: "call.billed", Data: map[string]any{"call": c, "feePercent": c.FeePercent}})
		if !res.Exhausted {
			return true
		}
	}
	switch {
	case err == nil:
		s.event(callID, "server", "insufficient_funds", map[string]any{"balance": res.Balance, "billedSeconds": res.Call.BilledSeconds})
		fctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if _, err := s.finish(fctx, callID, []string{model.CallActive}, model.CallEnded, "insufficient_funds"); err != nil {
			slog.Error("end call on insufficient funds", "call", callID, "err", err)
		}
		return false
	case errors.Is(err, store.ErrConflict), errors.Is(err, context.Canceled):
		return false
	default:
		// Transient DB error: keep the call up and retry on the next tick.
		slog.Error("bill", "call", callID, "err", err)
		s.event(callID, "server", "billing_error", map[string]any{"error": err.Error()})
		return true
	}
}

func (s *Service) stopBilling(callID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if cancel, ok := s.billing[callID]; ok {
		cancel()
		delete(s.billing, callID)
	}
}

func (s *Service) stopRinging(callID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if t, ok := s.ringing[callID]; ok {
		t.Stop()
		delete(s.ringing, callID)
	}
}

func (s *Service) ensureRole(ctx context.Context, callID, userID string, client bool) error {
	call, err := s.store.CallByID(ctx, callID)
	if err != nil {
		return err
	}
	if (client && call.ClientID != userID) || (!client && call.OperatorID != userID) {
		return ErrForbidden
	}
	return nil
}

func mapState(err error) error {
	if errors.Is(err, store.ErrConflict) {
		return ErrBadState
	}
	return err
}

func (s *Service) dismissIncoming(call *model.Call) {
	go s.push.Notify(context.Background(), call.OperatorID, "", "", map[string]string{"type": "call.dismiss", "callId": call.ID}, time.Minute)
}
