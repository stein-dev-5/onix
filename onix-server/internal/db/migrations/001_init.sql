CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    role          text NOT NULL CHECK (role IN ('client', 'operator', 'admin')),
    email         text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    name          text NOT NULL,
    avatar_url    text,
    age           int CHECK (age BETWEEN 16 AND 110),
    gender        text CHECK (gender IN ('male', 'female', 'other')),
    about         text,
    -- Client balance in kopecks.
    balance       bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE operator_profiles (
    user_id          uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    category         text NOT NULL DEFAULT 'psychology'
                     CHECK (category IN ('psychology', 'coaching', 'plumbing', 'electrics', 'repair', 'law')),
    education        text,
    experience_years int CHECK (experience_years BETWEEN 0 AND 80),
    online           boolean NOT NULL DEFAULT false,
    -- Kopecks per started minute.
    price_per_minute bigint NOT NULL DEFAULT 5000 CHECK (price_per_minute BETWEEN 100 AND 1000000),
    rating           numeric(2, 1) NOT NULL DEFAULT 0,
    reviews_count    int NOT NULL DEFAULT 0,
    -- Operator's share of all billed minutes, kopecks.
    earned           bigint NOT NULL DEFAULT 0
);
CREATE INDEX operator_profiles_listing ON operator_profiles (category, online);

CREATE TABLE calls (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    channel          text NOT NULL UNIQUE,
    client_id        uuid NOT NULL REFERENCES users (id),
    operator_id      uuid NOT NULL REFERENCES users (id),
    kind             text NOT NULL CHECK (kind IN ('audio', 'video')),
    status           text NOT NULL CHECK (status IN ('ringing', 'active', 'ended', 'declined', 'missed', 'canceled')),
    price_per_minute bigint NOT NULL,
    minutes_billed   int NOT NULL DEFAULT 0,
    total            bigint NOT NULL DEFAULT 0,
    operator_share   bigint NOT NULL DEFAULT 0,
    end_reason       text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    started_at       timestamptz,
    ended_at         timestamptz
);
CREATE INDEX calls_by_client ON calls (client_id, created_at DESC);
CREATE INDEX calls_by_operator ON calls (operator_id, created_at DESC);
-- Nobody can be in two live calls at once; the database enforces it.
CREATE UNIQUE INDEX calls_one_live_per_operator ON calls (operator_id) WHERE status IN ('ringing', 'active');
CREATE UNIQUE INDEX calls_one_live_per_client ON calls (client_id) WHERE status IN ('ringing', 'active');

CREATE TABLE transactions (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users (id),
    type       text NOT NULL CHECK (type IN ('topup', 'call', 'refund', 'payout')),
    -- Signed kopecks: positive = credit, negative = debit.
    amount     bigint NOT NULL,
    title      text NOT NULL,
    call_id    uuid UNIQUE REFERENCES calls (id),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX transactions_by_user ON transactions (user_id, created_at DESC);

CREATE TABLE devices (
    token      text PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    platform   text NOT NULL CHECK (platform IN ('android', 'ios')),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX devices_by_user ON devices (user_id);

CREATE TABLE lessons (
    id           text PRIMARY KEY,
    title        text NOT NULL,
    author       text NOT NULL,
    category     text NOT NULL,
    duration_min int NOT NULL,
    video_url    text NOT NULL,
    cover_from   text NOT NULL,
    cover_to     text NOT NULL,
    description  text NOT NULL,
    position     int NOT NULL DEFAULT 0
);

INSERT INTO lessons (id, title, author, category, duration_min, video_url, cover_from, cover_to, description, position) VALUES
('l1', 'Дыхание 4-7-8 при тревоге', 'Анна Соколова', 'psychology', 6,
 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', '#6D4BFF', '#1FB6E0',
 'Простая техника, которая за пару минут снижает уровень тревоги. Можно делать где угодно.', 1),
('l2', 'Как распознать выгорание', 'Михаил Орлов', 'psychology', 14,
 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', '#E0469B', '#6D4BFF',
 'Пять ранних признаков и что делать, пока не стало хуже.', 2),
('l3', 'Капает смеситель: чиним за 15 минут', 'Сергей Иванов', 'plumbing', 11,
 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4', '#1FB6E0', '#34D399',
 'Какие инструменты нужны, как перекрыть воду и заменить картридж.', 3),
('l4', 'Что делать, если выбило автомат', 'Дмитрий Козлов', 'electrics', 8,
 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4', '#FFC857', '#E0469B',
 'Безопасный порядок действий и когда обязательно звать мастера.', 4),
('l5', 'Постановка целей без насилия над собой', 'Елена Ветрова', 'coaching', 17,
 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4', '#5B8CFF', '#9A7BFF',
 'Как ставить цели, которые хочется выполнять.', 5);
