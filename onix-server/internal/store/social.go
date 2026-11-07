package store

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"onix/server/internal/model"
)

var ErrAlreadyReviewed = errors.New("already reviewed")

// CreateReview stores a client's rating for a paid, finished call and refreshes
// the operator's average rating.
func (s *Store) CreateReview(ctx context.Context, clientID, callID string, rating int, comment string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var operatorID string
	err = tx.QueryRow(ctx,
		`SELECT operator_id FROM calls
		 WHERE id = $1 AND client_id = $2 AND status = 'ended' AND billed_seconds > 0`, callID, clientID).Scan(&operatorID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrConflict
	}
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx,
		`INSERT INTO reviews (call_id, operator_id, client_id, rating, comment) VALUES ($1, $2, $3, $4, NULLIF($5, ''))`,
		callID, operatorID, clientID, rating, comment)
	if uniqueViolation(err, "") {
		return ErrAlreadyReviewed
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx,
		`UPDATE operator_profiles p SET
			rating = (SELECT round(avg(rating)::numeric, 1) FROM reviews WHERE operator_id = p.user_id),
			reviews_count = (SELECT count(*) FROM reviews WHERE operator_id = p.user_id)
		 WHERE p.user_id = $1`, operatorID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *Store) Reviews(ctx context.Context, operatorID string, limit int) ([]model.Review, error) {
	rows, err := s.db.Query(ctx,
		`SELECT r.call_id, u.name, r.rating, r.comment, r.created_at
		 FROM reviews r JOIN users u ON u.id = r.client_id
		 WHERE r.operator_id = $1 ORDER BY r.created_at DESC LIMIT $2`, operatorID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Review{}
	for rows.Next() {
		var r model.Review
		var name string
		var created time.Time
		if err := rows.Scan(&r.ID, &name, &r.Rating, &r.Comment, &created); err != nil {
			return nil, err
		}
		// Only the first name is shown publicly.
		r.AuthorName = strings.Fields(name + " ")[0]
		r.CreatedAt = model.Millis(created)
		out = append(out, r)
	}
	return out, rows.Err()
}

func (s *Store) SetFavorite(ctx context.Context, clientID, operatorID string, on bool) error {
	var err error
	if on {
		_, err = s.db.Exec(ctx,
			`INSERT INTO favorites (client_id, operator_id)
			 SELECT $1, id FROM users WHERE id = $2 AND role = 'operator'
			 ON CONFLICT DO NOTHING`, clientID, operatorID)
	} else {
		_, err = s.db.Exec(ctx, `DELETE FROM favorites WHERE client_id = $1 AND operator_id = $2`, clientID, operatorID)
	}
	return err
}

// Decorate fills per-viewer flags: whether each operator is in a call right now
// and whether the viewer has them in favorites.
func (s *Store) Decorate(ctx context.Context, viewerID string, ops []model.User) error {
	if len(ops) == 0 {
		return nil
	}
	ids := make([]string, len(ops))
	for i, o := range ops {
		ids[i] = o.ID
	}
	busy, err := s.idSet(ctx,
		`SELECT operator_id FROM calls WHERE operator_id = ANY($1) AND status IN ('ringing', 'active')`, ids)
	if err != nil {
		return err
	}
	fav, err := s.idSet(ctx,
		`SELECT operator_id FROM favorites WHERE operator_id = ANY($1) AND client_id = $2`, ids, viewerID)
	if err != nil {
		return err
	}
	for i := range ops {
		if p := ops[i].OperatorProfile; p != nil {
			p.Busy = busy[ops[i].ID]
			p.Favorite = fav[ops[i].ID]
		}
	}
	return nil
}

func (s *Store) idSet(ctx context.Context, sql string, args ...any) (map[string]bool, error) {
	rows, err := s.db.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	set := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		set[id] = true
	}
	return set, rows.Err()
}
