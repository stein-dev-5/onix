// Package presence takes operators offline when they are clearly not there:
//
//   - their app has had no live connection for Grace (closed, no network, phone off);
//   - they left MissedLimit incoming calls in a row unanswered.
//
// Clients then never call someone who cannot pick up. The operator gets a push
// explaining why, and the decision is written to the audit log.
package presence

import (
	"context"
	"log/slog"
	"strconv"
	"sync"
	"time"

	"onix/server/internal/push"
	"onix/server/internal/realtime"
	"onix/server/internal/store"
)

const (
	ReasonDisconnected = "disconnected"
	ReasonMissedCalls  = "missed_calls"
)

type Watcher struct {
	store *store.Store
	hub   *realtime.Hub
	push  interface {
		Notify(context.Context, string, string, string, map[string]string, time.Duration) int
		CanWakeNative(context.Context, string) (bool, error)
	}
	grace       time.Duration
	missedLimit int

	mu     sync.Mutex
	timers map[string]*time.Timer
}

func New(st *store.Store, hub *realtime.Hub, ps *push.Sender, grace time.Duration, missedLimit int) *Watcher {
	w := &Watcher{store: st, hub: hub, push: ps, grace: grace, missedLimit: missedLimit, timers: map[string]*time.Timer{}}
	hub.OnPresence = w.onPresence
	return w
}

// Start schedules a check for operators left online by a previous run: nobody
// is connected right after a restart, so each gets the usual grace period.
func (w *Watcher) Start(ctx context.Context) error {
	if w.grace <= 0 {
		return nil
	}
	ids, err := w.store.OnlineOperatorIDs(ctx)
	if err != nil {
		return err
	}
	for _, id := range ids {
		w.schedule(id)
	}
	return nil
}

func (w *Watcher) Stop() {
	w.mu.Lock()
	defer w.mu.Unlock()
	for id, t := range w.timers {
		t.Stop()
		delete(w.timers, id)
	}
}

// Watch starts the grace timer for an operator who just went online without a
// live connection (e.g. toggled online and immediately closed the app).
func (w *Watcher) Watch(operatorID string) {
	if !w.hub.Online(operatorID) {
		w.schedule(operatorID)
	}
}

func (w *Watcher) onPresence(userID string, connected bool) {
	if connected {
		w.cancel(userID)
		return
	}
	w.schedule(userID)
}

func (w *Watcher) schedule(userID string) {
	if w.grace <= 0 {
		return
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if t, ok := w.timers[userID]; ok {
		t.Stop()
	}
	w.timers[userID] = time.AfterFunc(w.grace, func() { w.check(userID) })
}

func (w *Watcher) cancel(userID string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if t, ok := w.timers[userID]; ok {
		t.Stop()
		delete(w.timers, userID)
	}
}

func (w *Watcher) check(userID string) {
	w.cancel(userID)
	if w.hub.Online(userID) {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	// A call may be mid-reconnect; never pull someone out of a live call.
	if live, err := w.store.LiveCallIDs(ctx, userID); err != nil || len(live) > 0 {
		if err == nil {
			w.schedule(userID)
		}
		return
	}
	// An opted-in native device is reachable by FCM even without a WebSocket.
	// Missed-call protection still switches it offline if the user does not answer.
	if awake, err := w.push.CanWakeNative(ctx, userID); err != nil {
		w.schedule(userID)
		return
	} else if awake {
		w.schedule(userID)
		return
	}
	w.TakeOffline(ctx, userID, ReasonDisconnected, map[string]any{"graceSeconds": int(w.grace.Seconds())})
}

// MissedCall counts an unanswered call and takes the operator offline at the limit.
func (w *Watcher) MissedCall(ctx context.Context, operatorID string) {
	if w.missedLimit <= 0 {
		return
	}
	n, err := w.store.IncrementMissed(ctx, operatorID)
	if err != nil {
		slog.Error("count missed call", "operator", operatorID, "err", err)
		return
	}
	if n >= w.missedLimit {
		w.TakeOffline(ctx, operatorID, ReasonMissedCalls, map[string]any{"missedInRow": n})
	}
}

// TakeOffline switches the operator off, tells them why and records it.
func (w *Watcher) TakeOffline(ctx context.Context, operatorID, reason string, details map[string]any) {
	changed, err := w.store.TakeOffline(ctx, operatorID)
	if err != nil {
		slog.Error("auto offline", "operator", operatorID, "err", err)
		return
	}
	if !changed {
		return
	}
	details["reason"] = reason
	if err := w.store.Audit(ctx, "", "operator.auto_offline", operatorID, details); err != nil {
		slog.Error("audit auto offline", "err", err)
	}
	slog.Info("operator taken offline", "operator", operatorID, "reason", reason)

	body := "Приложение было недоступно, поэтому мы скрыли вас из списка. Включите статус, когда будете готовы."
	if reason == ReasonMissedCalls {
		body = "Вы пропустили " + strconv.Itoa(w.missedLimit) + " звонка подряд, поэтому мы скрыли вас из списка."
	}
	w.hub.Send(operatorID, realtime.Event{Type: "operator.auto_offline", Data: map[string]string{"reason": reason, "message": body}})
	go w.push.Notify(context.Background(), operatorID, "Вы не в сети", body,
		map[string]string{"type": "operator.auto_offline", "reason": reason}, time.Hour)
}
