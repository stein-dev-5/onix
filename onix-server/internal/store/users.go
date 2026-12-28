package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"onix/server/internal/model"
)

const userColumns = `
	u.id, u.role, u.email, u.name, u.avatar_url, u.age, u.gender, u.about, u.balance, u.created_at,
	u.blocked_at, u.blocked_reason, u.auth_version,
	p.user_id IS NOT NULL, COALESCE(p.category, ''), p.education, p.experience_years,
	COALESCE(p.online, false), COALESCE(p.price_per_minute, 0), COALESCE(p.rating, 0)::float8,
	COALESCE(p.reviews_count, 0), COALESCE(p.earned, 0), COALESCE(p.verification_status,'draft'), COALESCE(p.verification_note,''), COALESCE(p.accepts_calls,true), COALESCE(p.accepts_chat,false), COALESCE(p.price_per_message,0),p.voice_url,COALESCE(p.can_consult,false),p.material_check`

const userFrom = ` FROM users u LEFT JOIN operator_profiles p ON p.user_id = u.id `

func scanUser(row pgx.Row) (*model.User, error) {
	var (
		u       model.User
		balance int64
		created time.Time
		blocked *time.Time
		isOp    bool
		p       model.OperatorProfile
		earned  int64
	)
	err := row.Scan(&u.ID, &u.Role, &u.Email, &u.Name, &u.AvatarURL, &u.Age, &u.Gender, &u.About, &balance, &created,
		&blocked, &u.BlockedReason, &u.AuthVersion,
		&isOp, &p.Category, &p.Education, &p.ExperienceYears, &p.Online, &p.PricePerMinute, &p.Rating,
		&p.ReviewsCount, &earned, &p.VerificationStatus, &p.VerificationNote, &p.AcceptsCalls, &p.AcceptsChat, &p.PricePerMessage, &p.VoiceURL, &p.CanConsult, &p.MaterialCheck)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	u.CreatedAt = model.Millis(created)
	u.BlockedAt = model.MillisPtr(blocked)
	if u.Role == model.RoleClient {
		u.Balance = &balance
	}
	if isOp {
		p.Earned = &earned
		u.OperatorProfile = &p
	}
	return &u, nil
}

type NewUser struct {
	Role         string
	Email        string
	PasswordHash string
	Name         string
}

func (s *Store) CreateUser(ctx context.Context, in NewUser) (*model.User, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var id string
	err = tx.QueryRow(ctx,
		`INSERT INTO users (role, email, password_hash, name) VALUES ($1, $2, $3, $4) RETURNING id`,
		in.Role, in.Email, in.PasswordHash, in.Name).Scan(&id)
	if uniqueViolation(err, "users_email_key") {
		return nil, ErrEmailTaken
	}
	if err != nil {
		return nil, err
	}
	if in.Role == model.RoleOperator {
		if _, err := tx.Exec(ctx, `INSERT INTO operator_profiles (user_id) VALUES ($1)`, id); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.UserByID(ctx, id)
}

func (s *Store) UserByID(ctx context.Context, id string) (*model.User, error) {
	return scanUser(s.db.QueryRow(ctx, `SELECT `+userColumns+userFrom+`WHERE u.id = $1`, id))
}

func (s *Store) Credentials(ctx context.Context, email string) (id, hash string, err error) {
	err = s.db.QueryRow(ctx, `SELECT id, password_hash FROM users WHERE email = $1`, email).Scan(&id, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", ErrNotFound
	}
	return id, hash, err
}

type ProfilePatch struct {
	Name      *string
	AvatarURL *string
	VoiceURL  *string
	Age       *int
	Gender    *string
	About     *string

	Category        *string
	Education       *string
	ExperienceYears *int
}

func (s *Store) UpdateProfile(ctx context.Context, userID string, p ProfilePatch) (*model.User, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var lockID string
	if err = tx.QueryRow(ctx, `SELECT id FROM users WHERE id=$1 FOR UPDATE`, userID).Scan(&lockID); err != nil {
		return nil, notFound(err)
	}
	old, err := scanUser(tx.QueryRow(ctx, `SELECT `+userColumns+userFrom+`WHERE u.id=$1`, userID))
	if err != nil {
		return nil, err
	}
	if old.Role == model.RoleOperator {
		if err = lockOperator(ctx, tx, userID); err != nil {
			return nil, err
		}
	}
	var sets []string
	var args []any
	add := func(col string, v any) {
		args = append(args, v)
		sets = append(sets, fmt.Sprintf("%s = $%d", col, len(args)))
	}
	if p.Name != nil {
		add("name", *p.Name)
	}
	if p.AvatarURL != nil {
		add("avatar_url", nullString(*p.AvatarURL))
	}
	if p.Age != nil {
		add("age", nullInt(*p.Age))
	}
	if p.Gender != nil {
		add("gender", nullString(*p.Gender))
	}
	if p.About != nil {
		add("about", nullString(*p.About))
	}
	if len(sets) > 0 {
		args = append(args, userID)
		if _, err := tx.Exec(ctx, `UPDATE users SET `+strings.Join(sets, ", ")+fmt.Sprintf(` WHERE id = $%d`, len(args)), args...); err != nil {
			return nil, err
		}
	}

	sets, args = nil, nil
	if p.VoiceURL != nil {
		add("voice_url", nullString(*p.VoiceURL))
	}
	if p.Category != nil {
		add("category", *p.Category)
	}
	if p.Education != nil {
		add("education", nullString(*p.Education))
	}
	if p.ExperienceYears != nil {
		add("experience_years", *p.ExperienceYears)
	}
	if len(sets) > 0 {
		args = append(args, userID)
		if _, err := tx.Exec(ctx, `UPDATE operator_profiles SET `+strings.Join(sets, ", ")+fmt.Sprintf(` WHERE user_id = $%d`, len(args)), args...); err != nil {
			return nil, err
		}
	}

	if profileRequiresReverification(old, p) {
		if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET verification_status='draft',verification_note='',online=false,material_check=NULL,material_checked_at=NULL WHERE user_id=$1`, userID); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.UserByID(ctx, userID)
}

func (s *Store) SetOnline(ctx context.Context, operatorID string, online bool) error {
	return s.execOne(ctx, `UPDATE operator_profiles SET online = $2 WHERE user_id = $1 AND ($2=false OR can_consult)`, operatorID, online)
}

func (s *Store) SetPrice(ctx context.Context, operatorID string, price int64) error {
	return s.execOne(ctx, `UPDATE operator_profiles SET price_per_minute = $2 WHERE user_id = $1`, operatorID, price)
}

type OperatorFilter struct {
	Query      string
	Category   string
	OnlineOnly bool

	FavoritesOf string
}

func (s *Store) ListOperators(ctx context.Context, f OperatorFilter) ([]model.User, error) {
	q := `SELECT ` + userColumns + userFrom + `WHERE u.role = 'operator' AND u.blocked_at IS NULL AND p.can_consult`
	var args []any
	if f.Category != "" {
		args = append(args, f.Category)
		q += fmt.Sprintf(" AND p.category = $%d", len(args))
	}
	if f.OnlineOnly {
		q += " AND p.online"
	}
	if f.FavoritesOf != "" {
		args = append(args, f.FavoritesOf)
		q += fmt.Sprintf(" AND EXISTS (SELECT 1 FROM favorites f WHERE f.operator_id = u.id AND f.client_id = $%d)", len(args))
	}
	if f.Query != "" {
		args = append(args, f.Query)
		q += fmt.Sprintf(" AND u.search_document @@ websearch_to_tsquery('russian', $%d)", len(args))
		q += fmt.Sprintf(" ORDER BY ts_rank_cd(u.search_document, websearch_to_tsquery('russian',$%d)) DESC, p.online DESC, p.rating DESC, u.id LIMIT 200", len(args))
	} else {
		q += " ORDER BY p.online DESC, p.rating DESC, u.created_at LIMIT 200"
	}

	rows, err := s.db.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.User{}
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, u.Public())
	}
	return out, rows.Err()
}

func (s *Store) execOne(ctx context.Context, sql string, args ...any) error {
	tag, err := s.db.Exec(ctx, sql, args...)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func nullString(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func nullInt(v int) *int {
	if v == 0 {
		return nil
	}
	return &v
}

func stringValue(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func profileRequiresReverification(old *model.User, patch ProfilePatch) bool {
	if old.Role != model.RoleOperator {
		return false
	}
	return (patch.VoiceURL != nil && *patch.VoiceURL != stringValue(old.VoiceURL)) ||
		(patch.Name != nil && *patch.Name != old.Name) ||
		(patch.Gender != nil && *patch.Gender != stringValue(old.Gender)) ||
		(patch.Age != nil && (old.Age == nil || *patch.Age != *old.Age)) ||
		(patch.AvatarURL != nil && *patch.AvatarURL != stringValue(old.AvatarURL)) ||
		(patch.About != nil && *patch.About != stringValue(old.About)) ||
		(patch.Education != nil && *patch.Education != stringValue(old.Education)) ||
		(patch.Category != nil && *patch.Category != old.Category) ||
		(patch.ExperienceYears != nil && (old.ExperienceYears == nil || *patch.ExperienceYears != *old.ExperienceYears))
}
