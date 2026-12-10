-- Dev-only wipes book data and reloads a known sample

INSERT INTO users (username, email, password_hash)
VALUES
(
    'sampleuser1',
    'sample1@example.com',
    '$2b$10$8osTxl.BCb8xB8cCBu8.0uJSLvqVxYeCXQjC14XkbkG//gPgs.ohK'
),
(
    'sampleuser2',
    'sample2@example.com',
    '$2b$10$8osTxl.BCb8xB8cCBu8.0uJSLvqVxYeCXQjC14XkbkG//gPgs.ohK'
)
ON CONFLICT (username) DO NOTHING;

TRUNCATE books RESTART IDENTITY CASCADE;

INSERT INTO books (gutenberg_id, title, author)
VALUES (1342, 'Pride and Prejudice', 'Jane Austen');

INSERT INTO sections (book_id, seq, title) VALUES
(1, 1, 'Chapter I'),
(1, 2, 'Chapter II');

INSERT INTO passages (book_id, section_id, seq, body, label) VALUES
(1, 1, 1, $$It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.$$, '1.1'),
(1, 1, 2, $$However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.$$, '1.2'),
(1, 1, 3, $$"My dear Mr. Bennet," said his lady to him one day, "have you heard that Netherfield Park is let at last?"$$, '1.3'),
(1, 1, 4, $$Mr. Bennet replied that he had not.$$, '1.4'),
(1, 1, 5, $$"But it is," returned she; "for Mrs. Long has just been here, and she told me all about it."$$, '1.5'),
(1, 1, 6, $$Mr. Bennet made no answer.$$, '1.6'),
(1, 1, 7, $$"Do you not want to know who has taken it?" cried his wife impatiently.$$, '1.7'),
(1, 1, 8, $$"You want to tell me, and I have no objection to hearing it."$$, '1.8'),
(1, 1, 9, $$This was invitation enough.$$, '1.9'),
(1, 2, 10, $$Mr. Bennet was among the earliest of those who waited on Mr. Bingley. He had always intended to visit him, though to the last always assuring his wife that he should not go; and till the evening after the visit was paid she had no knowledge of it.$$, '2.1'),
(1, 2, 11, $$It was then disclosed in the following manner. Observing his second daughter employed in trimming a hat, he suddenly addressed her with:$$, '2.2'),
(1, 2, 12, $$"I hope Mr. Bingley will like it, Lizzy."$$, '2.3');

-- Sample reading group with two members

INSERT INTO groups (name, book_id, invite_code, owner_id)
SELECT
    'Pride and Prejudice Reading Group',
    b.id,
    'sample-pride-and-prejudice-group',
    u.id
FROM books b
JOIN users u ON u.username = 'sampleuser1'
WHERE b.gutenberg_id = 1342;

INSERT INTO group_members (group_id, user_id)
SELECT
    g.id,
    u.id
FROM groups g
JOIN users u ON u.username IN ('sampleuser1', 'sampleuser2')
WHERE g.invite_code = 'sample-pride-and-prejudice-group';

-- Every book gets a public discussion group
INSERT INTO groups (name, book_id, invite_code, is_public)
SELECT 'Public discussion', b.id, 'public-' || b.id, true
FROM books b
WHERE NOT b.is_private
ON CONFLICT DO NOTHING;