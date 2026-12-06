BEGIN;

-- Add the book associated with each thread.
ALTER TABLE threads
ADD COLUMN IF NOT EXISTS book_id INTEGER
REFERENCES books(id) ON DELETE CASCADE;

-- Preserve the original book of every existing passage thread.
UPDATE threads t
SET book_id = p.book_id
FROM passages p
WHERE t.passage_id = p.id
AND t.book_id IS NULL;

ALTER TABLE threads
ALTER COLUMN book_id SET NOT NULL;

-- General discussion threads do not require a passage or offsets.
ALTER TABLE threads
ALTER COLUMN passage_id DROP NOT NULL,
ALTER COLUMN start_offset DROP NOT NULL,
ALTER COLUMN end_offset DROP NOT NULL;

-- Replace the old range constraint.
ALTER TABLE threads
DROP CONSTRAINT IF EXISTS threads_check;

ALTER TABLE threads
DROP CONSTRAINT IF EXISTS threads_anchor_check;

ALTER TABLE threads
ADD CONSTRAINT threads_anchor_check CHECK (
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
);

COMMIT;