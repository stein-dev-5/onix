-- Blocking by support.
ALTER TABLE users
    ADD COLUMN blocked_at     timestamptz,
    ADD COLUMN blocked_reason text;

-- Manual balance corrections by admins.
ALTER TABLE transactions DROP CONSTRAINT transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check
    CHECK (type IN ('topup', 'call', 'refund', 'payout', 'adjustment'));

-- Refunds issued for a call (kopecks); never more than calls.total.
ALTER TABLE calls ADD COLUMN refunded bigint NOT NULL DEFAULT 0;
ALTER TABLE calls ADD CONSTRAINT calls_refund_limit CHECK (refunded BETWEEN 0 AND total);

-- Consecutive unanswered calls; too many → operator is taken offline.
ALTER TABLE operator_profiles ADD COLUMN missed_in_row int NOT NULL DEFAULT 0;

-- Per-call timeline for support: what happened, when, reported by whom.
CREATE TABLE call_events (
    id      bigserial PRIMARY KEY,
    call_id uuid NOT NULL REFERENCES calls (id) ON DELETE CASCADE,
    at      timestamptz NOT NULL DEFAULT now(),
    source  text NOT NULL CHECK (source IN ('server', 'client', 'operator', 'admin')),
    type    text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX call_events_by_call ON call_events (call_id, at);

CREATE TABLE reports (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id       uuid NOT NULL REFERENCES calls (id),
    reporter_id   uuid NOT NULL REFERENCES users (id),
    reported_id   uuid NOT NULL REFERENCES users (id),
    reason        text NOT NULL CHECK (reason IN ('rude', 'no_help', 'technical', 'fraud', 'inappropriate', 'billing', 'other')),
    comment       text,
    status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'rejected')),
    resolution    text,
    refund_amount bigint NOT NULL DEFAULT 0,
    resolved_by   uuid REFERENCES users (id),
    created_at    timestamptz NOT NULL DEFAULT now(),
    resolved_at   timestamptz,
    UNIQUE (call_id, reporter_id)
);
CREATE INDEX reports_queue ON reports (status, created_at);

-- Who did what: admin actions and automatic decisions (auto-offline).
CREATE TABLE audit_log (
    id        bigserial PRIMARY KEY,
    at        timestamptz NOT NULL DEFAULT now(),
    actor_id  uuid REFERENCES users (id),
    action    text NOT NULL,
    target_id uuid,
    details   jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX audit_log_recent ON audit_log (at DESC);
CREATE INDEX audit_log_by_target ON audit_log (target_id, at DESC);
