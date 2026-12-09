BEGIN;

-- Public discussion
ALTER TABLE groups
ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE groups
ALTER COLUMN owner_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS one_public_group_per_book
    ON groups (book_id) WHERE is_public;

-- Private texts
ALTER TABLE books
ADD COLUMN IF NOT EXISTS uploaded_by INTEGER
REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE books
ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT false;

-- Give every book already in the database its public discussion group
INSERT INTO groups (name, book_id, invite_code, is_public)
SELECT 'Public discussion', b.id, 'public-' || b.id, true
FROM books b
WHERE NOT b.is_private
ON CONFLICT DO NOTHING;

COMMIT;