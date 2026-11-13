package store

import (
	"context"
	"time"

	"onix/server/internal/model"
)

// TopUp credits a client's balance and records the transaction atomically.
func (s *Store) TopUp(ctx context.Context, clientID string, amount int64, title string) (balance int64, err error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx)

	err = tx.QueryRow(ctx,
		`UPDATE users SET balance = balance + $2 WHERE id = $1 AND role = 'client' RETURNING balance`,
		clientID, amount).Scan(&balance)
	if err != nil {
		return 0, notFound(err)
	}
	if _, err := tx.Exec(ctx,
		`INSERT INTO transactions (user_id, type, amount, title) VALUES ($1, 'topup', $2, $3)`,
		clientID, amount, title); err != nil {
		return 0, err
	}
	return balance, tx.Commit(ctx)
}

func (s *Store) Transactions(ctx context.Context, userID string, limit int) ([]model.Transaction, error) {
	rows, err := s.db.Query(ctx,
		`SELECT id, user_id, type, amount, title, call_id, created_at FROM transactions
		 WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Transaction{}
	for rows.Next() {
		var t model.Transaction
		var created time.Time
		if err := rows.Scan(&t.ID, &t.UserID, &t.Type, &t.Amount, &t.Title, &t.CallID, &created); err != nil {
			return nil, err
		}
		t.CreatedAt = model.Millis(created)
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Store) SaveDevice(ctx context.Context, userID, token, platform string, nativeCalls bool) error {
	_, err := s.db.Exec(ctx,
		`INSERT INTO devices (token, user_id, platform, native_calls) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, native_calls = EXCLUDED.native_calls, updated_at = now()`,
		token, userID, platform, nativeCalls)
	return err
}

func (s *Store) DeleteDevice(ctx context.Context, token string) error {
	_, err := s.db.Exec(ctx, `DELETE FROM devices WHERE token = $1`, token)
	return err
}

func (s *Store) DeviceTokens(ctx context.Context, userID string) ([]string, error) {
	rows, err := s.db.Query(ctx, `SELECT token FROM devices WHERE user_id = $1`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var t string
		if err := rows.Scan(&t); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Store) Lessons(ctx context.Context) ([]model.Lesson, error) {
	rows, err := s.db.Query(ctx,
		`SELECT id, title, author, category, duration_min, video_url, cover_from, cover_to, description
		 FROM lessons ORDER BY position, id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Lesson{}
	for rows.Next() {
		var l model.Lesson
		if err := rows.Scan(&l.ID, &l.Title, &l.Author, &l.Category, &l.DurationMin, &l.VideoURL,
			&l.Cover[0], &l.Cover[1], &l.Description); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// NativeCallDeviceTokens identifies APKs that can render incoming calls without JS.
func (s *Store) NativeCallDeviceTokens(ctx context.Context, userID string) ([]string, error) {
	rows, err := s.db.Query(ctx, `SELECT token FROM devices WHERE user_id = $1 AND native_calls AND updated_at > now() - interval '30 days'`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var token string
		if err := rows.Scan(&token); err != nil {
			return nil, err
		}
		out = append(out, token)
	}
	return out, rows.Err()
}
