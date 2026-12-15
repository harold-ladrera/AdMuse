# 11 · Billing

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Now connect real billing with Clerk Billing using the clerk billing skill, where a person buys Pro and a team admin buys Team. The Upgrade button opens Clerk's checkout, and limits and features come from the plan of whatever is open, Personal or a team, checked on the server every time. An unpaid team can invite people but cannot generate. Every paid action spends those monthly generations, gives them back when a job fails, and can never charge twice or go over the limit, even with a double click, a retry or five requests at once. Show the plan and generations left in the studio."

## Goal

A person buys Pro for Personal, and a team admin buys Team for the team, in Clerk's checkout. What is open decides everything: Personal is Free or Pro, and a team is unpaid or Team. Each AI image spends one of that workspace's monthly generations, and a failed one gives it back. The studio always shows the plan and what is left.

## Out of scope

- Production billing (your own Stripe account), annual prices, trials, credit packs and email receipts.
- Clerk webhooks. No plan is stored, so there is nothing to sync.
- The sweeper (`npm run sweep`). A stuck job in a chat nobody opens keeps its charge until someone opens that chat.
- `npm run audit:credits` as a command. `check:credits` proves the same rule on its own rows.

## Decisions

Answered by the user:

- Decision: **Free previews and downloads are capped at 800 px on the long side**, with no watermark. The preview is capped too, because it shows the full 1024 × 1280 image today.
- Decision: **Free sees chats active in the last 30 days.** Older ones are hidden, never deleted, and return on Pro. An unpaid team gets the same rule.
- Decision: **an unpaid team can't generate** (from the request). This replaces the rule of plans 08 and 10 that the sender's own month pays in unpaid teams.

Defaults picked:

- **The open workspace pays, always.** `UsagePeriod` and `CreditEntry` belong to a `workspaceId`. A person's Pro never helps in a team, and a team that runs out never falls back to someone's Personal month.
- **The same cap applies to every paid action:** Generate, Edit, Background, Remove, 16:9 and Try again. Choosing an ad, headlines, crops and downloads stay free, also in an unpaid team.
- **All or nothing.** 4 variations with 3 left makes none: "This needs 4 generations and you have 3 left."
- **Number of variations:** 2 on Free, and 2, 3 or 4 on Pro and Team, chosen for a new chat and for later prompts. It starts at 2.
- **Plan changes mid month:** upgrading raises the limit at once and keeps `used`. A canceled plan works until the paid period ends, then the workspace drops to Free or unpaid. All of this is Clerk's behavior plus a limit we never store.
- **Months** stay UTC calendar months, not Clerk's billing date.
- **Pricing buttons**, signed in:
  | Open now | Pro's button | Team's button |
  |---|---|---|
  | Personal, Free | Upgrade to Pro (checkout) | Choose a team (opens "Your teams") |
  | Personal, Pro | Your plan (disabled) | Choose a team |
  | Unpaid team, admin | Switch to Personal (opens "Your teams") | Upgrade to Team (checkout) |
  | Unpaid team, member | Switch to Personal | Ask a team admin (disabled) |
  | Paid team | Switch to Personal | Your team's plan (disabled) |

  Signed out, both go to sign up and come back to `/pricing`.
- **Cancel, cards and invoices** are in Clerk's own profile windows ("Manage account" and "Manage team"), which show a Billing tab by themselves.
- **A hidden chat** opened by its link shows the normal not found page. The chat list says why: "Older chats are hidden on Free. Upgrade to see them."

## Context

- Read: `docs/data-model.md`, the contract and both migrations, `lib/{plans,auth,workspace}.ts`, `lib/data/*`, `lib/jobs/*`, `lib/cloudinary/{ad-urls,urls}.ts`, `app/studio/*`, `app/pricing/page.tsx`, `components/{studio,pricing,account}/*`, `components/ui/{top-nav,credits-pill}.tsx`, `scripts/check-{auth,jobs}`, plans 04, 06, 07, 08 and 10.
- Skill: `clerk-billing`. Load `prisma-8` (raw SQL and migrations) and `clerk-testing` before building.
- Docs: clerk.com/docs/nextjs/guides/billing/for-b2c, /for-b2b, and /guides/development/webhooks/billing (a canceled plan keeps its features until the period ends).
- Clerk packages: `@clerk/nextjs` 7.15.0. Billing is beta, so the version stays pinned.
- Clerk dev instance, read only: billing is on for users and organizations. Only `free_user` and `free_org` exist. Teams hold at most 5 people (`max_allowed_memberships`), which also enforces "up to 5 people".
- **`has({ plan: "pro" })` without a scope looks at the person's and the team's plans together** (`@clerk/shared` `authorization.js`). With a team open, a member's own Pro could pass. Always ask for `user:pro` or `org:team`, and features the same way.
- `has()` reads Clerk's signed session token and makes no request. The token lives about 60 s, so a change can take that long unless the browser asks for a new token.
- `CheckoutButton` (from `@clerk/nextjs/experimental`) needs Clerk's plan id, and throws when signed out or when `for="organization"` has no open team.
- Database today: both migrations applied, 2 usage rows (13 and 0 used), 19 ledger entries, 20 jobs, all Personal. 4 failed jobs were never charged, because they came before billing. No jobs are live.

## Design

- **Principle:** reserve first, then work. One conditional SQL update takes the generations in the same transaction that queues the jobs, so the database, and not the app's timing, decides who gets the last one.
- **Data**, migration `bill_workspaces`:
  - `UsagePeriod.userId` is **renamed** to `workspaceId`, with key (`workspaceId`, `periodStart`). Its foreign key to User goes, because a payer can be a team. Check `usage_period_workspace`: the id starts with `user_` or `org_`.
  - `CreditEntry.userId` is **renamed** to `workspaceId`, with its foreign key and index.
  - `Generation`'s link to its month becomes (`workspaceId`, `periodStart`). `Generation.userId` stays as who asked.
  - Personal rows are already right, because a Personal workspace id is the user id. Before the new key is added, the migration inserts a `used` 0 row for any team month that jobs point at (none today).
  - The plan and its limit are never stored.
- **Clerk setup** (dev instance, previewed with `dry_run` first):
  - Features `four_variations`, `hd_download`, `full_history`.
  - Plan `pro`: user, $19.00 a month, USD, all three features.
  - Plan `team`: organization, $49.00 a month, USD, all three features.
  - The free plans and all other settings stay.
- **Entitlements:** `lib/entitlements.ts` is the only code that knows plan keys.
  - `entitlementsFrom(has, isTeam)` gives `{ plan: "free" | "pro" | "team" | "unpaid_team", generations, maxVariations, hdDownload, historyDays }`. Plan gives the number from `lib/plans.ts`, and features give the rest. Anything missing means Free, and an unpaid team gets 0 generations.
  - `requireMember()` in `lib/auth.ts` returns the caller with their entitlements from one `auth()` call, with `requireMemberOrNull()` for routes and public pages. `check:auth` accepts the new names.
- **Flow (paid action):** [session] read caller and entitlements, then zod, then the variation count against `maxVariations`. Then one [transaction]:
  1. Lock the chat, or for a new chat insert it and its photo.
  2. Look for a repeat (same key, existing retry, existing 16:9 image). Found: return it and charge nothing. This comes before the limit, because the first click may have spent the last one.
  3. Make sure the month's row exists, then run one statement: `UPDATE "UsagePeriod" SET "used" = "used" + cost WHERE … AND "used" + cost <= limit`. 0 rows: throw, so everything rolls back, and answer how many are left.
  4. Insert the messages, the jobs, and one `charge` entry per job.

  After it commits, `after()` runs the jobs [network calls].
- **Flow (failure):** `failJob` becomes one [transaction]: compare and set the status to failed, and only if that changed a row and the job has a `charge`, add the `refund` entry and lower `used`. It uses the job's own `workspaceId`, `cost` and `periodStart`, so a refund after midnight on the 1st, or after the plan ended, still goes to the right month and payer.
- **Flow (checkout):** the server finds the plan id in Clerk by its key [network call, 3 s timeout, cached for minutes], and the button opens Clerk's drawer. When it completes, the browser asks for a new token and refreshes the page. The browser never tells our server that someone paid.
- **Flow (read):** usage, the pill, chat history and image URLs all take the same entitlements. `getUsage(workspaceId, entitlements)`. History is a cutoff on `updatedAt` in `listChats` and `getChat`. Free URLs end with a limit of 800 × 800, after the headline, so text scales with the image.
- **Invariants:**
  - 1 changes its wording: usage and credits filter by `workspaceId`. Uploads and idempotency keys stay with the `userId`.
  - 2, 3 and 4 become real: the charge, the repeat check and the refund sit in the transactions described above. The unique (`generationId`, `reason`) also stops a second charge or refund in the database.
  - 5: Clerk and Cloudinary calls stay outside transactions. 7: one live 16:9 job per ad, so it is charged once. 9: Clerk's plan list goes through zod. 10: it has a timeout and is only a read.
  - 6 and 8 are untouched.
- **Failure modes:**
  - The server dies after the charge commits: the job is stuck, and the open chat ends it after 100 s, which refunds it.
  - Two workers fail the same job: one compare and set wins, so there is one refund.
  - A job finishes while recovery fails it: only one status change wins, so it is either kept and paid or failed and refunded.
  - Clerk can't give the plan id: the button says "Try again in a moment" and the prices still show. Generating doesn't need it.
  - The payment worked but the token is old: the next token, within a minute, has the plan. Until then the limit is the old one, never a higher one.
  - A plan ends: for up to about a minute the old token still allows it, at most up to the old limit.
  - Old Free URLs that were already signed at full size keep working, because signed URLs don't expire.
- **Trade-offs:**
  - `has()` from the session token, against storing the plan from webhooks. Webhooks can arrive late, twice or out of order, and would copy what Clerk owns. The price is up to a minute of delay.
  - One pool per workspace, against a `payerId` next to `userId`. With unpaid teams blocked, the payer is always the open workspace, so a second column could only ever disagree.
  - Our cards with Clerk's drawer, against `<PricingTable />`, which can't match the design.

### What the user sees

- **Header pill:** "Pro · 163 left", "Free · 4 left", "Team · 512 left", or "No plan" in an unpaid team. It links to `/pricing`. On phones only the number and "left" show. The pricing header shows the same.
- **Composer line**, where "No credits used yet" was: "Uses 2 of your 10 generations left." It follows the number of variations or the edit that is chosen.
- **Not enough left:** Generate is off, and the line says "You've used this month's 10 generations. They renew on 1 January." with an Upgrade link on Free. Pro and Team get no link.
- **Unpaid team:** the chats stay readable, and the composer's place says "Acme needs the Team plan to make ads." Admins get "Upgrade to Team", and members read "Ask a team admin to upgrade."
- **Locked options:** 3 and 4 variations stay visible but off on Free, with "Pro" beside them. Under Download on Free: "800 px. Full size on Pro."
- **Failed tile:** "Generation returned" when the ledger has its refund.
- The word is "generations" everywhere in the app, not "credits".

## Cost

- Users: as in AGENTS.md. 1 per image, 0 for headlines, crops and downloads.
- Tests: **0 Image Generation credits** (4 of 50 were left after plan 07, and one image costs 6). One real Background, about 0.23 account credits, proves a paid action end to end. Failures use requests Cloudinary refuses, which start nothing. Payments use Clerk's test card, so no real money moves.

## Steps

- [x] 1. Create the features and the two plans in Clerk's dev instance, `dry_run` first. Add `npm run check:plans`, which compares Clerk's keys, prices, payers and features with `lib/plans.ts`. (check: it passes, and fails when a price in `lib/plans.ts` is changed)
- [x] 2. Contract, migration `bill_workspaces`, seed and `docs/data-model.md`. (check: read the planned SQL, apply it, status is clean, 2 usage rows and 19 entries are unchanged)
- [x] 3. `lib/entitlements.ts` and `requireMember()`. (check: a small test with made up tokens, including a Pro member inside an unpaid team, who gets 0)
- [x] 4. Charge and refund in `lib/data/generations.ts`, the variation count, and `npm run check:credits`. Update `check:jobs` for the new payer. (check: both pass)
- [x] 5. Entitlements in the actions and reads: limits, history, 800 px. (check: a Free URL returns at most 800 px from Cloudinary, and a Pro one returns 1280)
- [x] 6. Studio: pill, composer line, variation choice, not enough left, unpaid team. (check: screenshots of Free, Pro, unpaid team and paid team)
- [x] 7. Pricing buttons and checkout. (check: buy Pro as a person and Team as an admin with the test card, and the pill changes without a reload)
- [x] 8. Verification below, then close out.

## Files

- Create: `lib/entitlements.ts`, `lib/data/credits.ts` (charge and refund), `lib/billing/plan-ids.ts`, `components/billing/checkout-button.tsx`, `components/pricing/plan-action.tsx`, `components/studio/generations-note.tsx`, `scripts/check-credits.ts`, `scripts/check-plans.ts`, `migrations/app/<time>_bill_workspaces/`
- Change: `prisma/contract.prisma` and its output, `prisma/seed.ts`, `lib/{auth,plans}.ts`, `lib/data/{generations,chats,studio,studio-types}.ts`, `lib/cloudinary/{ad-urls,urls}.ts`, `app/studio/{actions,layout,page}.tsx`, `app/studio/[chatId]/page.tsx`, the variations route, `app/pricing/page.tsx`, `components/pricing/pricing-header.tsx`, `components/studio/{chat-workspace,empty-studio,chat-toolbar,chat-list,preview-panel,variation-tile}.tsx`, `components/ui/{top-nav,credits-pill}.tsx`, `app/design-system/page.tsx`, `scripts/{check-auth.mjs,check-jobs.ts,check-formats.ts}`, `package.json`, `docs/data-model.md`, `prompts/README.md`
- At close-out, with the user's approval: `AGENTS.md`

## Acceptance criteria

- WHEN a person on Free finishes checkout for Pro THE APP SHALL show "Pro" and 200 minus what they used, without a manual reload.
- WHEN a team admin finishes checkout for Team THE APP SHALL let every member generate from the team's 600.
- WHEN a team has no plan THE APP SHALL let admins invite people, and SHALL refuse every paid action on the server, also for a member with their own Pro.
- WHEN five different paid requests arrive at once with 1 generation left THE APP SHALL start one job and refuse four, and `used` SHALL equal the limit.
- WHEN the same request arrives twice THE APP SHALL charge once and answer both with the same jobs, also when the first one spent the last generation.
- WHEN a job fails THE APP SHALL return its generation once, to the month and workspace that paid.
- WHEN a browser asks for 4 variations on Free THE SERVER SHALL refuse, whatever the page shows.
- WHEN a Free user previews or downloads an ad THE APP SHALL send at most 800 px on the long side.
- WHEN a chat is older than 30 days on Free THE APP SHALL hide it and delete nothing, and SHALL show it again on Pro.

## Verification

- `npm run lint`, `typecheck`, `build`, `check:auth`, `check:jobs`, `check:credits`, `check:plans`, `check:formats`, and `npx prisma migration status`.
- **The principle**, in `check:credits`, on the real database with made up workspaces that are removed afterwards:
  - five sends at once, in five chats, with room for one
  - the same send five times at once, and again when nothing is left
  - five clicks on Try again, two teammates asking for 16:9, and five failures of one job at once
  - a refund in an earlier month, and after the plan ended
  - two members spending one team's pool while their Personal months stay still
  - after every case, `used` equals the sum of the ledger and never passes the limit
- In the browser with Clerk test users: buy Pro, buy Team as an admin, see a member refused, invite from an unpaid team, run one real Background and watch the number drop by 1, then cancel and see the plan stay until its end date.
- Clerk: try the team checkout as a member, and confirm that Clerk refuses it too, because our disabled button is only a hint.
- Screenshots at 1440 and 390 px of the studio in all four states, and of `/pricing`.

## Risks and open questions

- Clerk Billing is beta, and `CheckoutButton` is marked experimental. An update to Clerk could change it, so the version stays pinned.
- Checkout may hit Clerk's bot check in an automated browser, as sign up did. Then the user does those two purchases by hand.
- The real plan end (a month away) can't be waited for. `check:credits` tests what our code does after it, and not Clerk's own timing.
- Free users with exactly 1 left can't Generate, because it makes at least 2. They can still edit, remove, change a background or extend.
- Production needs your own Stripe account and the same two plans, and `check:plans` should run against it before launch.

## Result

Shipped. People buy Pro and team admins buy Team in Clerk's checkout. The open workspace pays, and the header shows its plan and what is left.

Checked in a real browser with two Clerk test users and the test card:

- Pro: "Free · 10 left" became "Pro · 200 left" about 4 s after paying, without a reload. With 8 already used it became 192.
- Team: 0 became 600 for the admin, and for the member too. In the unpaid team both saw "No plan", also the admin who had their own Pro. The invitation still worked. Clerk refused the member's checkout itself (403 `missing_organization_permission`).
- One real Background, double clicked: 3 left became 2, once.
- Stuck jobs failed and the header went 0, 2, 3 by itself. Two jobs in a team whose plan had ended were refunded to the team.
- Cancelling Pro kept Pro, with Free marked as upcoming. Ending it hid a chat last used 40 days ago, and its file and rows stayed.
- The same ad came from Cloudinary at 640 × 800 on Free and 1122 × 1402 (its own full size) on Pro.

`check:credits` passes 39 checks and `check:jobs` 69. After everything, `used` equals the ledger for every workspace.

Different from the plan:

- The preview has no fixed 1280 px limit to test on Pro. An HD ad is shown at its own size.
- The composer and the unpaid team notice open checkout directly, not the pricing page.
- The Free card also lists its 800 px and 30 day limits, because a limit should be visible before someone hits it.
- Found while testing: the preview said "You can try again" in a team that can't. Fixed.

Not changed: the chat list has a sideways scrollbar on Windows (`-mx-2`, from plan 02).

One prompt that would have produced this in one pass: "Charge the open workspace with one conditional update in the transaction that queues the job, refund in the one that fails it, read the limit from Clerk's signed session with scoped has() checks, and open Clerk's CheckoutButton from our own pricing cards."

## What we learned

Let the database decide who gets the last one. Reading what is left and then subtracting lets five requests all see "1 left", while one conditional update lets exactly one through. The repeat check comes before the limit, or a double click on the last generation would look like running out.
