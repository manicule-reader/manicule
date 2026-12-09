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

### Existing database migration

If your database was created before whole-book discussions
were introduced, apply the following migration:

```bash
psql "YOUR_DATABASE_URL" -v ON_ERROR_STOP=1 -f app/db/migrations/001_general_discussion.sql
```

Use the same database URL as your `.env`.

This migration adds book IDs to existing threads and allows
whole-book discussions without passage offsets. Existing
threads and comments are preserved.

Fresh installations using the latest schema.sql do not
require this migration.
 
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
 
Open http://localhost:3000/read/1
 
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