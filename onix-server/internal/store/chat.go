package store

import (
	"context"
	"errors"
	"github.com/jackc/pgx/v5"
	"github.com/rivo/uniseg"
	"onix/server/internal/model"
	"strings"
	"unicode/utf8"
)

// Charge visible grapheme clusters, not bytes, code units or emoji components.
func ChatText(text string) (string, int, int, error) {
	text = strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(text, "\r\n", "\n"), "\r", "\n"))
	if !utf8.ValidString(text) || len(text) > 65536 {
		return "", 0, 0, workflow("Сообщение слишком длинное или содержит некорректные символы")
	}
	chars := uniseg.GraphemeClusterCount(text)
	if chars < 1 || chars > 10000 {
		return "", 0, 0, workflow("Сообщение должно содержать от 1 до 10 000 символов")
	}
	return text, chars, (chars + 499) / 500, nil
}

const chatColumns = `c.id,c.client_id,cu.name,c.operator_id,ou.name,c.status,c.price_per_message,c.fee_percent,c.total,c.operator_share,(extract(epoch FROM c.created_at)*1000)::bigint,(extract(epoch FROM c.updated_at)*1000)::bigint`
const chatFrom = ` FROM chats c JOIN users cu ON cu.id=c.client_id JOIN users ou ON ou.id=c.operator_id `

func scanChat(row pgx.Row) (*model.Chat, error) {
	var c model.Chat
	err := row.Scan(&c.ID, &c.ClientID, &c.ClientName, &c.OperatorID, &c.OperatorName, &c.Status, &c.PricePerMessage, &c.FeePercent, &c.Total, &c.OperatorShare, &c.CreatedAt, &c.UpdatedAt)
	return &c, notFound(err)
}
func (s *Store) Chat(ctx context.Context, id, user string) (*model.Chat, error) {
	return scanChat(s.db.QueryRow(ctx, `SELECT `+chatColumns+chatFrom+`WHERE c.id=$1 AND (c.client_id=$2 OR c.operator_id=$2)`, id, user))
}
func (s *Store) Chats(ctx context.Context, user string) ([]model.Chat, error) {
	rows, err := s.db.Query(ctx, `SELECT `+chatColumns+`,(SELECT count(*) FROM chat_messages m WHERE m.chat_id=c.id AND m.sender_id<>$1 AND m.seq>CASE WHEN c.client_id=$1 THEN c.client_read_seq ELSE c.operator_read_seq END)`+chatFrom+`WHERE c.client_id=$1 OR c.operator_id=$1 ORDER BY c.updated_at DESC LIMIT 100`, user)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Chat{}
	for rows.Next() {
		var c model.Chat
		if err = rows.Scan(&c.ID, &c.ClientID, &c.ClientName, &c.OperatorID, &c.OperatorName, &c.Status, &c.PricePerMessage, &c.FeePercent, &c.Total, &c.OperatorShare, &c.CreatedAt, &c.UpdatedAt, &c.Unread); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}
func (s *Store) CreateChat(ctx context.Context, client, operator string, fallback int64) (*model.Chat, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	var clientRole string
	if err = tx.QueryRow(ctx, `SELECT role FROM users WHERE id=$1 AND blocked_at IS NULL FOR UPDATE`, client).Scan(&clientRole); err != nil {
		return nil, notFound(err)
	}
	if clientRole != "client" {
		return nil, ErrDenied
	}
	var online, enabled bool
	var price int64
	var status string
	if err = tx.QueryRow(ctx, `SELECT p.online,p.accepts_chat,p.price_per_message,p.verification_status FROM operator_profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND u.blocked_at IS NULL FOR SHARE OF p`, operator).Scan(&online, &enabled, &price, &status); err != nil {
		return nil, notFound(err)
	}
	existing, e := scanChat(tx.QueryRow(ctx, `SELECT `+chatColumns+chatFrom+`WHERE c.client_id=$1 AND c.operator_id=$2 AND c.status='open'`, client, operator))
	if e == nil {
		return existing, nil
	}
	if !errors.Is(e, ErrNotFound) {
		return nil, e
	}
	if !online || !enabled || status != "approved" || price <= 0 {
		return nil, workflow("Специалист сейчас не принимает новые чаты")
	}
	fee := fallback
	if err = tx.QueryRow(ctx, `SELECT COALESCE((SELECT value FROM service_settings WHERE key='chat'),$1::bigint)`, fallback).Scan(&fee); err != nil {
		return nil, err
	}
	var id string
	if err = tx.QueryRow(ctx, `INSERT INTO chats(client_id,operator_id,price_per_message,fee_percent) VALUES($1,$2,$3,$4) RETURNING id`, client, operator, price, fee).Scan(&id); err != nil {
		return nil, err
	}
	if err = tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.Chat(ctx, id, client)
}

const messageColumns = `id,chat_id,sender_id,request_key,body,characters,units,cost,(extract(epoch FROM created_at)*1000)::bigint,seq,refunded`

func scanMessage(row pgx.Row) (*model.ChatMessage, error) {
	var m model.ChatMessage
	err := row.Scan(&m.ID, &m.ChatID, &m.SenderID, &m.RequestKey, &m.Body, &m.Characters, &m.Units, &m.Cost, &m.CreatedAt, &m.Sequence, &m.Refunded)
	return &m, notFound(err)
}
func (s *Store) ChatMessages(ctx context.Context, id, user string, after, before int64) ([]model.ChatMessage, error) {
	if _, err := s.Chat(ctx, id, user); err != nil {
		return nil, err
	}
	rows, err := s.db.Query(ctx, `SELECT `+messageColumns+` FROM (SELECT * FROM chat_messages WHERE chat_id=$1 AND ($2::bigint=0 OR seq>$2) AND ($3::bigint=0 OR seq<$3) ORDER BY CASE WHEN $2::bigint>0 THEN seq END ASC,seq DESC LIMIT 100) m ORDER BY seq`, id, after, before)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.ChatMessage{}
	for rows.Next() {
		m, e := scanMessage(rows)
		if e != nil {
			return nil, e
		}
		out = append(out, *m)
	}
	return out, rows.Err()
}
func (s *Store) SendChatMessage(ctx context.Context, id, user, key, text string) (*model.ChatMessage, *model.Chat, error) {
	text, chars, units, err := ChatText(text)
	if err != nil {
		return nil, nil, err
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)
	c, err := scanChat(tx.QueryRow(ctx, `SELECT `+chatColumns+chatFrom+`WHERE c.id=$1 AND (c.client_id=$2 OR c.operator_id=$2) FOR UPDATE OF c`, id, user))
	if err != nil {
		return nil, nil, err
	}
	existing, e := scanMessage(tx.QueryRow(ctx, `SELECT `+messageColumns+` FROM chat_messages WHERE chat_id=$1 AND sender_id=$2 AND request_key=$3`, id, user, key))
	if e == nil {
		if existing.Body != text {
			return nil, nil, workflow("Повторный запрос содержит другой текст")
		}
		return existing, c, nil
	}
	if !errors.Is(e, ErrNotFound) {
		return nil, nil, e
	}
	if c.Status != "open" {
		return nil, nil, workflow("Консультация завершена. Начните новый чат")
	}
	var balance int64
	if err = tx.QueryRow(ctx, `SELECT balance FROM users WHERE id=$1 AND blocked_at IS NULL FOR UPDATE`, c.ClientID).Scan(&balance); err != nil {
		return nil, nil, ErrDenied
	}
	var online, enabled bool
	var verified string
	if err = tx.QueryRow(ctx, `SELECT p.online,p.accepts_chat,p.verification_status FROM operator_profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND u.blocked_at IS NULL FOR UPDATE OF p`, c.OperatorID).Scan(&online, &enabled, &verified); err != nil {
		return nil, nil, ErrDenied
	}
	if verified != "approved" {
		return nil, nil, workflow("Специалист временно не принимает консультации")
	}
	var cost, share int64
	if user == c.ClientID {
		if !online || !enabled {
			return nil, nil, workflow("Специалист сейчас не принимает сообщения. Отправка и оплата недоступны")
		}
		cost = c.PricePerMessage * int64(units)
		if balance < cost {
			return nil, nil, workflow("Недостаточно средств для отправки сообщения. Пополните баланс")
		}
		share = model.OperatorShare(cost, c.FeePercent)
	}
	m, err := scanMessage(tx.QueryRow(ctx, `INSERT INTO chat_messages(chat_id,sender_id,request_key,body,characters,units,cost) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING `+messageColumns, id, user, key, text, chars, units, cost))
	if err != nil {
		return nil, nil, err
	}
	if cost > 0 {
		if _, err = tx.Exec(ctx, `UPDATE users SET balance=balance-$2 WHERE id=$1`, c.ClientID, cost); err != nil {
			return nil, nil, err
		}
		if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET earned=earned+$2 WHERE user_id=$1`, c.OperatorID, share); err != nil {
			return nil, nil, err
		}
		if _, err = tx.Exec(ctx, `INSERT INTO transactions(user_id,type,amount,title,chat_message_id) VALUES($1,'chat',$2,$3,$4)`, c.ClientID, -cost, "Чат · "+c.OperatorName, m.ID); err != nil {
			return nil, nil, err
		}
	}
	if _, err = tx.Exec(ctx, `UPDATE chats SET total=total+$2,operator_share=operator_share+$3,updated_at=now() WHERE id=$1`, id, cost, share); err != nil {
		return nil, nil, err
	}
	c.Total += cost
	c.OperatorShare += share
	c.UpdatedAt = m.CreatedAt
	m.Created = true
	if err = tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return m, c, nil
}
func (s *Store) ReadChat(ctx context.Context, id, user string, sequence int64) error {
	_, err := s.db.Exec(ctx, `UPDATE chats SET client_read_seq=CASE WHEN client_id=$2 THEN GREATEST(client_read_seq,LEAST($3,COALESCE((SELECT max(seq) FROM chat_messages WHERE chat_id=$1),0))) ELSE client_read_seq END,operator_read_seq=CASE WHEN operator_id=$2 THEN GREATEST(operator_read_seq,LEAST($3,COALESCE((SELECT max(seq) FROM chat_messages WHERE chat_id=$1),0))) ELSE operator_read_seq END WHERE id=$1 AND (client_id=$2 OR operator_id=$2)`, id, user, sequence)
	return err
}
func (s *Store) CloseChat(ctx context.Context, id, user string) (*model.Chat, error) {
	if _, err := s.Chat(ctx, id, user); err != nil {
		return nil, err
	}
	if _, err := s.db.Exec(ctx, `UPDATE chats SET status='closed',updated_at=now() WHERE id=$1 AND (client_id=$2 OR operator_id=$2)`, id, user); err != nil {
		return nil, err
	}
	return s.Chat(ctx, id, user)
}

func (s *Store) ChatBilling(ctx context.Context, id string) (*model.Chat, []model.ChatMessage, error) {
	c, err := scanChat(s.db.QueryRow(ctx, `SELECT `+chatColumns+chatFrom+`WHERE c.id=$1`, id))
	if err != nil {
		return nil, nil, err
	}
	rows, err := s.db.Query(ctx, `SELECT id,chat_id,sender_id,request_key,'' AS body,characters,units,cost,(extract(epoch FROM created_at)*1000)::bigint,seq,refunded FROM chat_messages WHERE chat_id=$1 AND cost>0 ORDER BY seq DESC LIMIT 200`, id)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	messages := []model.ChatMessage{}
	for rows.Next() {
		m, e := scanMessage(rows)
		if e != nil {
			return nil, nil, e
		}
		messages = append(messages, *m)
	}
	return c, messages, rows.Err()
}
func (s *Store) RefundChatMessage(ctx context.Context, actor, messageID, reason string) (string, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	var chatID string
	if err = tx.QueryRow(ctx, `SELECT chat_id FROM chat_messages WHERE id=$1`, messageID).Scan(&chatID); err != nil {
		return "", notFound(err)
	}
	c, err := scanChat(tx.QueryRow(ctx, `SELECT `+chatColumns+chatFrom+`WHERE c.id=$1 FOR UPDATE OF c`, chatID))
	if err != nil {
		return "", err
	}
	m, err := scanMessage(tx.QueryRow(ctx, `SELECT `+messageColumns+` FROM chat_messages WHERE id=$1 FOR UPDATE`, messageID))
	if err != nil {
		return "", err
	}
	if m.Refunded {
		return c.ClientID, nil
	}
	if m.Cost <= 0 {
		return "", workflow("Это сообщение не оплачивалось")
	}
	var user string
	if err = tx.QueryRow(ctx, `SELECT id FROM users WHERE id=$1 FOR UPDATE`, c.ClientID).Scan(&user); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE users SET balance=balance+$2 WHERE id=$1`, c.ClientID, m.Cost); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE operator_profiles SET earned=earned-$2 WHERE user_id=$1`, c.OperatorID, model.OperatorShare(m.Cost, c.FeePercent)); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE chat_messages SET refunded=true WHERE id=$1`, m.ID); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `INSERT INTO transactions(user_id,type,amount,title,refund_chat_message_id) VALUES($1,'refund',$2,'Возврат за сообщение в чате',$3)`, c.ClientID, m.Cost, m.ID); err != nil {
		return "", err
	}
	if err = auditTx(ctx, tx, actor, "chat.refund", messageID, map[string]any{"chatId": chatID, "amount": m.Cost, "reason": reason}); err != nil {
		return "", err
	}
	return c.ClientID, tx.Commit(ctx)
}
