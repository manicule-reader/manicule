# manicule
 
Read together, argue with the text.
 
## Setup
 
You need Node 22+ and PostgreSQL 17.
 
```
git clone https://github.com/manicule-reader/manicule.git
cd manicule
npm install
cp .env.example .env
```
 
### Database
 
**Mac (Homebrew)**
 
```
brew install postgresql@17
brew services start postgresql@17
createdb manicule
```
 
In `.env`:
 
```
DATABASE_URL=postgresql://localhost:5432/manicule
```
 
**Windows**
 
Install PostgreSQL 17 from postgresql.org/download/windows. The installer asks for a password for the `postgres` user. Then:
 
```
createdb -U postgres manicule
```
 
In `.env`:
 
```
DATABASE_URL=postgresql://postgres:YOURPASSWORD@localhost:5432/manicule
```
 
If `psql` or `createdb` isn't recognized, they're in `C:\Program Files\PostgreSQL\17\bin`.

### Existing database migrations

If you are updating an existing installation, back up your
database and apply any missing migrations in numerical order.

Use the same database URL as your `.env`.

#### 001 - Whole-book discussions

```bash
psql "YOUR_DATABASE_URL" -v ON_ERROR_STOP=1 -f app/db/migrations/001_general_discussion.sql
```

Adds book IDs to existing threads and supports whole-book
discussions without passage offsets.

#### 002 - Public and private texts

```bash
psql "YOUR_DATABASE_URL" -v ON_ERROR_STOP=1 -f app/db/migrations/002_public_and_private_texts.sql
```

Adds public discussion groups and private text support.

#### 003 - Passage labels and verse formatting

```bash
psql "YOUR_DATABASE_URL" -v ON_ERROR_STOP=1 -f app/db/migrations/003_passage_labels.sql
```

Assigns unique labels to existing passages without changing
their IDs or text. Existing highlights, threads and comments
are preserved.

New prose imports use section.paragraph labels, while supported
drama imports use act.scene.line labels.

Drama line numbers are based on the imported source and may
differ from published edition line numbers.

Fresh installations using the latest schema.sql do not require
these migrations.

Coordinate migrations with the updated server deployment.
Do not run sample.sql against a production database.

Private text uploads support prose and poetry formatting.
Prose joins hard-wrapped lines, while poetry preserves
line breaks. Plays with recognizable Act and Scene headings
are detected automatically.

Passage labels use sequential section and paragraph numbers
for prose, and act.scene.line numbers for supported plays.
Drama line numbers refer to source lines rather than a
standard scholarly edition.

Existing imported passages are not reformatted automatically,
so saved highlight offsets remain valid.
 
### Tables and sample data
 
```
psql "postgresql://localhost:5432/manicule" -f app/db/schema.sql
psql "postgresql://localhost:5432/manicule" -f app/db/sample.sql
```
 
Use the same URL as your `.env`. `schema.sql` can be rerun
to create missing tables, but it does not update existing
table definitions.

`sample.sql` resets book data and associated groups,
memberships, threads, and comments. Only run it when
initializing or resetting a local development database.

The sample data includes two development accounts:

- `sample1@example.com` / `password123` (sampleuser1)
- `sample2@example.com` / `password123` (sampleuser2)

These accounts are for local development and testing only.
 
Also set `SESSION_SECRET` in `.env` to any long random string.
 
## Run
 
```
npm start
```
 
Open http://localhost:3000 to access Manicule.
 
## Troubleshooting
 
- `role "username" does not exist`: your shell or `.env` still has the placeholder URL from `.env.example`.
- `connection to server on socket ... failed`: Postgres isn't running. On Mac, `brew services start postgresql@17`.
- `Cannot find module ...`: run `npm install`.

## Importing Gutenberg texts
First, you need to pull the Gutenberg catalog to your local DB:

1. In your top-level `.env`, optionally set:
```
gutenberg_contact=someemail@random.com
```
This email would only ever be used if the script was performing in some weird way and a Gutenberg staff wanted to contact you about it.

2.
```
npm run pull-catalog
```
This will pull the catalog and upload it to your local database IF you have the database URL in your `.env`.

3. With the local server running:
```
curl http://localhost:3000/api/texts/[id]
```
where [id] is the Gutenberg ID of the text you wish to download. The catalog holds the list of these for reference.

If all of those worked properly, the text should be downloaded to your local DB, and you will be able to view it from the reader.

## Passage citations

Readers can reference passages in comments and replies using
double brackets around a passage label.

Examples:

- `[[1.2]]` references a prose passage.
- `[[3.1.78]]` references a passage in a play.

Valid citations become clickable links with passage previews
on hover or keyboard focus. Clicking a citation opens the
referenced passage, including passages in other chapters.

Invalid references remain plain text.

Citation counts appear beside passage labels and update
when new comments are posted. Counts are scoped to the
current reading group and book.

Repeated references count as separate citation occurrences.
Citation counts are calculated from stored comments, so
no additional database migration is required.

## Testing

The integration tests verify authentication, group membership,
thread isolation, comment permissions, general discussion
creation and retrieval, and invalid input handling.

Use a local development database with the sample data loaded.
For existing databases, apply any required migrations first.

Start the server with:

```bash
npm start
```

In another terminal, run:

```bash
npm test
```

The tests create temporary groups and threads and remove them
after execution.

The running server and test script must use the same local
database. Do not run these tests against production.

For existing deployments, coordinate the migration with the
updated server deployment because thread creation now requires
a book ID.

If your database was created before public discussion and private texts, also run:

```bash
psql "YOUR_DATABASE_URL" -v ON_ERROR_STOP=1 -f app/db/migrations/002_public_and_private_texts.sql
```

This adds the public/private columns and gives every existing book its
public discussion group. It is safe to run more than once.