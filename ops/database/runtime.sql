BEGIN;
GRANT USAGE ON SCHEMA public TO fenix_runtime;
GRANT SELECT ON schema_migrations TO fenix_runtime;
GRANT SELECT, INSERT ON audit_log, call_events, reviews TO fenix_runtime;
GRANT SELECT, INSERT, UPDATE ON users, operator_profiles, calls, chats,
    chat_messages, payout_requests, reports, support_tickets, service_settings
    TO fenix_runtime;
GRANT SELECT, INSERT ON support_messages, transactions TO fenix_runtime;
GRANT UPDATE (amount) ON transactions TO fenix_runtime;
GRANT SELECT, INSERT, DELETE ON favorites, verification_documents TO fenix_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON lessons, devices, password_resets TO fenix_runtime;
GRANT USAGE, SELECT ON SEQUENCE call_events_id_seq, audit_log_id_seq,
    chat_messages_seq_seq TO fenix_runtime;
COMMIT;
