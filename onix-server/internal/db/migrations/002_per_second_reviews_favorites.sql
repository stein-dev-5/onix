-- Per-second billing: calls track billed seconds instead of started minutes.
ALTER TABLE calls RENAME COLUMN minutes_billed TO billed_seconds;
UPDATE calls SET billed_seconds = billed_seconds * 60;

-- One review per paid call, left by the client.
CREATE TABLE reviews (
    call_id     uuid PRIMARY KEY REFERENCES calls (id),
    operator_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    client_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    rating      int NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     text,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_by_operator ON reviews (operator_id, created_at DESC);

CREATE TABLE favorites (
    client_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    operator_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (client_id, operator_id)
);
