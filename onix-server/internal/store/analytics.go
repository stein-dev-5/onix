package store

import (
	"context"
	"time"
)

type AnalyticsFilter struct {
	From     time.Time `json:"from"`
	Until    time.Time `json:"until"`
	Category string    `json:"category"`
}

type AnalyticsDefinition struct {
	ID      string   `json:"id"`
	Title   string   `json:"title"`
	Columns []string `json:"columns"`
	query   string
}

func AnalyticsDefinitions() []AnalyticsDefinition {
	return []AnalyticsDefinition{
		{ID: "calls", Title: "Звонки по специалистам", Columns: []string{"Специалист", "Категория", "Звонки", "Секунды", "Оборот, коп.", "Возвраты, коп."}, query: `
SELECT operator.name AS "Специалист", profile.category AS "Категория", count(*) AS "Звонки",
sum(call.billed_seconds) AS "Секунды", sum(call.total) AS "Оборот, коп.", sum(call.refunded) AS "Возвраты, коп."
FROM calls call JOIN users operator ON operator.id=call.operator_id
JOIN operator_profiles profile ON profile.user_id=operator.id JOIN users client ON client.id=call.client_id
WHERE call.created_at >= ? AND call.created_at < ? AND (? = '' OR profile.category = ?)
GROUP BY operator.id, operator.name, profile.category HAVING count(*) > 0 ORDER BY sum(call.total) DESC, operator.id LIMIT 5001`},
		{ID: "chats", Title: "Платные сообщения по специалистам", Columns: []string{"Специалист", "Категория", "Сообщения", "Символы", "Единицы оплаты", "Оборот, коп."}, query: `
SELECT operator.name AS "Специалист", profile.category AS "Категория", count(message.id) AS "Сообщения",
sum(message.characters) AS "Символы", sum(message.units) AS "Единицы оплаты", sum(message.cost) AS "Оборот, коп."
FROM chat_messages message JOIN chats chat ON chat.id=message.chat_id
JOIN users operator ON operator.id=chat.operator_id JOIN operator_profiles profile ON profile.user_id=operator.id
WHERE message.created_at >= ? AND message.created_at < ? AND (? = '' OR profile.category = ?)
AND message.cost > 0 AND NOT message.refunded
GROUP BY operator.id, operator.name, profile.category HAVING count(message.id)>0 ORDER BY sum(message.cost) DESC, operator.id LIMIT 5001`},
		{ID: "wallet", Title: "Движение средств по дням", Columns: []string{"Дата UTC", "Тип", "Операции", "Сумма, коп."}, query: `
SELECT to_char(transaction.created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS "Дата UTC",
transaction.type AS "Тип", count(*) AS "Операции", sum(transaction.amount) AS "Сумма, коп."
FROM transactions transaction JOIN users account ON account.id=transaction.user_id
LEFT JOIN calls call ON call.id=transaction.call_id LEFT JOIN chat_messages message ON message.id=transaction.chat_message_id
LEFT JOIN chats chat ON chat.id=message.chat_id
LEFT JOIN operator_profiles profile ON profile.user_id=coalesce(call.operator_id,chat.operator_id)
WHERE transaction.created_at >= ? AND transaction.created_at < ? AND (? = '' OR profile.category = ?)
GROUP BY "Дата UTC",transaction.type HAVING count(*)>0 ORDER BY "Дата UTC",transaction.type LIMIT 5001`},
		{ID: "payouts", Title: "Заявки на выплаты", Columns: []string{"Специалист", "Категория", "Статус", "Заявки", "Сумма, коп."}, query: `
SELECT operator.name AS "Специалист", profile.category AS "Категория", payout.status AS "Статус",
count(*) AS "Заявки", sum(payout.amount) AS "Сумма, коп."
FROM payout_requests payout JOIN users operator ON operator.id=payout.operator_id
JOIN operator_profiles profile ON profile.user_id=operator.id
WHERE payout.created_at >= ? AND payout.created_at < ? AND (? = '' OR profile.category = ?)
GROUP BY operator.id,operator.name,profile.category,payout.status HAVING count(*)>0
ORDER BY sum(payout.amount) DESC,operator.id,payout.status LIMIT 5001`},
		{ID: "support", Title: "Обращения в поддержку", Columns: []string{"Тема обращения", "Статус", "Обращения", "Ответы", "Последнее сообщение UTC"}, query: `
SELECT ticket.kind AS "Тема обращения", ticket.status AS "Статус", count(DISTINCT ticket.id) AS "Обращения",
count(message.id) AS "Ответы", to_char(max(message.created_at) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "Последнее сообщение UTC"
FROM support_tickets ticket JOIN users account ON account.id=ticket.user_id
LEFT JOIN support_messages message ON message.ticket_id=ticket.id
LEFT JOIN operator_profiles profile ON profile.user_id=account.id
WHERE ticket.created_at >= ? AND ticket.created_at < ? AND (? = '' OR profile.category = ?)
GROUP BY ticket.kind,ticket.status HAVING count(DISTINCT ticket.id)>0 ORDER BY ticket.kind,ticket.status LIMIT 5001`},
	}
}

func analyticsDefinition(id string) (AnalyticsDefinition, error) {
	for _, definition := range AnalyticsDefinitions() {
		if definition.ID == id {
			return definition, nil
		}
	}
	return AnalyticsDefinition{}, ErrNotFound
}

func (s *Store) Analytics(ctx context.Context, id string, filter AnalyticsFilter) (AnalyticsDefinition, []map[string]any, error) {
	definition, err := analyticsDefinition(id)
	if err != nil {
		return definition, nil, err
	}
	rows := []map[string]any{}
	err = s.orm.NewRaw(definition.query, filter.From, filter.Until, filter.Category, filter.Category).Scan(ctx, &rows)
	return definition, rows, err
}
