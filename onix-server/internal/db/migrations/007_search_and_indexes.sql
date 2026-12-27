ALTER TABLE users ADD COLUMN search_document tsvector GENERATED ALWAYS AS (
 setweight(to_tsvector('russian'::regconfig, coalesce(name,'')), 'A') ||
 setweight(to_tsvector('russian'::regconfig, coalesce(about,'')), 'B')
) STORED;
CREATE INDEX users_search_document ON users USING gin(search_document);
CREATE INDEX reviews_client ON reviews(client_id);
CREATE INDEX favorites_operator ON favorites(operator_id);
CREATE INDEX reports_reported ON reports(reported_id);
CREATE INDEX reports_resolved_by ON reports(resolved_by) WHERE resolved_by IS NOT NULL;
CREATE INDEX support_messages_sender ON support_messages(sender_id);
CREATE INDEX chat_messages_sender ON chat_messages(sender_id);
CREATE INDEX transactions_refund_chat ON transactions(refund_chat_message_id) WHERE refund_chat_message_id IS NOT NULL;
CREATE INDEX calls_created_at ON calls(created_at);
CREATE INDEX chat_messages_created_at ON chat_messages(created_at);
CREATE INDEX payout_requests_created_at ON payout_requests(created_at);
CREATE INDEX support_tickets_created_at ON support_tickets(created_at);
