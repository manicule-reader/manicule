CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS session (
    sid VARCHAR NOT NULL PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog (
    gutenberg_id INTEGER UNIQUE PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT,
    language TEXT,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS books (
    id SERIAL PRIMARY KEY,
    gutenberg_id INTEGER UNIQUE,
    title TEXT NOT NULL,
    author TEXT,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    is_private BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS sections (
    id SERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    title TEXT,
    UNIQUE (book_id, seq)
);

CREATE TABLE IF NOT EXISTS passages (
    id SERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    body TEXT NOT NULL,
    label TEXT NOT NULL,
    is_verse BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (book_id, seq),
    UNIQUE (book_id, label)
);

CREATE TABLE IF NOT EXISTS groups (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    book_id INTEGER NOT NULL REFERENCES books(id),
    invite_code VARCHAR(64) UNIQUE NOT NULL,
    owner_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    is_public BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- one public discussion group per book
CREATE UNIQUE INDEX IF NOT EXISTS one_public_group_per_book
    ON groups (book_id) WHERE is_public;

CREATE TABLE IF NOT EXISTS group_members (
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS threads (
    id SERIAL PRIMARY KEY,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    passage_id INTEGER REFERENCES passages(id) ON DELETE CASCADE,
    start_offset INTEGER,
    end_offset INTEGER,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT threads_anchor_check CHECK (
        (
            passage_id IS NULL
            AND start_offset IS NULL
            AND end_offset IS NULL
        )
        OR
        (
            passage_id IS NOT NULL
            AND start_offset IS NOT NULL
            AND end_offset IS NOT NULL
            AND start_offset >= 0
            AND end_offset > start_offset
        )
    )
);

CREATE TABLE IF NOT EXISTS comments (
    id SERIAL PRIMARY KEY,
    thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id),
    body TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS IDX_session_expire ON session (expire);

-- -- Public discussion: one open group per book
-- ALTER TABLE groups ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false;
-- ALTER TABLE groups ALTER COLUMN owner_id DROP NOT NULL;
-- ALTER TABLE groups ALTER COLUMN owner_id DROP NOT NULL;
-- CREATE UNIQUE INDEX IF NOT EXISTS one_public_group_per_book
--     ON groups (book_id) WHERE is_public;

-- -- Private texts: uploaded by a user
-- ALTER TABLE books ADD COLUMN IF NOT EXISTS uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
-- ALTER TABLE books ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT false;
