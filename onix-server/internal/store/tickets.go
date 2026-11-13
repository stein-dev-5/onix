package store

import (
	"context"
	"onix/server/internal/model"
)

const ticketColumns = `t.id,t.user_id,u.name,t.subject,t.kind,t.status,(extract(epoch FROM t.created_at)*1000)::bigint,(extract(epoch FROM t.updated_at)*1000)::bigint`

func (s *Store) Tickets(ctx context.Context, user string) ([]model.SupportTicket, error) {
	rows, err := s.db.Query(ctx, `SELECT `+ticketColumns+` FROM support_tickets t JOIN users u ON u.id=t.user_id WHERE $1='' OR t.user_id::text=$1 ORDER BY t.updated_at DESC LIMIT 200`, user)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.SupportTicket{}
	for rows.Next() {
		var t model.SupportTicket
		if err = rows.Scan(&t.ID, &t.UserID, &t.Name, &t.Subject, &t.Kind, &t.Status, &t.CreatedAt, &t.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}
func (s *Store) Ticket(ctx context.Context, id, user string) (*model.SupportTicket, []model.SupportMessage, error) {
	var t model.SupportTicket
	err := s.db.QueryRow(ctx, `SELECT `+ticketColumns+` FROM support_tickets t JOIN users u ON u.id=t.user_id WHERE t.id=$1 AND ($2='' OR t.user_id::text=$2)`, id, user).Scan(&t.ID, &t.UserID, &t.Name, &t.Subject, &t.Kind, &t.Status, &t.CreatedAt, &t.UpdatedAt)
	if err != nil {
		return nil, nil, notFound(err)
	}
	rows, err := s.db.Query(ctx, `SELECT m.id,m.sender_id,u.name,u.role,m.body,(extract(epoch FROM m.created_at)*1000)::bigint FROM support_messages m JOIN users u ON u.id=m.sender_id WHERE m.ticket_id=$1 ORDER BY m.created_at,m.id LIMIT 500`, id)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	messages := []model.SupportMessage{}
	for rows.Next() {
		var m model.SupportMessage
		if err = rows.Scan(&m.ID, &m.SenderID, &m.SenderName, &m.Role, &m.Body, &m.CreatedAt); err != nil {
			return nil, nil, err
		}
		messages = append(messages, m)
	}
	return &t, messages, rows.Err()
}
func (s *Store) CreateTicket(ctx context.Context, user, subject, kind, body string) (string, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	var owner string
	if err = tx.QueryRow(ctx, `SELECT id FROM users WHERE id=$1 FOR UPDATE`, user).Scan(&owner); err != nil {
		return "", err
	}
	var count int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM support_tickets WHERE user_id=$1 AND status<>'closed'`, user).Scan(&count); err != nil {
		return "", err
	}
	if count >= 10 {
		return "", workflow("У вас уже есть 10 открытых обращений. Напишите в существующее")
	}
	var id string
	if err = tx.QueryRow(ctx, `INSERT INTO support_tickets(user_id,subject,kind) VALUES($1,$2,$3) RETURNING id`, user, subject, kind).Scan(&id); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `INSERT INTO support_messages(ticket_id,sender_id,body) VALUES($1,$2,$3)`, id, user, body); err != nil {
		return "", err
	}
	if err = tx.Commit(ctx); err != nil {
		return "", err
	}
	return id, nil
}
func (s *Store) ReplyTicket(ctx context.Context, id, sender, owner, body, status string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var actualOwner string
	if err = tx.QueryRow(ctx, `SELECT user_id FROM support_tickets WHERE id=$1 FOR UPDATE`, id).Scan(&actualOwner); err != nil {
		return notFound(err)
	}
	if owner != "" && owner != actualOwner {
		return ErrDenied
	}
	var count int
	if err = tx.QueryRow(ctx, `SELECT count(*) FROM support_messages WHERE ticket_id=$1`, id).Scan(&count); err != nil {
		return err
	}
	if count >= 500 {
		return workflow("Переписка слишком длинная. Создайте новое обращение")
	}
	if body != "" {
		if _, err = tx.Exec(ctx, `INSERT INTO support_messages(ticket_id,sender_id,body) VALUES($1,$2,$3)`, id, sender, body); err != nil {
			return err
		}
	}
	if status == "" {
		if owner == "" {
			status = "waiting_user"
		} else {
			status = "open"
		}
	}
	if _, err = tx.Exec(ctx, `UPDATE support_tickets SET status=$2,updated_at=now() WHERE id=$1`, id, status); err != nil {
		return err
	}
	if owner == "" {
		if err = auditTx(ctx, tx, sender, "support.replied", id, map[string]any{"status": status}); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
