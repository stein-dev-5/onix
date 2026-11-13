package store

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"onix/server/internal/model"
)

const callColumns = `
	c.id, c.channel, c.client_id, cu.name, cu.avatar_url, c.operator_id, ou.name, ou.avatar_url,
	c.kind, c.status, c.price_per_minute, c.billed_seconds, c.total, c.operator_share, c.end_reason,
	c.created_at, c.started_at, c.ended_at, EXISTS (SELECT 1 FROM reviews r WHERE r.call_id = c.id), c.refunded,c.fee_percent`

const callFrom = ` FROM calls c JOIN users cu ON cu.id = c.client_id JOIN users ou ON ou.id = c.operator_id `

func scanCall(row pgx.Row) (*model.Call, error) {
	var c model.Call
	var created time.Time
	var started, ended *time.Time
	err := row.Scan(&c.ID, &c.Channel, &c.ClientID, &c.ClientName, &c.ClientAvatar, &c.OperatorID, &c.OperatorName,
		&c.OperatorAvatar, &c.Kind, &c.Status, &c.PricePerMinute, &c.BilledSeconds, &c.Total, &c.OperatorShare,
		&c.EndReason, &created, &started, &ended, &c.Reviewed, &c.Refunded, &c.FeePercent)
	if err != nil {
		return nil, notFound(err)
	}
	c.CreatedAt = model.Millis(created)
	c.StartedAt = model.MillisPtr(started)
	c.EndedAt = model.MillisPtr(ended)
	return &c, nil
}

func (s *Store) CallByID(ctx context.Context, id string) (*model.Call, error) {
	return scanCall(s.db.QueryRow(ctx, `SELECT `+callColumns+callFrom+`WHERE c.id = $1`, id))
}

func (s *Store) CallsForUser(ctx context.Context, userID string, limit int) ([]model.Call, error) {
	rows, err := s.db.Query(ctx, `SELECT `+callColumns+callFrom+
		`WHERE c.client_id = $1 OR c.operator_id = $1 ORDER BY c.created_at DESC LIMIT $2`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Call{}
	for rows.Next() {
		c, err := scanCall(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *c)
	}
	return out, rows.Err()
}

// CreateCall validates both parties and inserts a ringing call.
// minStartSeconds: how many seconds of talk the client must be able to pay for.
func (s *Store) CreateCall(ctx context.Context, clientID, operatorID, kind, channel string, minStartSeconds int, fees ...int64) (*model.Call, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	if _, err = tx.Exec(ctx, `SELECT id FROM users WHERE id IN ($1,$2) AND blocked_at IS NULL ORDER BY id FOR KEY SHARE`, clientID, operatorID); err != nil {
		return nil, err
	}
	var online bool
	var price int64
	err = tx.QueryRow(ctx, `SELECT online, price_per_minute FROM operator_profiles WHERE user_id = $1 AND verification_status='approved' AND accepts_calls AND EXISTS(SELECT 1 FROM users u WHERE u.id=operator_profiles.user_id AND u.blocked_at IS NULL) FOR SHARE`,
		operatorID).Scan(&online, &price)
	if err != nil {
		return nil, notFound(err)
	}
	if !online {
		return nil, ErrConflict
	}
	var balance int64
	if err := tx.QueryRow(ctx, `SELECT balance FROM users WHERE id = $1 AND role = 'client' AND blocked_at IS NULL`, clientID).Scan(&balance); err != nil {
		return nil, notFound(err)
	}
	if balance < model.CostFor(price, minStartSeconds) {
		return nil, ErrInsufficientFunds
	}

	fee := int64(0)
	if len(fees) > 0 {
		fee = fees[0]
	}
	var id string
	err = tx.QueryRow(ctx,
		`INSERT INTO calls (channel, client_id, operator_id, kind, status, price_per_minute, fee_percent)
		 VALUES ($1, $2, $3, $4, 'ringing', $5, $6) RETURNING id`,
		channel, clientID, operatorID, kind, price, fee).Scan(&id)
	if uniqueViolation(err, "") {
		return nil, ErrBusy
	}
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.CallByID(ctx, id)
}

// Transition moves a call from one of `from` statuses to `to`. Returns ErrConflict if
// the call is not in an allowed state (e.g. already ended by the other side).
func (s *Store) Transition(ctx context.Context, callID string, from []string, to, reason string) (*model.Call, error) {
	var q string
	switch to {
	case model.CallActive:
		q = `UPDATE calls SET status = $2, started_at = now() WHERE id = $1 AND status = ANY($3)`
	default:
		q = `UPDATE calls SET status = $2, ended_at = now(), end_reason = NULLIF($4, '') WHERE id = $1 AND status = ANY($3)`
	}
	args := []any{callID, to, from}
	if to != model.CallActive {
		args = append(args, reason)
	}
	tag, err := s.db.Exec(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrConflict
	}
	return s.CallByID(ctx, callID)
}

type BillResult struct {
	Call    *model.Call
	Balance int64
	// Exhausted: the client cannot pay for the next second; the call must end.
	Exhausted bool
}

// BillElapsed charges an active call up to the current second in one transaction:
// client balance ↓, operator earnings ↑, call totals ↑, call transaction upserted.
// If the balance runs out it charges every second it can and sets Exhausted.
// Returns ErrConflict if the call is no longer active.
func (s *Store) BillElapsed(ctx context.Context, callID string, feePercent int64) (*BillResult, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var (
		clientID, operatorID, operatorName, kind string
		price, total, share                      int64
		billed, elapsed                          int
	)
	err = tx.QueryRow(ctx,
		`SELECT c.client_id, c.operator_id, ou.name, c.kind, c.price_per_minute, c.total, c.operator_share,
		        c.billed_seconds, floor(extract(epoch FROM now() - c.started_at))::int, c.fee_percent
		 FROM calls c JOIN users ou ON ou.id = c.operator_id
		 WHERE c.id = $1 AND c.status = 'active' FOR UPDATE OF c`, callID).
		Scan(&clientID, &operatorID, &operatorName, &kind, &price, &total, &share, &billed, &elapsed, &feePercent)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrConflict
	}
	if err != nil {
		return nil, err
	}

	var balance int64
	if err := tx.QueryRow(ctx, `SELECT balance FROM users WHERE id = $1 FOR UPDATE`, clientID).Scan(&balance); err != nil {
		return nil, err
	}

	target := max(elapsed, billed)
	paid := min(target, model.AffordableSeconds(price, billed, balance))
	newTotal := model.CostFor(price, paid)
	delta := newTotal - total
	newShare := model.OperatorShare(newTotal, feePercent)
	balance -= delta

	if paid > billed {
		if _, err := tx.Exec(ctx, `UPDATE users SET balance = balance - $2 WHERE id = $1`, clientID, delta); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `UPDATE operator_profiles SET earned = earned + $2 WHERE user_id = $1`,
			operatorID, newShare-share); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `UPDATE calls SET billed_seconds = $2, total = $3, operator_share = $4 WHERE id = $1`,
			callID, paid, newTotal, newShare); err != nil {
			return nil, err
		}
		title := "Звонок · " + operatorName
		if kind == "video" {
			title = "Видеозвонок · " + operatorName
		}
		if _, err := tx.Exec(ctx,
			`INSERT INTO transactions (user_id, type, amount, title, call_id) VALUES ($1, 'call', $2, $3, $4)
			 ON CONFLICT (call_id) DO UPDATE SET amount = EXCLUDED.amount`,
			clientID, -newTotal, title, callID); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	call, err := s.CallByID(ctx, callID)
	if err != nil {
		return nil, err
	}
	nextSecond := model.CostFor(price, paid+1) - newTotal
	return &BillResult{Call: call, Balance: balance, Exhausted: paid < target || balance < nextSecond}, nil
}

// CloseStaleCalls ends calls left live by a previous process (crash or restart).
func (s *Store) CloseStaleCalls(ctx context.Context) ([]string, error) {
	rows, err := s.db.Query(ctx, `UPDATE calls SET
		status = CASE WHEN status = 'active' THEN 'ended' ELSE 'missed' END,
		end_reason = 'server_restart', ended_at = now()
		WHERE status IN ('ringing', 'active') RETURNING id`)
	if err != nil {
		return nil, fmt.Errorf("close stale calls: %w", err)
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func notFound(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}
