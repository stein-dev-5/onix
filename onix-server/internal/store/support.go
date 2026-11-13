package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"onix/server/internal/model"
)

var (
	ErrAlreadyReported = errors.New("already reported")
	ErrRefundTooLarge  = errors.New("refund exceeds what was paid")
	ErrNegativeBalance = errors.New("balance would become negative")
)

// ─── Call timeline ───────────────────────────────────────────────────────────

func (s *Store) AddCallEvent(ctx context.Context, callID, source, typ string, details map[string]any) error {
	if details == nil {
		details = map[string]any{}
	}
	raw, err := json.Marshal(details)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(ctx, `INSERT INTO call_events (call_id, source, type, details) VALUES ($1, $2, $3, $4)`,
		callID, source, typ, raw)
	return err
}

// CountCallEvents counts events a participant reported for a call (abuse guard).
func (s *Store) CountCallEvents(ctx context.Context, callID, source string) (int, error) {
	var n int
	err := s.db.QueryRow(ctx, `SELECT count(*) FROM call_events WHERE call_id = $1 AND source = $2`, callID, source).Scan(&n)
	return n, err
}

func (s *Store) CallEvents(ctx context.Context, callID string) ([]model.CallEvent, error) {
	rows, err := s.db.Query(ctx,
		`SELECT id, at, source, type, details FROM call_events WHERE call_id = $1 ORDER BY at, id`, callID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.CallEvent{}
	for rows.Next() {
		var e model.CallEvent
		var at time.Time
		var raw []byte
		if err := rows.Scan(&e.ID, &at, &e.Source, &e.Type, &raw); err != nil {
			return nil, err
		}
		e.At = model.Millis(at)
		_ = json.Unmarshal(raw, &e.Details)
		out = append(out, e)
	}
	return out, rows.Err()
}

// ─── Reports ─────────────────────────────────────────────────────────────────

// CreateReport files a complaint by a participant about the other side of a finished call.
func (s *Store) CreateReport(ctx context.Context, reporterID, callID, reason, comment string) (string, error) {
	var clientID, operatorID, status string
	err := s.db.QueryRow(ctx, `SELECT client_id, operator_id, status FROM calls WHERE id = $1`, callID).
		Scan(&clientID, &operatorID, &status)
	if err != nil {
		return "", notFound(err)
	}
	reported := operatorID
	switch reporterID {
	case clientID:
	case operatorID:
		reported = clientID
	default:
		return "", ErrNotFound
	}
	if status == model.CallRinging || status == model.CallActive {
		return "", ErrConflict
	}
	var id string
	err = s.db.QueryRow(ctx,
		`INSERT INTO reports (call_id, reporter_id, reported_id, reason, comment)
		 VALUES ($1, $2, $3, $4, NULLIF($5, '')) RETURNING id`,
		callID, reporterID, reported, reason, comment).Scan(&id)
	if uniqueViolation(err, "") {
		return "", ErrAlreadyReported
	}
	return id, err
}

const reportColumns = `
	r.id, r.call_id, r.reporter_id, ru.name, ru.role, r.reported_id, pu.name, r.reason, r.comment, r.status,
	r.resolution, r.refund_amount, r.created_at, r.resolved_at, c.total, c.billed_seconds, c.refunded`

const reportFrom = ` FROM reports r
	JOIN users ru ON ru.id = r.reporter_id
	JOIN users pu ON pu.id = r.reported_id
	JOIN calls c ON c.id = r.call_id `

func scanReport(row pgx.Row) (*model.Report, error) {
	var r model.Report
	var created time.Time
	var resolved *time.Time
	if err := row.Scan(&r.ID, &r.CallID, &r.ReporterID, &r.ReporterName, &r.ReporterRole, &r.ReportedID, &r.ReportedName,
		&r.Reason, &r.Comment, &r.Status, &r.Resolution, &r.RefundAmount, &created, &resolved,
		&r.CallTotal, &r.CallSeconds, &r.CallRefunded); err != nil {
		return nil, notFound(err)
	}
	r.CreatedAt = model.Millis(created)
	r.ResolvedAt = model.MillisPtr(resolved)
	return &r, nil
}

func (s *Store) Reports(ctx context.Context, status string, limit int) ([]model.Report, error) {
	q := `SELECT ` + reportColumns + reportFrom
	args := []any{limit}
	if status != "" {
		q += `WHERE r.status = $2 `
		args = append(args, status)
	}
	// Open reports: oldest first (a queue). Others: newest first.
	if status == "open" {
		q += `ORDER BY r.created_at LIMIT $1`
	} else {
		q += `ORDER BY r.created_at DESC LIMIT $1`
	}
	rows, err := s.db.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Report{}
	for rows.Next() {
		r, err := scanReport(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *r)
	}
	return out, rows.Err()
}

func (s *Store) ReportByID(ctx context.Context, id string) (*model.Report, error) {
	return scanReport(s.db.QueryRow(ctx, `SELECT `+reportColumns+reportFrom+`WHERE r.id = $1`, id))
}

func (s *Store) ReportsForCall(ctx context.Context, callID string) ([]model.Report, error) {
	rows, err := s.db.Query(ctx, `SELECT `+reportColumns+reportFrom+`WHERE r.call_id = $1 ORDER BY r.created_at`, callID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Report{}
	for rows.Next() {
		r, err := scanReport(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *r)
	}
	return out, rows.Err()
}

// ResolveReport closes an open report. A refund (kopecks) is credited to the
// call's client and taken from the operator's earnings in proportion to their
// share, so the platform and the operator both give back their part.
func (s *Store) ResolveReport(ctx context.Context, adminID, reportID, status, resolution string, refund int64) (*model.Report, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var callID, current string
	if err := tx.QueryRow(ctx, `SELECT call_id, status FROM reports WHERE id = $1 FOR UPDATE`, reportID).
		Scan(&callID, &current); err != nil {
		return nil, notFound(err)
	}
	if current != "open" {
		return nil, ErrConflict
	}
	if refund > 0 {
		if err := refundCall(ctx, tx, callID, refund, "Возврат по жалобе"); err != nil {
			return nil, err
		}
	}
	if _, err := tx.Exec(ctx,
		`UPDATE reports SET status = $2, resolution = NULLIF($3, ''), refund_amount = $4, resolved_by = $5, resolved_at = now()
		 WHERE id = $1`, reportID, status, resolution, refund, adminID); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.ReportByID(ctx, reportID)
}

// RefundCall returns money for a call outside of a report (admin action).
func (s *Store) RefundCall(ctx context.Context, callID string, amount int64, title string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := refundCall(ctx, tx, callID, amount, title); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func refundCall(ctx context.Context, tx pgx.Tx, callID string, amount int64, title string) error {
	var clientID, operatorID string
	var total, share, refunded int64
	if err := tx.QueryRow(ctx,
		`SELECT client_id, operator_id, total, operator_share, refunded FROM calls WHERE id = $1 FOR UPDATE`, callID).
		Scan(&clientID, &operatorID, &total, &share, &refunded); err != nil {
		return notFound(err)
	}
	if amount <= 0 || refunded+amount > total {
		return ErrRefundTooLarge
	}
	operatorPart := share * amount / total
	if _, err := tx.Exec(ctx, `UPDATE calls SET refunded = refunded + $2 WHERE id = $1`, callID, amount); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE users SET balance = balance + $2 WHERE id = $1`, clientID, amount); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE operator_profiles SET earned = earned - $2 WHERE user_id = $1`, operatorID, operatorPart); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `INSERT INTO transactions (user_id, type, amount, title) VALUES ($1, 'refund', $2, $3)`,
		clientID, amount, title)
	return err
}

// ─── Audit log ───────────────────────────────────────────────────────────────

// Audit records an admin action or automatic decision; actorID "" = the system.
func (s *Store) Audit(ctx context.Context, actorID, action, targetID string, details map[string]any) error {
	if details == nil {
		details = map[string]any{}
	}
	raw, err := json.Marshal(details)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(ctx, `INSERT INTO audit_log (actor_id, action, target_id, details) VALUES (NULLIF($1, '')::uuid, $2, NULLIF($3, '')::uuid, $4)`,
		actorID, action, targetID, raw)
	return err
}

func (s *Store) AuditLog(ctx context.Context, targetID string, limit int) ([]model.AuditEntry, error) {
	q := `SELECT a.id, a.at, a.actor_id, u.name, a.action, a.target_id, a.details
	      FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id`
	args := []any{limit}
	if targetID != "" {
		q += ` WHERE a.target_id = $2`
		args = append(args, targetID)
	}
	q += ` ORDER BY a.at DESC, a.id DESC LIMIT $1`
	rows, err := s.db.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.AuditEntry{}
	for rows.Next() {
		var e model.AuditEntry
		var at time.Time
		var raw []byte
		if err := rows.Scan(&e.ID, &at, &e.ActorID, &e.ActorName, &e.Action, &e.TargetID, &raw); err != nil {
			return nil, err
		}
		e.At = model.Millis(at)
		_ = json.Unmarshal(raw, &e.Details)
		out = append(out, e)
	}
	return out, rows.Err()
}

// ─── Admin: users, calls, stats ──────────────────────────────────────────────

type UserFilter struct {
	Query   string
	Role    string
	Blocked bool
	Limit   int
	Offset  int
}

func (s *Store) AdminUsers(ctx context.Context, f UserFilter) ([]model.User, int, error) {
	where := ` WHERE ($1 = '' OR u.email ILIKE '%' || $1 || '%' OR u.name ILIKE '%' || $1 || '%' OR u.id::text = $1)
	            AND ($2 = '' OR u.role = $2) AND (NOT $3 OR u.blocked_at IS NOT NULL)`
	args := []any{f.Query, f.Role, f.Blocked}

	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*)`+userFrom+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(ctx, `SELECT `+userColumns+userFrom+where+
		fmt.Sprintf(` ORDER BY u.created_at DESC LIMIT %d OFFSET %d`, f.Limit, f.Offset), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.User{}
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, *u)
	}
	return out, total, rows.Err()
}

func (s *Store) IsBlocked(ctx context.Context, userID string) (bool, error) {
	var blocked bool
	err := s.db.QueryRow(ctx, `SELECT blocked_at IS NOT NULL FROM users WHERE id = $1`, userID).Scan(&blocked)
	if errors.Is(err, pgx.ErrNoRows) {
		return true, nil // deleted user: treat as blocked
	}
	return blocked, err
}

// SetBlocked blocks (reason != "") or unblocks a user. Blocking an operator also takes them offline.
func (s *Store) SetBlocked(ctx context.Context, userID, reason string, blocked bool) error {
	var err error
	if blocked {
		err = s.execOne(ctx, `UPDATE users SET blocked_at = now(), blocked_reason = $2 WHERE id = $1`, userID, reason)
		if err == nil {
			_, err = s.db.Exec(ctx, `UPDATE operator_profiles SET online = false WHERE user_id = $1`, userID)
		}
	} else {
		err = s.execOne(ctx, `UPDATE users SET blocked_at = NULL, blocked_reason = NULL WHERE id = $1`, userID)
	}
	return err
}

// AdjustBalance adds a signed correction to a client's balance with a visible transaction.
func (s *Store) AdjustBalance(ctx context.Context, clientID string, amount int64, title string) (int64, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx)
	var balance int64
	err = tx.QueryRow(ctx, `UPDATE users SET balance = balance + $2 WHERE id = $1 AND role = 'client' RETURNING balance`,
		clientID, amount).Scan(&balance)
	if err != nil {
		if isCheckViolation(err) {
			return 0, ErrNegativeBalance
		}
		return 0, notFound(err)
	}
	if _, err := tx.Exec(ctx, `INSERT INTO transactions (user_id, type, amount, title) VALUES ($1, 'adjustment', $2, $3)`,
		clientID, amount, title); err != nil {
		return 0, err
	}
	return balance, tx.Commit(ctx)
}

type CallFilter struct {
	Status string
	UserID string
	Limit  int
	Offset int
}

func (s *Store) AdminCalls(ctx context.Context, f CallFilter) ([]model.Call, int, error) {
	where := ` WHERE ($1 = '' OR c.status = $1) AND ($2 = '' OR c.client_id::text = $2 OR c.operator_id::text = $2)`
	args := []any{f.Status, f.UserID}
	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*)`+callFrom+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(ctx, `SELECT `+callColumns+callFrom+where+
		fmt.Sprintf(` ORDER BY c.created_at DESC LIMIT %d OFFSET %d`, f.Limit, f.Offset), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []model.Call{}
	for rows.Next() {
		c, err := scanCall(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, *c)
	}
	return out, total, rows.Err()
}

// LiveCallIDs returns ringing/active calls where the user takes part.
func (s *Store) LiveCallIDs(ctx context.Context, userID string) ([]string, error) {
	rows, err := s.db.Query(ctx,
		`SELECT id FROM calls WHERE (client_id = $1 OR operator_id = $1) AND status IN ('ringing', 'active')`, userID)
	if err != nil {
		return nil, err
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

func (s *Store) Stats(ctx context.Context) (*model.Stats, error) {
	var st model.Stats
	err := s.db.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM users WHERE role = 'client'),
		(SELECT count(*) FROM users WHERE role = 'operator'),
		(SELECT count(*) FROM operator_profiles WHERE online),
		(SELECT count(*) FROM calls WHERE status IN ('ringing', 'active')),
		(SELECT count(*) FROM calls WHERE created_at >= date_trunc('day', now())),
		(SELECT COALESCE(sum(total - refunded), 0) FROM calls WHERE created_at >= date_trunc('day', now())),
		(SELECT COALESCE(sum(total - operator_share), 0) FROM calls WHERE created_at >= date_trunc('day', now())),
		(SELECT COALESCE(sum(total - refunded), 0) FROM calls),
		(SELECT COALESCE(sum(total - operator_share), 0) FROM calls),
		(SELECT COALESCE(sum(amount), 0) FROM transactions WHERE type = 'topup' AND created_at >= date_trunc('day', now())),
		(SELECT count(*) FROM reports WHERE status = 'open'),
		(SELECT count(*) FROM users WHERE blocked_at IS NOT NULL)`).
		Scan(&st.Clients, &st.Operators, &st.OperatorsOnline, &st.CallsLive, &st.CallsToday, &st.RevenueToday,
			&st.FeeToday, &st.RevenueTotal, &st.FeeTotal, &st.TopUpsToday, &st.OpenReports, &st.BlockedUsers)
	return &st, err
}

// ─── Presence helpers ────────────────────────────────────────────────────────

func (s *Store) OnlineOperatorIDs(ctx context.Context) ([]string, error) {
	rows, err := s.db.Query(ctx, `SELECT user_id FROM operator_profiles WHERE online`)
	if err != nil {
		return nil, err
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

// TakeOffline sets an online operator offline; reports whether anything changed.
func (s *Store) TakeOffline(ctx context.Context, operatorID string) (bool, error) {
	tag, err := s.db.Exec(ctx, `UPDATE operator_profiles SET online = false, missed_in_row = 0 WHERE user_id = $1 AND online`, operatorID)
	return tag.RowsAffected() > 0, err
}

func (s *Store) IncrementMissed(ctx context.Context, operatorID string) (int, error) {
	var n int
	err := s.db.QueryRow(ctx,
		`UPDATE operator_profiles SET missed_in_row = missed_in_row + 1 WHERE user_id = $1 RETURNING missed_in_row`,
		operatorID).Scan(&n)
	return n, notFound(err)
}

func (s *Store) ResetMissed(ctx context.Context, operatorID string) error {
	_, err := s.db.Exec(ctx, `UPDATE operator_profiles SET missed_in_row = 0 WHERE user_id = $1`, operatorID)
	return err
}

// ─── Lessons (admin) ─────────────────────────────────────────────────────────

func (s *Store) CreateLesson(ctx context.Context, l model.Lesson) error {
	_, err := s.db.Exec(ctx,
		`INSERT INTO lessons (id, title, author, category, duration_min, video_url, cover_from, cover_to, description, position)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, (SELECT COALESCE(max(position), 0) + 1 FROM lessons))`,
		l.ID, l.Title, l.Author, l.Category, l.DurationMin, l.VideoURL, l.Cover[0], l.Cover[1], l.Description)
	return err
}

func (s *Store) DeleteLesson(ctx context.Context, id string) error {
	return s.execOne(ctx, `DELETE FROM lessons WHERE id = $1`, id)
}

// PublicStats is what the website shows: how many specialists are available and how they are rated.
func (s *Store) PublicStats(ctx context.Context) (*model.PublicStats, error) {
	var st model.PublicStats
	err := s.db.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM operator_profiles p JOIN users u ON u.id = p.user_id WHERE u.blocked_at IS NULL AND p.verification_status='approved'),
		(SELECT count(*) FROM operator_profiles p JOIN users u ON u.id = p.user_id WHERE p.online AND u.blocked_at IS NULL AND p.verification_status='approved'),
		(SELECT count(*) FROM reviews),
		(SELECT COALESCE(round(avg(rating)::numeric, 1), 0)::float8 FROM reviews),
		(SELECT count(*) FROM calls WHERE status = 'ended' AND billed_seconds > 0)`).
		Scan(&st.Operators, &st.OperatorsOnline, &st.Reviews, &st.AvgRating, &st.Consultations)
	if err != nil {
		return nil, err
	}
	rows, err := s.db.Query(ctx, `SELECT category, count(*), count(*) FILTER (WHERE online)
		FROM operator_profiles p JOIN users u ON u.id=p.user_id WHERE p.verification_status='approved' AND u.blocked_at IS NULL GROUP BY category`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	st.Categories = map[string]model.CategoryCount{}
	for rows.Next() {
		var c string
		var cc model.CategoryCount
		if err := rows.Scan(&c, &cc.Total, &cc.Online); err != nil {
			return nil, err
		}
		st.Categories[c] = cc
	}
	return &st, rows.Err()
}
