<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


# AdMuse

AI product ad studio. A signed in user uploads a product photo, describes the ad, gets 2 to 4 variations from Cloudinary, refines one by chatting, adds a headline, resizes it to square, 4 by 5 or 16 by 9, and downloads it. Every chat is saved. Free, Pro and Team plans have monthly generation limits.

This file is the project's memory and holds every decision that is still true. Each lasting choice is one line here with its reason, and the full trade off stays in the plan that made it. Plans in `prompts/` are history, and `prompts/README.md` indexes them.

## Brand

- Look. Cream backgrounds, ink type, and yellow only for the main action. Once the design system exists, its tokens are the source of truth.
- Voice. Short, plain and confident. Never invent testimonials, logos or usage numbers.

## Commands

```bash
nvm use                                # Node 24 (.nvmrc), because Prisma 8 wants Node 22.18, 24.11 or 26
npm run dev                            # starts the app on localhost port 3000
npm run lint
npm run typecheck                      # tsc --noEmit (add the script if missing)
npm run build
npx prisma contract emit               # after any change to the contract
npx prisma migration plan --name <what>   # plan a migration from the contract, then commit it
npx prisma db migrate                  # apply the committed migrations
npx prisma migration status            # check what is applied
npx prisma studio                      # browse the data
npx tsx prisma/seed.ts                 # dev sample chats for SEED_USER_ID, only if that account is empty
npm run check:uploads                  # prove Cloudinary refuses unsigned access and access from another user (added with uploads)
npm run setup:cloudinary               # create or fix the results upload preset, once per Cloudinary account
npm run check:provider -- --yes        # one real image (6 Cloudinary credits). Without --yes it only says so
npm run check:effects                  # prove the user's words are cleaned, free. With -- --yes also 3 real effects (about 0.33 account credits)
npm run check:formats                  # prove headlines, crops and file names, free. With -- --yes it draws them, and --fill adds one real 16:9 fill (about 0.05 credits)
npm run check:jobs                     # prove sends, retries, races and recovery on the database, with no images
npm run check:credits                  # prove double clicks, retries and races never overcharge, on the database
npm run check:plans                    # prove Clerk sells the prices and features in lib/plans.ts, and that its own "Delete account" is off. Run it on production before launch
npm run check:deletes                  # prove a chat or account delete removes only what it should, and finishes after a failure at any step, with no images
npm run clean:chats                    # list chats deleted over 35 days ago. With -- --yes it erases them. Nothing schedules it yet
npm run sweep                          # resolve stuck jobs (added with failure handling)
npm run audit:credits                  # check the credit invariant (added with failure handling)
npm run check:auth                     # every server action and route handler checks the session first
```

## Docs first

Never assume a version. Read `package.json` and `npm ls`, then the docs for those versions.

- **Next.js.** Use the bundled docs in `node_modules/next/dist/docs/`. Next.js 16 uses `proxy.ts`, not `middleware.ts`.
- **Clerk.** Use the Clerk skills (`clerk`, `clerk-setup`, `clerk-nextjs-patterns`, `clerk-billing`) and the Clerk MCP.
- **Cloudinary.** Use the Cloudinary plugin's MCP servers and skills (`cloudinary-docs`, `cloudinary-transformations`, `cloudinary-upload`, `cloudinary-next`). For Image Generation read the API reference at https://cloudinary.com/documentation/image_generation_api_reference
- **Prisma and Postgres.** Prisma ORM 8, which is a release candidate. Pin one exact version, because Prisma promises no compatibility between release candidates. Never write version 7 code from memory (`PrismaClient`, `schema.prisma`, `prisma migrate`). Use the Prisma 8 docs, the `prisma-orm-setup` skill, the Prisma MCP, and the PostgreSQL docs for constraints, transactions and locking.
- **Browser.** Use the Playwright MCP for screenshots.
- When a skill and the installed package disagree, trust the package source.

## Who owns what

Each kind of data has one source of truth. Ask before moving a responsibility.

- **Identity.** Clerk owns it, with the themed `<SignIn />` and `<SignUp />`. `proxy.ts` is the optimistic gate with an allow list (`/sign-in`, `/sign-up`, `/pricing`). `requireCaller()` in `lib/auth.ts` is the real check (`requireUserId()` when only the person matters, `requireMember()` when the plan does, which adds the entitlements), and one of them goes on the first line of every page, layout, route handler and server action. A thin `User` row (its id is the Clerk user id) is inserted with the first write, for foreign keys. Never copy email, name or plan. Both call Clerk's `auth()` and redirect to sign in, and route handlers use `requireCallerOrNull()` or `requireMemberOrNull()` and answer 401. Signed out, `proxy.ts` redirects API calls first, so a client must treat a redirect as signed out. The sign-in URL and public paths live in `lib/auth-routes.ts`, which both `proxy.ts` and `ClerkProvider` import, because the proxy's `auth.protect()` can't see provider props. The account menu is Clerk's `UserButton`.
- **Teams.** Clerk Organizations own teams, names, members and invitations, and the app says "team" and "Personal". The open workspace is `orgId ?? userId` from the session (`lib/workspace.ts`), never from the browser, and it owns chats, assets and jobs. The open workspace always pays, so a team shares one allowance. A team without a plan can invite people and read its chats but can't generate, even for a member with their own Pro, so there is never a second payer to pick. Team deletion is off in Clerk, because it would orphan the team's chats.
- **Plans.** Clerk Billing owns them. The plans are `free`, `pro` and `team` (everything in Pro), and the Pro features are `four_variations`, `hd_download` and `full_history`. `lib/plans.ts` holds every price, limit and feature, and the public `/pricing` page builds its text from it, so what we advertise is what billing enforces. `lib/entitlements.ts` is the only code that knows plan keys, and it turns `has()` into numbers from `lib/plans.ts`. Everything else asks for entitlements. Always name the scope in `has()` (`user:pro`, `org:team`), because without it a member's own Pro passes in a team. It reads the signed session token, up to a minute old, so no plan is stored and no webhook is needed. Anything missing means Free. The buttons open Clerk's checkout, and hiding one from members is only a hint, because Clerk refuses them itself.
- **Data.** Postgres through Prisma 8, and not MongoDB, because the data is relational and credits need transactions, foreign keys and check constraints. The contract is `prisma/contract.prisma` and migrations are in `migrations/` (committed, and never edited once applied). There is one client, in `prisma/db.ts`. Queries live in `lib/data/`, and every function takes the caller, its `workspaceId` or its `userId`. The agreed model is `docs/data-model.md`. Change it only with the user, and with a migration. The studio reads `lib/data/studio.ts`, and components import only `lib/data/studio-types.ts`. Deleting a `Chat` row cascades to its messages, assets and jobs, because they link in a loop, and loses the list of their files, so only `clean:chats` and account deletion may do it, after the files are gone. Nothing else cascades.
- **Images.** Cloudinary makes and stores every pixel. All calls are in `lib/cloudinary/`, and jobs only call its start, check and find. There is no fake image provider. Photos upload when picked, to `users/<userId>/uploads/<uploadId>`. The browser sends back only the upload id, so it can't name another user's file, even a teammate's, and the unique public id stops duplicate chats. The data layer signs every URL (320 and 1280 px, and the download), and signed URLs don't expire.
- **Jobs.** `lib/jobs/` claims, starts, completes, fails and recovers, with the queue's rows in `lib/data/generations.ts`. `lib/data/credits.ts` charges in the transaction that queues a job and refunds in the one that fails it, to the workspace and month that paid. Look for a repeat before checking the limit, because the first click may have spent the last one. The `Generation` table is the queue, and `CreditEntry` is the ledger, separate so the record of charges outlives an erased chat. Every change to `used` adds its entry in the same transaction. Jobs run in `after()` once the transaction commits and check Cloudinary every 2 s, and the studio polls a narrow route per message every 2 s. That route also ends jobs older than 100 s, whose worker is gone, by looking for their image and never starting again. A job in a chat nobody opens waits for the sweeper.
- **Deleting.** A chat is hidden with `deletedAt`, and `clean:chats` erases it after 35 days, so support can undo a mistake. An account is deleted in the request by `lib/account/delete.ts`: refuse a team's only admin, set `User.deletedAt`, end jobs, end the Personal plan, delete files, then rows, then the Clerk user. Clerk is last so the person can sign in and try again, and every step is safe to repeat. The `User` row stays, because team messages point at it and it blocks new work. Never delete a user's upload folder by its name, because photos in team chats are in it too.
- **Actions.** `lib/actions/` maps each pill to its provider call and credit cost. Edit uses the image model. Background, Remove and the 16 by 9 fill use Cloudinary's generative effects, because they aim to leave the product alone and use the account quota. The effect runs once, while the source ad is uploaded again as a new private image.
- **Versions.** A changed ad is a new `Asset` whose `parentId` is its source. It takes over `Chat.selectedAssetId` only if its source is still the chosen ad, so it never overrides a pick. Version numbers are counted when reading, never stored. A 16 by 9 image is a size of its ad and not a version, so it has no number or headline of its own and can't be chosen, edited or extended.
- **Headline and sizes.** `lib/cloudinary/ad-urls.ts` signs every view of an ad. It crops first and then draws the headline, so no size cuts the text, and the preview and the download share the same steps, so they can't differ. Choosing 16:9 spends nothing, only its button does.
- **UI.** Primitives are in `components/ui/` and tokens are in `app/globals.css` (`@theme`). No raw colors, fonts or radii anywhere else.

## Design invariants

Correctness rests on these. Never break one without asking. Every plan says which ones it touches.

1. **Ownership.** Every read and write of chats, assets and jobs filters by the open `workspaceId`. So do usage and credits, because the workspace pays. Idempotency keys and uploads filter by the caller's `userId`. Not yours, deleted and not found look the same, a 404. With Cache Components a not-found inside Suspense streams as 200 with `noindex`, so both must render identically, and a real 404 needs a check in `proxy.ts`.
2. **Credits move only in a transaction**, together with the job rows they pay for. Use a conditional increment (`used + cost <= limit`), never read first and write later.
3. **Idempotency.** Every paid job has an `idempotencyKey`, unique per user so one user's key never collides with another's. A repeat returns the existing job (catch the unique violation, SQL state 23505) and charges nothing.
4. **Status moves forward only.** The order is queued, then running, then succeeded or failed. Each transition is a compare and set (`updateMany` with the expected status), and 0 rows means someone else did it. Failing refunds in the same transaction.
5. **No transaction across a network call.** Run a transaction, then the external call, then another transaction.
6. **Asset pixels are immutable.** Edits create a new `Asset` with `parentId`. Only cheap presentation data changes in place, which means `Chat.selectedAssetId` and an asset's headline.
7. **Derive cheap, store expensive.** Crops, headlines and formats are signed URLs. Generative fill and upscale run once as jobs and are stored, with at most one live job per source image and action.
8. **Deterministic public IDs.** Results live at `generations/<generationId>`, so a retry or the sweeper finds what already exists.
9. **Validate at every boundary** with zod. That covers actions, route handlers, provider responses and model output.
10. **Every external call has a timeout.** Retry only idempotent calls, and never send the start of a paid task again. An unknown start looks for its result until the deadline, then completes or refunds.

## Cost safety

- A **generation** is one image made by AI. Generate costs 1 per variation. Edit, Background and Remove cost 1 each. The 16 by 9 fill costs 1, once per asset. Headline, crop and download cost 0. The limits are counted per UTC calendar month, and they are 10 generations and 2 variations on Free, 200 and 4 on Pro, and 600 shared by up to 5 people and 4 on Team. Free and unpaid teams get previews and downloads up to 800 px, and chats active in the last 30 days (older ones are hidden, never deleted).
- Save every AI result as its own Cloudinary asset before doing anything else to it. Chained AI effects in one URL run again and bill again for every step.
- Strict transformations and restricted fetched URLs are on, and every image is `authenticated`, so the browser only gets URLs the server signed. A setting is only a claim until `npm run check:uploads` proves it.
- There is no fake image provider. Test credits, ownership and status changes straight against the database, and test failures with requests Cloudinary refuses, because those start nothing. Each plan states a small real budget, usually 2 to 4 generations, for one end to end check, and the agent asks before going over.

## Rules

- Secrets live in `.env` (ignored by git) and are named in `.env.example`. Only `NEXT_PUBLIC_` values reach the browser.
- Every server action and route handler starts with `requireCaller()`, `requireMember()` or `requireUserId()`, then validates input, then scopes as invariant 1 says. Server actions are public endpoints.
- Prompts can be up to 500 characters. Uploads can be JPG, PNG or WebP up to 10 MB.
- Raw SQL goes only through the `db.raw.sql` builder, and never from strings you join yourself.
- Ask before adding a dependency or service, changing a schema that holds data, deleting data, resetting the database or deploying.
- Whenever you need input, use the question panel with two to four options, the recommended one first, and batch the questions.
- Keep code plain and readable.

## Building from designs

Designs arrive as images attached to the prompt. Pages match them in layout, spacing, colors, type, radii, icons and copy.

- A UI plan describes the design well enough to build without the image. Map every value to a token and list the missing ones as proposed tokens.
- Icons come from the chosen library.
- For photos the design shows but the repo lacks (product shots, ad examples, avatars), ask in the question panel before building whether the user will provide them or you should use free stock images (Unsplash, Picsum) for now. Mark stock images as placeholders, list them in the plan, and allow their host in `next.config.ts`.
- Anything without a data source yet is a decision in the plan, and is never faked. Designs are desktop, so derive the phone layouts and list the choices.
- After building, screenshot at 1440 px and 390 px, compare, list the differences, fix them, and repeat.

## Known gotchas

- **Prisma 8.** The contract file must start with `// use prisma-8`, or `contract emit` skips it silently. Run `npx prisma contract emit` after every change. There is no `PrismaClient` and no driver adapter, and queries go through `db.orm`. The config file is `prisma.config.ts`, and it starts with `import "dotenv/config"`.
- **Prisma in dev.** Keep one client on `globalThis`, or hot reload opens new connections.
- **Migrations.** `migrate dev`, `migrate deploy`, `migrate reset` and `db push` do not exist in Prisma 8. Plan with `migration plan`, apply with `db migrate`, and trust `npx prisma migration status` for what is applied. `db update` changes the database straight from the contract without a migration file, so never use it.
- **Check constraints and partial indexes.** Write them in the contract (`@@check`, and `where` on `@@index`), then read the planned migration SQL to confirm they are there. Put `index: false` on every relation, or Prisma adds an index per foreign key. Index fields have no sort option, so a descending index is an `expression`.
- **No increment.** Prisma 8 has no `{ increment: n }`, so the conditional charge (`used + cost <= limit`) is one raw SQL statement through `db.raw.sql`, inside the transaction.
- **Prisma errors.** There are no P2002 style codes. Read `error.sqlState`, which is 23505 for unique, 23503 for foreign key and 23514 for check.
- **Prisma Postgres URLs.** Use `postgres://…`. The `prisma+postgres://accelerate…` URLs are retired on 1 Dec 2026. A database from `npx create-db` is deleted after 24 hours unless you claim it.
- **Postgres version.** The database runs Postgres 17, so `prisma.config.ts` requires `postgres17`, not the scaffold's 18.
- **Prisma reads while rendering.** Start every function in `lib/data/` that reads with `await io()` (from `next/cache`), because Prisma makes a random id per query and Next.js refuses that while prerendering. Only `next dev` reports it, and the build passes.
- **Cache Components and the clock.** Call `connection()` (from `next/server`) before `new Date()` or `randomUUID()` in a server render, inside a Suspense boundary.
- **Image Generation.** The model is pinned by id to `gpt-image-2.5-flare-edit`, because the `gpt-image` family moves to newer models. One 1024 × 1280 image costs 6 of the account's 50 free monthly credits. It uses `image_to_image`, `"async": true`, one image per request, takes 20 to 40 s, and refers to the photo by its `asset_id`. It ignores the preset's `type` and folder, so results land as public `upload` in the root, and the job renames them to `authenticated` and sets `asset_folder`. A 422 can mean a refused prompt or an unreadable photo, so read the code. A repeat start to the same public id bills again. A key without upload permission returns a temporary image, which counts as a failure. A 403 "no active subscription" means the add on was never activated.
- **User text in a transformation.** Pass it through `cleanEffectText()`, because raw text could add a layer with another user's image.
- **Text layers.** Encode the text twice, and percent encode `@` (in `Space Grotesk@google`) and `~` yourself, or the signature fails with a 401. A word wider than its box is cut, so the size follows the longest word. One emoji fails the whole image, so `canDrawHeadline()` refuses it before saving.
- **Remove that finds nothing.** `e_gen_remove` returns the same picture and no error, so the job compares pixels and fails as `not_found`. It needs `multiple_true`, or "the flowers" loses only one.
- **Double billing.** An eager AI edit must match the delivered URL exactly, and saving results as new assets avoids this. `f_auto` and widths run the AI again on AI URLs.
- **Silent failures.** A failed AI transformation that runs on request only shows in `X-Cld-Error`. Give up after 90 s and refund.
- **Hidden radios.** `sr-only` inputs are absolute, so a scrolling list that holds them must be `relative`, or they stretch the page.
- **Folders.** The account uses dynamic folders, so a public id's path doesn't place the file. Send `asset_folder` too, or it lands in the root.
- **Private photos and `next/image`.** Remote images are `unoptimized`, because Next.js would keep copies of private photos on our server.
- **Hidden pages stay mounted.** Cache Components keeps `/studio` alive after you leave it, and only effect cleanups run. A form must reset itself after saving, and must not free its photo's local URL in an effect.
- **Uploads.** Server Actions reject bodies over 1 MB. The browser posts to Cloudinary with params the server chose and signed (never sign params the browser chose), and the server confirms the file with the Admin API before any row is saved. Strict transformations block the unsigned URLs that `CldImage` makes.
- **Cloudinary SDK timeout.** Its `timeout` option never aborts, so wrap calls in our own timeout.
- **Clerk Billing.** Dev uses Clerk's test gateway (card 4242 4242 4242 4242). Production needs your own Stripe, and only USD works. `CheckoutButton` is experimental, so keep Clerk pinned. After paying, ask for a new token (`getToken({ skipCache: true })`) and refresh, or the old plan shows for up to a minute.
- **Clerk theming.** Variables on `ClerkProvider` point at tokens (`var(--color-ink)`). Put `elements` classes on each component, because on the provider they leak into the profile modal. Clerk caps inputs at 36 px, so add `max-h-none`. Clerk's styles sit in the CSS layer `clerk`, below utilities (`cssLayerName`, plus the `@layer` order in `globals.css`), so plain Tailwind classes win. `formButtonPrimary` copy is app wide. An empty label row still takes a flex gap. The Clerk CLI writes keys to `.env.local`, so move them to `.env`.
- **Clerk teams in the browser.** Render Clerk's parts after hydration (`useHydrated`), or they mismatch. Inside a modal `<dialog>` they need `UNSAFE_PortalProvider`, or they open behind it. Tabs have their own open team but share one session cookie, so renew the token on focus (`useTabReturn`), and test with one focused tab, because headless Chrome focuses them all. Leaving a team doesn't refresh the page, so `WorkspaceSync` does.
- **Clerk sign out and self delete.** Don't await `signOut()` inside a React transition, because it waits for a navigation that waits for the transition. Clerk's own "Delete account" must stay off, or it skips our order. Trust the instance setting that `check:plans` reads, not `deleteSelfEnabled` on a backend user.
- **Clerk test users.** Use `…+clerk_test@example.com` with code 424242. Each new device also asks for a code. Automated sign up hits Cloudflare's `/sign-up/protect-check`, so test sign up by hand.
- **Layout data after an action.** Call `refresh()` (from `next/cache`) before `redirect()`, or the header's usage pill keeps its old number.
- **Fixed redirects.** Put them in `next.config.ts` `redirects()`. A page that only calls `redirect()` logs an `instant` validation error in dev.
- **Dev env and processes.** `next dev` keeps a variable after you delete it from `.env`, so restart it. Stopping `npm run dev` on Windows can leave the `next` process holding port 3000.
- **One `next dev` per folder.** For a second server, `next build`, then `next start -p <port>`.
- **Stale caches.** After deleting a route, `tsc` fails until the next `next build`. For an old `globals.css`, delete `.next/dev` and restart.

## How we build features

**Design session** ("plan with me", "walk me through", "interview me"). No code. Start from zero and go step by step, first what the app remembers, then the tables, then one at a time. Ask one or two simple questions per turn, each with a recommended answer and its trade off. Save the hard questions for last, and push back when an answer breaks an invariant. Finish with a summary to approve, then write the document and add a line here pointing at it.

**Small change** (a one sentence diff), or "just do it". Do it, run the checks and report.

**Anything bigger.**

1. **Understand.** Load every skill the request names and any that fits. Study attached designs, the code involved and the docs for every API.
2. **Ask.** If scope, behavior, data shape or cost is unclear, ask in the question panel. Pick sensible defaults for the rest and list them.
3. **Plan.** Copy `prompts/TEMPLATE.md` to `prompts/NN-feature-name.md` and fill it in, including the Design section. Set its status to `review` and index it. The plan must be self contained, so a fresh session can build from this file plus the plan.
4. **Stop for approval.** Write no app code until the user approves. Summarize in five lines and ask with three options, "Approve and build now", "Approve, I'll build in a fresh session" and "Change something".
5. **Build** step by step ("build plan NN" starts here). Tick and commit each step as its check passes. If a step needs something the plan didn't approve, stop and ask.
6. **Verify** with evidence. Run every check in the plan's Verification section and show the output.
7. **Close out.** Write `## Result` and `## What we learned`, set the status to `done`, and update the index. Propose edits to this file, with one line and its reason for each lasting choice the plan made. Rewrite or delete stale lines, and keep it under 170 lines. Ask before saving.

## Reporting

End every code change with these headings, and leave out the empty ones.

- **Done.** The outcome, then each file changed and how.
- **Verified.** Each check with ✅ or ❌ and its evidence. Never ✅ without running it.
- **Design.** The principle applied and the invariants touched.
- **Spent.** Real generations and Cloudinary credits used.
- **You need to.** Actions only the user can take.
- **Test it yourself.** Numbered steps, ending with a line that starts with `Expected`.
- **Notes.** Defaults, trade offs and follow ups.

## Checks

- `npm run lint`, `npm run typecheck` and `npm run build` pass.
- Schema changes come with a committed migration, and `npx prisma migration status` is clean.
- Data pages handle loading, empty and error states, and the UI matches its design at 1440 px and 390 px.
- Every new entry point checks session, input and ownership, and every paid path refunds on failure.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
