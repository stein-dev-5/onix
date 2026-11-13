ALTER TABLE users ADD COLUMN auth_version integer NOT NULL DEFAULT 0;
ALTER TABLE operator_profiles
 ADD COLUMN verification_status text NOT NULL DEFAULT 'draft' CHECK (verification_status IN ('draft','pending','approved','rejected')),
 ADD COLUMN verification_note text NOT NULL DEFAULT '',
 ADD COLUMN verification_submitted_at timestamptz,
 ADD COLUMN verification_reviewed_at timestamptz,
 ADD COLUMN accepts_calls boolean NOT NULL DEFAULT true,
 ADD COLUMN accepts_chat boolean NOT NULL DEFAULT false,
 ADD COLUMN price_per_message bigint NOT NULL DEFAULT 0 CHECK (price_per_message BETWEEN 0 AND 1000000);
UPDATE operator_profiles SET online=false;
CREATE TABLE verification_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id),
 filename text NOT NULL, storage_name text NOT NULL UNIQUE, mime text NOT NULL,
 size bigint NOT NULL CHECK (size BETWEEN 1 AND 10485760), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verification_docs_user ON verification_documents(user_id);
CREATE TABLE payout_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), operator_id uuid NOT NULL REFERENCES users(id),
 request_key uuid NOT NULL, amount bigint NOT NULL CHECK (amount>=10000),
 phone text NOT NULL, bank text NOT NULL, recipient text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','rejected')),
 note text NOT NULL DEFAULT '', payment_reference text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz,
 UNIQUE(operator_id,request_key)
);
CREATE INDEX payouts_operator ON payout_requests(operator_id,created_at DESC);
CREATE TABLE support_tickets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id),
 subject text NOT NULL, kind text NOT NULL CHECK (kind IN ('general','billing','technical','account_deletion')),
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','waiting_user','closed')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_user ON support_tickets(user_id,updated_at DESC);
CREATE TABLE support_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid NOT NULL REFERENCES support_tickets(id),
 sender_id uuid NOT NULL REFERENCES users(id), body text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_messages_ticket ON support_messages(ticket_id,created_at,id);
CREATE TABLE password_resets (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id),
 expires_at timestamptz NOT NULL, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_resets_user ON password_resets(user_id);
ALTER TABLE transactions DROP CONSTRAINT transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK(type IN ('topup','call','refund','payout','adjustment','chat'));

ALTER TABLE calls ADD COLUMN fee_percent bigint NOT NULL DEFAULT 0 CHECK (fee_percent BETWEEN 0 AND 100);
CREATE TABLE service_settings (key text PRIMARY KEY, value bigint NOT NULL CHECK(value BETWEEN 0 AND 100));
CREATE TABLE chats (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid NOT NULL REFERENCES users(id),
 operator_id uuid NOT NULL REFERENCES users(id), status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 price_per_message bigint NOT NULL CHECK(price_per_message BETWEEN 1 AND 1000000),
 fee_percent bigint NOT NULL CHECK(fee_percent BETWEEN 0 AND 100),
 total bigint NOT NULL DEFAULT 0, operator_share bigint NOT NULL DEFAULT 0,
 client_read_seq bigint NOT NULL DEFAULT 0, operator_read_seq bigint NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_open_chat_per_pair ON chats(client_id,operator_id) WHERE status='open';
CREATE INDEX chats_client ON chats(client_id,updated_at DESC);
CREATE INDEX chats_operator ON chats(operator_id,updated_at DESC);
CREATE TABLE chat_messages (
 seq bigserial UNIQUE, id uuid PRIMARY KEY DEFAULT gen_random_uuid(), chat_id uuid NOT NULL REFERENCES chats(id),
 sender_id uuid NOT NULL REFERENCES users(id), request_key uuid NOT NULL,
 body text NOT NULL, characters integer NOT NULL CHECK(characters BETWEEN 1 AND 10000),
 units integer NOT NULL CHECK(units BETWEEN 1 AND 20), cost bigint NOT NULL DEFAULT 0, refunded boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(chat_id,sender_id,request_key)
);
CREATE INDEX chat_messages_thread ON chat_messages(chat_id,created_at,id);
ALTER TABLE transactions ADD COLUMN chat_message_id uuid UNIQUE REFERENCES chat_messages(id);
ALTER TABLE transactions ADD COLUMN refund_chat_message_id uuid UNIQUE REFERENCES chat_messages(id);
