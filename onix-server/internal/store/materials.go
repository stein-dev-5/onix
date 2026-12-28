package store

import (
	"context"
	"onix/server/internal/model"
)

func (s *Store) RecordMaterialCheck(ctx context.Context, submitted *model.User, result model.MaterialCheck) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	id := submitted.ID
	if err = lockOperator(ctx, tx, id); err != nil {
		return err
	}
	current, err := scanUser(tx.QueryRow(ctx, `SELECT `+userColumns+userFrom+`WHERE u.id=$1`, id))
	if err != nil {
		return err
	}
	if current.BlockedAt != nil || current.VerificationStatus != "draft" || !current.ProfileComplete() ||
		current.AvatarURL == nil || current.VoiceURL == nil ||
		stringValue(current.AvatarURL) != stringValue(submitted.AvatarURL) ||
		stringValue(current.VoiceURL) != stringValue(submitted.VoiceURL) ||
		stringValue(current.About) != stringValue(submitted.About) {
		return workflow("Анкета изменилась. Обновите страницу и запустите проверку снова")
	}
	status := "draft"
	if result.Passed() {
		status = "unverified"
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET verification_status=$2,material_check=$3,material_checked_at=now(),verification_note='',online=false WHERE user_id=$1`, id, status, result); err != nil {
		return err
	}
	if err = auditTx(ctx, tx, id, "verification.materials", id, result); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
