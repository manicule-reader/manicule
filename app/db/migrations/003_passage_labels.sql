BEGIN;

ALTER TABLE passages
ADD COLUMN IF NOT EXISTS label TEXT;

ALTER TABLE passages
ADD COLUMN IF NOT EXISTS is_verse BOOLEAN NOT NULL DEFAULT false;

-- Number paragraphs within each section.
WITH numbered_passages AS (
    SELECT
        p.id,
        s.seq AS section_seq,
        ROW_NUMBER() OVER (
            PARTITION BY p.section_id
            ORDER BY p.seq, p.id
        ) AS paragraph_number
    FROM passages p
    JOIN sections s ON s.id = p.section_id
)
UPDATE passages p
SET label = n.section_seq::TEXT || '.' ||
            n.paragraph_number::TEXT
FROM numbered_passages n
WHERE p.id = n.id
AND p.label IS NULL;

ALTER TABLE passages
ALTER COLUMN label SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS passages_book_id_label_key
ON passages (book_id, label);

COMMIT;