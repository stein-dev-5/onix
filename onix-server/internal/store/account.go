package store

import (
	"context"
	"errors"
	"github.com/jackc/pgx/v5"
)

func (s *Store) ValidAuthVersion(ctx context.Context, id string, version int) (bool, error) {
	var ok bool
	err := s.db.QueryRow(ctx, `SELECT auth_version=$2 AND blocked_at IS NULL FROM users WHERE id=$1`, id, version).Scan(&ok)
	return ok, notFound(err)
}
func (s *Store) RevokeSessions(ctx context.Context, id string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `UPDATE users SET auth_version=auth_version+1 WHERE id=$1`, id); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `DELETE FROM devices WHERE user_id=$1`, id); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET online=false WHERE user_id=$1`, id); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
func (s *Store) CreatePasswordReset(ctx context.Context, email, hash string) (bool, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	var id string
	err = tx.QueryRow(ctx, `SELECT id FROM users WHERE email=$1 AND blocked_at IS NULL FOR UPDATE`, email).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	var recent bool
	if err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM password_resets WHERE user_id=$1 AND created_at>now()-interval '1 minute')`, id).Scan(&recent); err != nil {
		return false, err
	}
	if recent {
		return false, nil
	}
	if _, err = tx.Exec(ctx, `DELETE FROM password_resets WHERE user_id=$1 OR expires_at<now()`, id); err != nil {
		return false, err
	}
	if _, err = tx.Exec(ctx, `INSERT INTO password_resets(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '30 minutes')`, hash, id); err != nil {
		return false, err
	}
	return true, tx.Commit(ctx)
}
func (s *Store) ResetPassword(ctx context.Context, tokenHash, passwordHash string) (string, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	var id string
	if err = tx.QueryRow(ctx, `SELECT user_id FROM password_resets WHERE token_hash=$1 AND expires_at>now() AND consumed_at IS NULL`, tokenHash).Scan(&id); err != nil {
		return "", workflow("Ссылка недействительна или истекла. Запросите новую")
	}
	var locked string
	if err = tx.QueryRow(ctx, `SELECT id FROM users WHERE id=$1 AND blocked_at IS NULL FOR UPDATE`, id).Scan(&locked); err != nil {
		return "", ErrDenied
	}
	if err = tx.QueryRow(ctx, `SELECT user_id FROM password_resets WHERE token_hash=$1 AND user_id=$2 AND expires_at>now() AND consumed_at IS NULL FOR UPDATE`, tokenHash, id).Scan(&locked); err != nil {
		return "", workflow("Ссылка недействительна или уже использована")
	}
	if _, err = tx.Exec(ctx, `UPDATE users SET password_hash=$2,auth_version=auth_version+1 WHERE id=$1 AND blocked_at IS NULL`, id, passwordHash); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE password_resets SET consumed_at=now() WHERE user_id=$1`, id); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `DELETE FROM devices WHERE user_id=$1`, id); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET online=false WHERE user_id=$1`, id); err != nil {
		return "", err
	}
	if err = tx.Commit(ctx); err != nil {
		return "", err
	}
	return id, nil
}
func (s *Store) ChangePassword(ctx context.Context, id, expectedHash, newHash string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `UPDATE users SET password_hash=$3,auth_version=auth_version+1 WHERE id=$1 AND password_hash=$2`, id, expectedHash, newHash)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return workflow("Пароль уже изменён. Повторите вход")
	}
	if _, err = tx.Exec(ctx, `UPDATE password_resets SET consumed_at=now() WHERE user_id=$1`, id); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `DELETE FROM devices WHERE user_id=$1`, id); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
