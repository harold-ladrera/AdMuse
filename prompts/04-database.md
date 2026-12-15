# 04 · Database

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Create the database we planned using the prisma skills, exactly as written in our data model document, in one first migration. Then move the sample chats into it as development data for my account and read them from the database instead of the sample file, so each user only ever sees their own. If anything we planned doesn't fit Prisma, ask me before changing it."

## Goal

The seven tables in `docs/data-model.md` exist in Postgres, created by one committed migration. The studio reads chats, messages, ads and credits from them. The user's account shows the five sample chats. Every other account starts empty, and nobody can see anyone else's chats.

## Out of scope

- Every write from the app: sending, generating, choosing an ad, rename, delete. The seed is the only writer.
- Credits logic (`db.raw.sql` conditional charge), jobs, cleanup, webhooks, uploads, Clerk Billing.

## Decisions

Asked:

- Decision: until billing exists everyone counts as Free (10 a month), because nobody should get Pro by accident. `used` is real. The sample chats hold 16 jobs, 3 refunded, so `used` is 13 and the user's pill shows 0 left. The old sample numbers (Pro, 37 of 200) go, because `used` must equal the ledger.
- Decision: sample photos stay local in `public/studio-samples/`, because uploads aren't built. Their rows get placeholder ids, `samples/<asset id>/<file name>`, and one function in `lib/data/` turns those into local paths. The uploads plan removes it.

Defaults picked:

- **Everything planned fits Prisma 8.** Nothing in the data model changes. Three things are written in a particular way:
  - Prisma has no `sort: Desc`. The chat list index uses `expression: "userId", "updatedAt" DESC`, which gives exactly the planned index.
  - Prisma adds an index for every foreign key. `index: false` on each relation keeps only the planned ones.
  - A job's image is read through a list relation (`results`), because Prisma wants the whole two-column key unique for a single one. The database still allows only one image per job.
- `requiredCapabilities` uses `postgres17`, because the database runs Postgres 17.2 and the scaffold's default is 18.
- The document doesn't say what deleting does to linked rows. Deleting a Chat cascades to its messages, assets and generations, because they point at each other in a loop that separate deletes can't undo. Everything else is `NoAction`, so a User with data can't be deleted by accident and credit entries outlive chats. An account is erased in order: chats, entries, periods, user.
- Ids are `uuid(7)`, made by the client. Times are `timestamptz(3)`, read as `Date`. `periodStart` is a string such as `2026-12-01`. Fixed values are Prisma enums, stored as text with a check.
- Length checks cover what the document states: user text 1 to 500, headline 1 to 80. `Generation.prompt` gets none.
- Seed data follows the model's rules, so it differs from the sample file:
  - Chat ids become UUIDs, so sample URLs change.
  - "Prefer any specific style or mood?" goes, as the document asks. That reply becomes "Got it. Describe the look you want, and I'll make your ads."
  - The first message holds the photo, and later messages leave it empty because the latest photo carries on.
  - "Private Chat" isn't seeded. It belonged to a made-up user, and ownership is proven with a temporary second user instead.
- Alt text has no column, so it is derived: "Product photo for <chat title>" and "Ad for: <prompt, shortened>".
- `failureCode` values so far are `provider_refused` and `timed_out`. The data layer turns them into the two sentences the samples use, with a general one for unknown codes.
- `SAMPLE_DELAY_MS` and `SAMPLE_FAIL` go with the sample file.
- The account to seed comes from `SEED_USER_ID` in `.env`, so no personal id is in git.
- New packages: `@prisma/orm-postgres` and its four required platform packages, all pinned to `8.0.0-rc.28` (what `prisma` 8.0.0-rc.43 uses), `pg`, `temporal-polyfill`, `dotenv` and `zod`. Dev only: `tsx` and `@types/pg`.

## Context

- Read: `docs/data-model.md`, plans 02 and 03, `lib/data/*`, `app/studio/**`, `components/studio/{composer,chat-workspace}.tsx`.
- Skill: `prisma-8` (contract, migrations, migration-model, runtime, queries-postgres, build). Next.js has no Prisma plugin, so `contract emit` is run by hand.
- The database was checked read only: Postgres 17.2, no tables of ours.
- A prototype of the contract was emitted, planned, migrated and verified on a throwaway local Postgres (PGlite). 36 rule-breaking writes were refused, and erasing a chat and a user left other users' rows alone. Two things still need the real database: the error shape through Prisma (PGlite's socket misreports after an error), and the Asset to Generation chat rule on its own (the unique rule fired first in that test).

## Design

- **Principle:** the database enforces the rules, and one data layer scopes every read to its owner, so no page can forget.
- **Data:** User, Chat, Message, Asset, Generation, UsagePeriod and CreditEntry, with every column, key, check and index in `docs/data-model.md`. Migration `init`, 41 operations in the prototype.
- **Flow (read):** page → `requireUserId()` → `lib/data/studio.ts` function with `userId` → one query filtered by `userId` and `deletedAt IS NULL` [network call] → rows mapped to the types in `studio-types.ts` → components, which don't change.
  - `listChats`: chats newest first, each with its first photo.
  - `getChat`: one chat with messages by `position` and generations by `createdAt`. Retried jobs are hidden, so only the latest attempt shows.
  - `getUsage`: this UTC month's row, or 0 when there is none. `remaining` never goes below 0.
- **Flow (seed):** `npx tsx prisma/seed.ts` → checks `SEED_USER_ID`, refuses when `NODE_ENV` is production → adds everything in one [transaction]. Ids are derived from the user id, so a second run finds the chats and changes nothing. It never deletes.
- **Invariants:**
  - 1 (ownership): every query filters by `userId`. A bad id, a missing chat, a deleted chat and someone else's chat all return null.
  - 2, 3, 4 and 7: their unique rules and checks now exist. The code that uses them comes later.
  - 6: versions are rows with `parentId`.
  - 9: `chatId` is checked with zod as a UUID.
- **Failure modes:**
  - Migration fails halfway: fix and run it again. Never reset.
  - Seed fails: the transaction rolls back and nothing is added.
  - Database down: the existing error pages show.
- **Trade-offs:** cascade from Chat, against deleting by hand. By hand needs the link loop broken first in every cleanup. The cost is that a stray chat delete also loses its list of files, so only the cleanup may delete chats.

## Cost

0 generations and 0 Cloudinary credits.

## Steps

- [x] 1. Add the packages, and commit them with the Prisma CLI and skills files already in the working tree. (check: `npm ls` shows one copy of each `@prisma/orm-*`)
- [x] 2. `prisma.config.ts` (keeping its `skills` section), `prisma/contract.prisma`, `prisma/db.ts`. (check: `contract emit` succeeds and typecheck passes)
- [x] 3. Plan the one migration, `init`, and compare its SQL with `docs/data-model.md` line by line. (check: every rule and index is there, and nothing extra)
- [x] 4. Apply it to the database in `.env`. (check: `migration status` and `db verify` are clean)
- [x] 5. Prove the rules on the real database with temporary users, then remove them. (check: every bad write refused with 23503, 23505 or 23514; chat and user erase work; 0 rows left)
- [x] 6. `prisma/seed.ts`. Find the user's Clerk id by listing the dev instance's users and matching locally, and ask if it isn't clear which one. (check: 5 chats, 16 jobs, `used` 13 equals the ledger; a second run adds nothing)
- [x] 7. `lib/plans.ts` and the new `lib/data/studio.ts`, zod in the chat page, delete the sample file. (check: typecheck; no import of `lib/data/sample`)
- [x] 8. Change the composer note to "Sending and generating aren't built yet." (check: on screen)
- [x] 9. Run everything under Verification, then close out.

## Files

- Create: `prisma/{contract.prisma,contract.json,contract.d.ts,db.ts,seed.ts}`, `migrations/**`, `lib/plans.ts`
- Change: `package.json`, `package-lock.json`, `prisma.config.ts`, `.env.example` (`DATABASE_URL`, `SEED_USER_ID`, minus the sample switches), `lib/data/studio.ts`, `app/studio/[chatId]/page.tsx`, `components/studio/composer.tsx`, `prompts/README.md`
- Delete: `lib/data/sample/studio.ts`

## Acceptance criteria

- WHEN the user signs in to their account THE APP SHALL show the five sample chats, read from the database, looking as they do now.
- WHEN any other account signs in THE APP SHALL show the empty chat list and 10 credits.
- WHEN someone opens a chat that is missing, deleted or not theirs, or an id that isn't a UUID, THE APP SHALL show the same not-found page.
- WHEN a write breaks a rule in "What the database enforces" THE DATABASE SHALL refuse it.
- WHEN the seed runs twice THE DATABASE SHALL hold one copy.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`.
- `npx prisma migration status` and `npx prisma db verify`.
- Principle check: call `getChat` with the user's real chat id and another user's id, and get null. Then do the same in the browser with a second Clerk test user, and compare the page with one for a missing chat.
- Self check: `used` equals the sum of `amount`, each job has one charge, and a refund exists exactly when it failed.
- Screenshots of `/studio` and each sample chat at 1440 and 390, compared with today's.

## Risks and open questions

- Prisma 8 is a release candidate, and it hasn't been run inside this Next.js app yet. If it doesn't bundle, the likely fix is `serverExternalPackages`.
- Three sample chats hold jobs that wait or run forever (Sneaker, Headphone, Coffee). When the sweeper is built it will pick them up, so that plan must re-seed or ignore them.
- Erasing one image checks `Generation.sourceAssetId`, which has no plain index in the agreed model. That is fine at this size. The cleanup plan should measure it and may propose an index.
- A database from `npx create-db` is deleted after 24 hours unless it is claimed.

## Result

Shipped as planned. The seven tables were created by one migration, `20261215T0711_init` (41 operations), and nothing in `docs/data-model.md` had to change. The user's account has the five sample chats, and the studio reads everything from Postgres.

How the build differed from the plan, and why:

- **`await io()` starts every read in `lib/data/studio.ts`.** Prisma makes a random id for each query, and Next.js refuses that while prerendering. It only showed as an error in `next dev`. The build passed without it.
- **ESLint ignores** the copied skills folders, `prisma/contract.d.ts` and `migrations/snapshots/`. Their generated code failed our rules.
- **The seed account** was chosen by the user, because no Clerk account used the email on file.
- `SampleModeNote` is now `ReadOnlyNote`. `serverExternalPackages` wasn't needed.

Verified on the real database: 38 rule-breaking writes refused with 23503, 23505 or 23514 (read as `error.sqlState`), and erasing a chat and a user left other rows alone. `used` is 13 and equals the ledger. The seed adds nothing the second time. In the browser, as the Clerk test user: an empty list and 10 credits, and the user's chat, a missing chat and a bad id all show the same page with no title leaked. With temporary samples, all five chats showed, with no horizontal scroll at 390 px, and a soft-deleted chat disappeared. With the database down, the error page shows. Those temporary rows were removed.

Not verified: signing in as the user's own account. Its data was checked through the data layer only.

One prompt that would have produced this in one pass: "Build plan 04 with `postgres17` capabilities, `index: false` on every relation, the descending index as an expression, and `await io()` before every Prisma read."

## What we learned

Put the rules where they can't be skipped. The database refuses a bad row whichever code path writes it, and one data layer that always takes `userId` means no page can forget to check the owner. A passing build isn't proof: the prerender problem only appeared in dev mode.
