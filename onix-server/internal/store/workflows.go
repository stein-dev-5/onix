package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"onix/server/internal/model"
)

var ErrWorkflow = errors.New("workflow")
var ErrDenied = errors.New("access denied")

func workflow(message string) error { return fmt.Errorf("%w: %s", ErrWorkflow, message) }
func auditTx(ctx context.Context, tx pgx.Tx, actor, action, target string, details any) error {
	raw, err := json.Marshal(details)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `INSERT INTO audit_log(actor_id,action,target_id,details) VALUES(NULLIF($1,'')::uuid,$2,NULLIF($3,'')::uuid,$4)`, actor, action, target, raw)
	return err
}
func lockOperator(ctx context.Context, tx pgx.Tx, id string) error {
	var value string
	if err := tx.QueryRow(ctx, `SELECT id FROM users WHERE id=$1 AND role='operator' FOR UPDATE`, id).Scan(&value); err != nil {
		return notFound(err)
	}
	return notFound(tx.QueryRow(ctx, `SELECT user_id FROM operator_profiles WHERE user_id=$1 FOR UPDATE`, id).Scan(&value))
}

func (s *Store) Documents(ctx context.Context, userID string) ([]model.VerificationDocument, error) {
	rows, err := s.db.Query(ctx, `SELECT id,user_id,filename,storage_name,mime,size,(extract(epoch FROM created_at)*1000)::bigint FROM verification_documents WHERE user_id=$1 ORDER BY created_at`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.VerificationDocument{}
	for rows.Next() {
		var d model.VerificationDocument
		if err = rows.Scan(&d.ID, &d.UserID, &d.Filename, &d.StorageName, &d.MIME, &d.Size, &d.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}
func (s *Store) Document(ctx context.Context, id string) (*model.VerificationDocument, error) {
	var d model.VerificationDocument
	err := s.db.QueryRow(ctx, `SELECT id,user_id,filename,storage_name,mime,size,(extract(epoch FROM created_at)*1000)::bigint FROM verification_documents WHERE id=$1`, id).Scan(&d.ID, &d.UserID, &d.Filename, &d.StorageName, &d.MIME, &d.Size, &d.CreatedAt)
	return &d, notFound(err)
}
func (s *Store) AddDocument(ctx context.Context, userID, filename, storage, mime string, size int64) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err = lockOperator(ctx, tx, userID); err != nil {
		return err
	}
	var ready bool
	if err = tx.QueryRow(ctx, `SELECT can_consult FROM operator_profiles WHERE user_id=$1`, userID).Scan(&ready); err != nil {
		return err
	}
	if !ready {
		return workflow("Сначала пройдите ИИ-проверку материалов")
	}
	var n int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM verification_documents WHERE user_id=$1`, userID).Scan(&n); err != nil {
		return err
	}
	if n >= 10 {
		return workflow("Можно загрузить не более 10 документов")
	}
	if _, err = tx.Exec(ctx, `INSERT INTO verification_documents(user_id,filename,storage_name,mime,size) VALUES($1,$2,$3,$4,$5)`, userID, filename, storage, mime, size); err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET verification_status=CASE WHEN can_consult AND material_check IS NOT NULL THEN 'unverified' ELSE 'draft' END,verification_note='',online=online AND material_check IS NOT NULL WHERE user_id=$1`, userID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
func (s *Store) SubmitVerification(ctx context.Context, id string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err = lockOperator(ctx, tx, id); err != nil {
		return err
	}
	u, err := scanUser(tx.QueryRow(ctx, `SELECT `+userColumns+userFrom+`WHERE u.id=$1`, id))
	if err != nil {
		return err
	}
	if !u.MaterialCheck.Passed() {
		return workflow("Сначала пройдите ИИ-проверку материалов")
	}
	if !u.ProfileComplete() || u.Education == nil || *u.Education == "" {
		return workflow("Заполните анкету, образование или сведения о квалификации")
	}
	var n int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM verification_documents WHERE user_id=$1`, id).Scan(&n); err != nil {
		return err
	}
	if n == 0 {
		return workflow("Загрузите документ, подтверждающий квалификацию")
	}
	if u.VerificationStatus == "pending" {
		return nil
	}
	if u.VerificationStatus == "approved" {
		return workflow("Анкета уже проверена")
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET verification_status='pending',verification_note='',verification_submitted_at=now() WHERE user_id=$1`, id); err != nil {
		return err
	}
	if err = auditTx(ctx, tx, id, "verification.submitted", id, map[string]any{}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
func (s *Store) VerificationQueue(ctx context.Context) ([]model.User, error) {
	rows, err := s.db.Query(ctx, `SELECT `+userColumns+userFrom+`WHERE u.role='operator' AND u.blocked_at IS NULL ORDER BY CASE p.verification_status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END,p.verification_submitted_at NULLS LAST,u.created_at LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.User{}
	for rows.Next() {
		u, e := scanUser(rows)
		if e != nil {
			return nil, e
		}
		out = append(out, *u)
	}
	return out, rows.Err()
}
func (s *Store) ReviewVerification(ctx context.Context, actor, id, status, note string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err = lockOperator(ctx, tx, id); err != nil {
		return err
	}
	var before string
	if err = tx.QueryRow(ctx, `SELECT verification_status FROM operator_profiles WHERE user_id=$1`, id).Scan(&before); err != nil {
		return err
	}
	if before != "pending" {
		return workflow("Анкета уже обработана или ещё не отправлена на проверку")
	}
	if status != "approved" && status != "rejected" {
		return workflow("Некорректное решение")
	}
	if status == "approved" {
		u, e := scanUser(tx.QueryRow(ctx, `SELECT `+userColumns+userFrom+`WHERE u.id=$1`, id))
		if e != nil {
			return e
		}
		if !u.MaterialCheck.Passed() || u.BlockedAt != nil || !u.ProfileComplete() || u.Education == nil || *u.Education == "" {
			return workflow("Анкета неполная или аккаунт заблокирован")
		}
	}
	if status == "rejected" && note == "" {
		return workflow("Укажите, что нужно исправить")
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET verification_status=$2,verification_note=$3,verification_reviewed_at=now() WHERE user_id=$1`, id, status, note); err != nil {
		return err
	}
	if err = auditTx(ctx, tx, actor, "verification."+status, id, map[string]any{"note": note}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
func (s *Store) SetContactModes(ctx context.Context, id string, calls, chat bool, price int64, minute *int64) error {
	if !calls && !chat {
		return workflow("Выберите хотя бы один формат консультаций")
	}
	if minute != nil && (*minute < 100 || *minute > 1000000) {
		return workflow("Цена минуты от 1 до 10 000 ₽")
	}
	if price < 0 || price > 1000000 || (chat && price == 0) {
		return workflow("Укажите стоимость сообщения от 0,01 до 10 000 ₽")
	}
	return s.execOne(ctx, `UPDATE operator_profiles SET accepts_calls=$2,accepts_chat=$3,
		price_per_message=$4,price_per_minute=COALESCE($5,price_per_minute) WHERE user_id=$1`, id, calls, chat, price, minute)
}
func (s *Store) Finance(ctx context.Context, id string) (*model.Finance, error) {
	var f model.Finance
	err := s.db.QueryRow(ctx, `SELECT p.earned,COALESCE((SELECT sum(amount) FROM payout_requests WHERE operator_id=p.user_id AND status='pending'),0),COALESCE((SELECT sum(amount) FROM payout_requests WHERE operator_id=p.user_id AND status='paid'),0) FROM operator_profiles p WHERE p.user_id=$1`, id).Scan(&f.Earned, &f.Reserved, &f.Paid)
	f.Available = max(int64(0), f.Earned-f.Reserved-f.Paid)
	f.Debt = max(int64(0), f.Reserved+f.Paid-f.Earned)
	return &f, notFound(err)
}

const payoutColumns = `r.id,r.operator_id,u.name,r.request_key,r.amount,r.phone,r.bank,r.recipient,r.status,r.note,r.payment_reference,(extract(epoch FROM r.created_at)*1000)::bigint,(extract(epoch FROM r.processed_at)*1000)::bigint`

func scanPayout(row pgx.Row) (*model.Payout, error) {
	var p model.Payout
	err := row.Scan(&p.ID, &p.OperatorID, &p.Name, &p.RequestKey, &p.Amount, &p.Phone, &p.Bank, &p.Recipient, &p.Status, &p.Note, &p.PaymentReference, &p.CreatedAt, &p.ProcessedAt)
	return &p, notFound(err)
}
func (s *Store) Payouts(ctx context.Context, id string) ([]model.Payout, error) {
	rows, err := s.db.Query(ctx, `SELECT `+payoutColumns+` FROM payout_requests r JOIN users u ON u.id=r.operator_id WHERE ($1='' OR r.operator_id::text=$1) ORDER BY r.created_at DESC LIMIT 200`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Payout{}
	for rows.Next() {
		p, e := scanPayout(rows)
		if e != nil {
			return nil, e
		}
		out = append(out, *p)
	}
	return out, rows.Err()
}
func (s *Store) RequestPayout(ctx context.Context, id, key string, amount int64, phone, bank, recipient string) (*model.Payout, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if err = lockOperator(ctx, tx, id); err != nil {
		return nil, err
	}
	p, e := scanPayout(tx.QueryRow(ctx, `SELECT `+payoutColumns+` FROM payout_requests r JOIN users u ON u.id=r.operator_id WHERE operator_id=$1 AND request_key=$2`, id, key))
	if e == nil {
		if p.Amount != amount || p.Phone != phone || p.Bank != bank || p.Recipient != recipient {
			return nil, workflow("Повторная заявка содержит другие реквизиты или сумму")
		}
		return p, nil
	}
	if !errors.Is(e, ErrNotFound) {
		return nil, e
	}
	var earned, used int64
	var verified string
	if err = tx.QueryRow(ctx, `SELECT earned,verification_status FROM operator_profiles WHERE user_id=$1`, id).Scan(&earned, &verified); err != nil {
		return nil, err
	}
	if verified != "approved" {
		return nil, workflow("Для вывода средств нужна проверенная анкета")
	}
	if err = tx.QueryRow(ctx, `SELECT COALESCE(sum(amount),0) FROM payout_requests WHERE operator_id=$1 AND status IN ('pending','paid')`, id).Scan(&used); err != nil {
		return nil, err
	}
	if amount < 10000 || amount > earned-used {
		return nil, workflow("Минимальная сумма — 100 ₽; нельзя вывести больше доступного дохода")
	}
	var request string
	if err = tx.QueryRow(ctx, `INSERT INTO payout_requests(operator_id,request_key,amount,phone,bank,recipient) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, id, key, amount, phone, bank, recipient).Scan(&request); err != nil {
		return nil, err
	}
	if err = auditTx(ctx, tx, id, "payout.requested", request, map[string]any{"amount": amount}); err != nil {
		return nil, err
	}
	if err = tx.Commit(ctx); err != nil {
		return nil, err
	}
	return scanPayout(s.db.QueryRow(ctx, `SELECT `+payoutColumns+` FROM payout_requests r JOIN users u ON u.id=r.operator_id WHERE r.id=$1`, request))
}
func (s *Store) ResolvePayout(ctx context.Context, actor, id, status, note, reference string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var owner string
	if err = tx.QueryRow(ctx, `SELECT operator_id FROM payout_requests WHERE id=$1`, id).Scan(&owner); err != nil {
		return notFound(err)
	}
	if err = lockOperator(ctx, tx, owner); err != nil {
		return err
	}
	var before string
	var amount int64
	if err = tx.QueryRow(ctx, `SELECT status,amount FROM payout_requests WHERE id=$1 FOR UPDATE`, id).Scan(&before, &amount); err != nil {
		return err
	}
	if before == status {
		return nil
	}
	if before != "pending" {
		return workflow("Заявка уже обработана")
	}
	if status != "paid" && status != "rejected" {
		return workflow("Некорректное решение")
	}
	if status == "paid" && reference == "" {
		return workflow("Укажите номер фактического перевода")
	}
	if status == "rejected" && note == "" {
		return workflow("Укажите причину отклонения")
	}
	if status == "paid" {
		var available int64
		if err = tx.QueryRow(ctx, `SELECT earned-COALESCE((SELECT sum(amount) FROM payout_requests WHERE operator_id=$1 AND status='paid'),0) FROM operator_profiles WHERE user_id=$1`, owner).Scan(&available); err != nil {
			return err
		}
		if available < amount {
			return workflow("После корректировок начислений недостаточно для этой выплаты")
		}
		if _, err = tx.Exec(ctx, `INSERT INTO transactions(user_id,type,amount,title) VALUES($1,'payout',$2,'Выплата по заявке')`, owner, -amount); err != nil {
			return err
		}
	}
	if _, err = tx.Exec(ctx, `UPDATE payout_requests SET status=$2,note=$3,payment_reference=$4,processed_at=now() WHERE id=$1`, id, status, note, reference); err != nil {
		return err
	}
	if err = auditTx(ctx, tx, actor, "payout."+status, id, map[string]any{"amount": amount, "reference": reference, "note": note}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
func (s *Store) FeeSettings(ctx context.Context, fallback int64) (map[string]int64, error) {
	out := map[string]int64{"calls": fallback, "chat": fallback}
	rows, err := s.db.Query(ctx, `SELECT key,value FROM service_settings`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var key string
		var value int64
		if err = rows.Scan(&key, &value); err != nil {
			return nil, err
		}
		out[key] = value
	}
	return out, rows.Err()
}
func (s *Store) SaveFeeSettings(ctx context.Context, actor string, calls, chat int64) error {
	if calls < 0 || calls > 100 || chat < 0 || chat > 100 {
		return workflow("Комиссия должна быть от 0 до 100%")
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `INSERT INTO service_settings(key,value) VALUES('calls',$1),('chat',$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`, calls, chat); err != nil {
		return err
	}
	if err = auditTx(ctx, tx, actor, "settings.fees", "", map[string]int64{"calls": calls, "chat": chat}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *Store) AnonymizeRequestedAccount(ctx context.Context, actor, ticketID string) (string, []string, string, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return "", nil, "", err
	}
	defer tx.Rollback(ctx)
	var id, kind, status string
	if err = tx.QueryRow(ctx, `SELECT user_id,kind,status FROM support_tickets WHERE id=$1 FOR UPDATE`, ticketID).Scan(&id, &kind, &status); err != nil {
		return "", nil, "", notFound(err)
	}
	if kind != "account_deletion" || status == "closed" {
		return "", nil, "", workflow("Нужен открытый запрос владельца на удаление аккаунта")
	}
	var role string
	var balance int64
	var avatar *string
	if err = tx.QueryRow(ctx, `SELECT role,balance,avatar_url FROM users WHERE id=$1 FOR UPDATE`, id).Scan(&role, &balance, &avatar); err != nil {
		return "", nil, "", err
	}
	if role == "admin" || id == actor {
		return "", nil, "", ErrDenied
	}
	if balance != 0 {
		return "", nil, "", workflow("Сначала урегулируйте остаток на балансе")
	}
	var active bool
	if err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM calls WHERE (client_id=$1 OR operator_id=$1) AND status IN ('ringing','active')) OR EXISTS(SELECT 1 FROM chats WHERE (client_id=$1 OR operator_id=$1) AND status='open')`, id).Scan(&active); err != nil {
		return "", nil, "", err
	}
	if active {
		return "", nil, "", workflow("Сначала завершите открытые звонки и чаты")
	}
	if role == "operator" {
		if err = lockOperator(ctx, tx, id); err != nil {
			return "", nil, "", err
		}
		var earned, paid int64
		var pending bool
		if err = tx.QueryRow(ctx, `SELECT earned,COALESCE((SELECT sum(amount) FROM payout_requests WHERE operator_id=$1 AND status='paid'),0),EXISTS(SELECT 1 FROM payout_requests WHERE operator_id=$1 AND status='pending') FROM operator_profiles WHERE user_id=$1`, id).Scan(&earned, &paid, &pending); err != nil {
			return "", nil, "", err
		}
		if earned != paid || pending {
			return "", nil, "", workflow("Сначала урегулируйте начисления, выплаты и возвраты специалиста")
		}
	}
	documents := []string{}
	rows, err := tx.Query(ctx, `DELETE FROM verification_documents WHERE user_id=$1 RETURNING storage_name`, id)
	if err != nil {
		return "", nil, "", err
	}
	for rows.Next() {
		var name string
		if err = rows.Scan(&name); err != nil {
			rows.Close()
			return "", nil, "", err
		}
		documents = append(documents, name)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return "", nil, "", err
	}
	if _, err = tx.Exec(ctx, `DELETE FROM devices WHERE user_id=$1`, id); err != nil {
		return "", nil, "", err
	}
	if _, err = tx.Exec(ctx, `DELETE FROM password_resets WHERE user_id=$1`, id); err != nil {
		return "", nil, "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE users SET email='deleted-'||id::text||'@deleted.invalid',name='Удалённый аккаунт',password_hash='',avatar_url=NULL,age=NULL,gender=NULL,about=NULL,auth_version=auth_version+1,blocked_at=now(),blocked_reason='Аккаунт удалён по запросу владельца' WHERE id=$1`, id); err != nil {
		return "", nil, "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET online=false,verification_status='draft',verification_note='',material_check=NULL,material_checked_at=NULL,voice_url=NULL,education=NULL,experience_years=NULL,accepts_chat=false WHERE user_id=$1`, id); err != nil {
		return "", nil, "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE support_tickets SET status='closed',updated_at=now() WHERE user_id=$1`, id); err != nil {
		return "", nil, "", err
	}
	if err = auditTx(ctx, tx, actor, "account.anonymized", id, map[string]string{"ticketId": ticketID}); err != nil {
		return "", nil, "", err
	}
	if err = tx.Commit(ctx); err != nil {
		return "", nil, "", err
	}
	photo := ""
	if avatar != nil {
		photo = *avatar
	}
	return id, documents, photo, nil
}

func (s *Store) RemoveVerificationDocument(ctx context.Context, user, id string) (string, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	if err = lockOperator(ctx, tx, user); err != nil {
		return "", err
	}
	var storage string
	if err = tx.QueryRow(ctx, `DELETE FROM verification_documents WHERE id=$1 AND user_id=$2 RETURNING storage_name`, id, user).Scan(&storage); err != nil {
		return "", notFound(err)
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET verification_status=CASE WHEN can_consult AND material_check IS NOT NULL THEN 'unverified' ELSE 'draft' END,verification_note='',online=online AND material_check IS NOT NULL WHERE user_id=$1`, user); err != nil {
		return "", err
	}
	return storage, tx.Commit(ctx)
}
