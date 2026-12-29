# Backup and restore policy

Written for Neon, from its documentation on 28 December 2026. **Not in force yet:** it starts when the production database exists, the schedules below are set and one practice restore has worked.

Owner: `[name]`. Second person who can restore: `[name]`.

## What we protect

| What | Where it lives | How it is protected |
|---|---|---|
| Accounts, trips, earlier versions, saved places | Neon | The backups below |
| Code and database migrations | GitHub | Every clone is a copy |
| Settings and keys, `BETTER_AUTH_SECRET` above all | Vercel | A copy in the password manager, updated with every change |
| Trips made without an account | The traveller's browser | **Not backed up.** We never receive them |

Losing `BETTER_AUTH_SECRET` signs everyone out and makes the stored Google sign-in tokens unreadable. Trips are not affected.

## Targets

| | Target |
|---|---|
| Most data we accept losing | Minutes, for a mistake noticed within 7 days. One day if it is noticed later, one week if Neon itself is lost |
| Time to be running again | 4 hours from noticing |
| Longest a deleted account stays in a backup | 30 days. The privacy policy promises this |

## Schedule

| Backup | How often | Kept for | Covers |
|---|---|---|---|
| Neon history (instant restore) | Continuous | 7 days | Bad deploys, wrong queries |
| Neon scheduled snapshot | Daily | 14 days | Mistakes noticed late |
| Encrypted `pg_dump`, stored outside Neon and Vercel | Weekly | 28 days | Losing the Neon account |

- This needs a paid Neon plan. The free plan keeps 6 hours of history and has no scheduled snapshots. On paid plans the history window starts at 1 day, so raise it to 7.
- Backup schedules only work on a root branch, which production normally is.
- Take a manual snapshot before every production migration, with an expiry date of 14 days. Without a date, Neon keeps it for good.
- Backups hold personal data. Only the two people named above may have access.

### Weekly copy outside Neon
Use the direct connection string, not the pooled one, and a `pg_dump` at least as new as the database.
```bash
FILE="wanderboard-$(date +%F).dump.age"
pg_dump --format=custom --no-owner "$DIRECT_DATABASE_URL" | age --recipient "$BACKUP_PUBLIC_KEY" > "$FILE"
```
Run it with `set -o pipefail`, so that a failed dump isn't mistaken for a backup. Keep the private key in the password manager, never beside the files. Set the storage to delete files after 28 days.

## Restoring
A restore replaces the whole database. It also **brings back accounts that people deleted** after the restore point, so steps 5 and 6 are not optional.

1. **Decide.** If only one traveller's data is affected, don't restore production. Create a separate branch from the earlier time and copy back only what is needed.
2. **Close accounts.** Remove `DATABASE_URL` from the production settings in Vercel and redeploy. The app keeps working without accounts, and nobody can save into a database that is about to be replaced.
3. **Choose the latest moment before the damage.** Neon's Time Travel Assist can check it with read-only queries first.
4. **Restore** on Neon's Backup & restore page. Neon keeps the state from before as a branch named `<branch>_old_<time>`. The connection string stays the same.
5. **List the accounts that still existed**, from that `_old_` branch:
   ```bash
   psql "$OLD_BRANCH_URL" -c '\copy (select id from "user") to kept.csv'
   ```
   Check the number of lines. If the damage itself removed accounts, this list is too short: stop and work out which were deleted by their owners.
6. **Remove the ones their owners deleted**, and sign everyone out, in the restored database. Save this as `after-restore.sql` and run `psql "$DIRECT_DATABASE_URL" -v ON_ERROR_STOP=1 -f after-restore.sql`:
   ```sql
   begin;
   create temp table kept_user (id text primary key);
   \copy kept_user from kept.csv
   -- Look at this number before going on. It should be small.
   select count(*) as accounts_to_remove from "user" where id not in (select id from kept_user);
   delete from "user" where id not in (select id from kept_user);
   delete from session;
   delete from verification;
   -- Change to commit once the number is right.
   rollback;
   ```
   Accounts created after the restore point are lost. Their owners can sign in again, but start empty.
7. **Update the database structure** with `pnpm db:migrate`, if the restore point is older than the latest migration.
   Then **turn off every shared trip link**, because the restore also brings back links that their owners had turned off: `psql "$DIRECT_DATABASE_URL" -c 'delete from trip_share'`. Owners can turn sharing on again, which makes a new link.
8. **Reopen.** Put `DATABASE_URL` back, redeploy, check that `/api/health` answers 200, then sign in and open a trip.
9. **Clean up.** Delete `kept.csv` now, and the `_old_` branch within 14 days. It holds deleted accounts too.
10. **Tell people** what was lost. If personal data was exposed or lost, check whether the law requires a report. Some deadlines are as short as 72 hours.

If Neon itself is lost, create a new Postgres database with PostGIS, then:
```bash
age --decrypt --identity backup.key wanderboard-DATE.dump.age | pg_restore --no-owner --dbname "$NEW_DIRECT_DATABASE_URL"
```
Continue from step 7. There is no `_old_` branch to compare with, so accounts deleted since that copy will be back. Honour those requests again as far as they are known.

## Practice
Once before launch, then every three months: restore to a **new branch**, never over production, run steps 5 to 7 against it, and open a trip with the app running locally. Then restore the newest `pg_dump` into an empty database. Delete both afterwards.

| Date | Restored from | Time taken | Worked? | By |
|---|---|---|---|---|
| | | | | |

## If we choose Supabase instead
The Pro plan keeps daily backups for 7 days, and point-in-time recovery costs extra. The targets, the weekly copy and steps 5 and 6 still apply, but Supabase leaves no `_old_` branch: save the list of accounts from step 5 **before** restoring.

## Sources
[Neon plans](https://neon.com/docs/introduction/plans), [instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore), [snapshots and schedules](https://neon.com/docs/guides/backup-restore), [pg_dump](https://neon.com/docs/manage/backup-pg-dump), [Supabase backups](https://supabase.com/docs/guides/platform/backups)
