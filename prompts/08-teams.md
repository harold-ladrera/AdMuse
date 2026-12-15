# 08 · Teams

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Add teams with Clerk Organizations using the clerk skills. From the account menu a user can create a team, invite people, accept invitations and switch between Personal and their teams. Everything they make belongs to whichever one is open in their session, teammates see and continue the team's chats with each prompt showing who sent it, and chats from anywhere else are not found. Keep everyone's existing chats as their Personal ones."

## Goal

A signed in user opens the account menu, creates a team, invites people, accepts an invitation, and switches between Personal and their teams. The studio shows only the chats of the one that is open, and new chats are saved there. In a team, every member can open any of its chats, see who sent each prompt, and carry on. Existing chats are all still there, under Personal.

## Out of scope

- Charging and limits (billing plan), and team plans.
- Moving or copying a chat between Personal and a team, and private chats inside a team.
- Custom roles. Clerk's two stay: admins invite and remove people, members only use the studio. Both can do everything in a chat.
- Teammates' messages appearing live. They show after a send, a reload, or coming back to the tab.
- Deleting teams, erasing their rows and files, and Clerk webhooks (account deletion and cleanup plan).

## Decisions

Asked:

- Decision: generations made in a team count against **the sender's own** monthly allowance, so extra teams give no extra free generations. The header pill keeps showing the person's own number everywhere. Teammates can run out at different times, and a team can't buy Pro as a group.
- Decision: **team deletion is turned off** in Clerk (`organization_settings.admin_delete_enabled: false`, development instance) until a cleanup exists, because deleting a team would strand its chats and files.

Defaults picked:

- **Word:** the app says "team" and "Personal". The code says `workspaceId` for whichever is open: the Clerk organization id (`org_…`), or the user's own id (`user_…`) for Personal.
- **Account menu:** Clerk's `UserButton` stays, with our items added: "Switch or create a team", which opens a sheet with Clerk's `<OrganizationList />` (Personal, teams, invitations with Join, create), and "Manage team", only while a team is open, which opens Clerk's team profile (members, invite, leave). Clerk's components do the work, so we write no invitation code.
- **After a switch** the app opens `/studio`, because the chat on screen belongs to the other one.
- **Where am I:** the chat list shows the open team's name, or "Personal". In a team the new chat page adds "Everyone in Acme can see this chat."
- **Who sent it:** in a team, a line above each prompt shows the name, or "You", with their initial in the avatar. Names are read from Clerk and cached for minutes, never stored. No name set: the email, which members can already see in the team profile. Account gone: "Former member". Clerk unreachable: "Teammate", and the chat still opens. Personal looks as it does today.
- **The chosen ad** is shared by the team, like the chat.
- **Photos** keep uploading to `users/<userId>/uploads`, because a photo belongs to the person until a chat is saved. No file moves.
- **Team size** stays at 5 members, the instance's current setting.

## Context

- Read: the contract and its migration, `docs/data-model.md`, plan 07, `proxy.ts`, `lib/{auth,auth-routes,clerk-appearance}.ts`, `lib/data/*`, `lib/jobs/*`, `lib/cloudinary/uploads.ts`, `app/studio/*`, the variations route, `components/{account,studio,ui}/*`, `scripts/check-{auth,jobs,uploads}`.
- Skills: `clerk-orgs`, `clerk-nextjs-patterns`. Load `prisma-8`, `clerk-custom-ui` and `clerk-testing` before building.
- Docs: clerk.com/docs/guides/organizations/overview, clerk.com/docs/guides/force-organizations, clerk.com/docs/guides/development/custom-flows/organizations/accept-organization-invitations, the `prisma-8` skill's `references/migrations.md`.
- Clerk, read on the development instance: Organizations are on, personal accounts are kept (`force_organization_selection: false`), domains off, 5 members, deletion on. Only deletion changes.
- Clerk facts:
  - `auth()` gives `orgId`, empty in Personal. It comes from the signed session token, never from the browser's input.
  - Each tab has its own open team, but **the session cookie is shared and follows the focused tab**. So a request from a background tab can carry the other team.
  - The token lives about 60 s, so a removed member can keep access for about that long.
  - On a switch, `@clerk/nextjs` 7.15.0 clears the Next.js client cache and refreshes the router.
- Database: one applied migration, status clean. 2 users, 6 chats, 22 messages, 13 assets, 16 generations, 2 usage periods, 19 credit entries.

## Design

- **Principle:** tenancy is one column with one equality check. Every owned row names exactly one workspace, and every query asks for the one in the session.
- **Data**, migration `add_teams`:
  - `Chat.userId` and `Asset.userId` are **renamed** to `workspaceId`. A person's Personal workspace id is their user id, so today's values are already right, and existing chats become Personal without rewriting a row.
  - `Generation.workspaceId` is new, backfilled from its `userId`. `Generation.userId` stays and means who sent it and whose month pays.
  - `Message.senderId` is new (foreign key to User, NoAction), backfilled on user messages from the chat's owner. Check `message_sender`: filled exactly when `role` is `user`.
  - The foreign keys from Asset and Generation to Chat become (`chatId`, `workspaceId`), Chat's unique becomes (`id`, `workspaceId`), and `chat_list` is on (`workspaceId`, `updatedAt` DESC).
  - Chat's foreign key to User goes away, because a workspace can be a Clerk team. Check `chat_workspace`: the id starts with `user_` or `org_`.
  - `UsagePeriod`, `CreditEntry` and the unique (`userId`, `idempotencyKey`) don't change.
- **Types:** `WorkspaceId` is a branded string that only `lib/auth.ts` (and the checks) can make. Passing a user id where a workspace id belongs fails `typecheck`, so no call can be missed.
- **Session:** `requireCaller()` and `requireCallerOrNull()` return `{ userId, workspaceId }`, where `workspaceId = orgId ?? userId`. They replace `requireUserId()` wherever chats are touched. `check:auth` accepts both names.
- **Flow (read):** session, then `where workspaceId = …`. For a team, the senders' names are then read from Clerk in one request with a 3 s timeout. [network call, outside any transaction]
- **Flow (new chat):** the page passes the `workspaceId` it was rendered for. The server only compares it with the session, and refuses when they differ: "You switched teams. Check where you are and try again." Then it confirms the photo in the caller's own folder [network call], and saves the chat, messages with `senderId`, and jobs [transaction].
- **Flow (send, edit, retry):** lock the chat by `id` and `workspaceId`, so two teammates sending at once can't both start. The job gets the chat's `workspaceId` and the sender's `userId`. [transaction]
- **Flow (jobs):** claim, complete, fail and recover filter by `workspaceId`, captured when the job was queued, so switching teams while ads generate changes nothing. Any teammate's open tab can recover a stuck job. The future refund takes the payer from the job row.
- **Invariants:**
  - 1 changes its wording, which needs your approval: reads and writes of chats filter by the session's `workspaceId`, and credits by `userId`. Missing, deleted and another workspace's still look the same.
  - 2: no credits move. 3: keys stay unique per user, and `retryOfId` is unique, so two teammates retrying the same ad make one job.
  - 4: the same compare and set. 5: Clerk and Cloudinary calls stay outside transactions.
  - 6, 7, 8: unchanged. 9: the answer from Clerk is checked with zod. 10: the name lookup has a timeout and is only a read.
- **Failure modes:**
  - The migration fails halfway: Postgres runs it as one transaction, so nothing changes.
  - The old code runs against the new schema: it breaks, because columns are renamed. Stop `next dev` first. Nothing is deployed.
  - A background tab polls with the other team's cookie: it gets 404 and today would stop for good. It now asks again when the tab is focused.
  - A background tab submits a new chat for the wrong team: refused by the comparison above, and the form keeps its text and photo.
  - A photo already used in another workspace is sent again: answered as "We couldn't confirm that photo", where today's code would throw.
  - A member is removed while a chat is open: within about 60 s it is not found, and their prompts stay in the team.
- **Trade-offs:** one `workspaceId`, against the strongest rejected option, a nullable `teamId` next to `userId`. That needs no rename, but every Personal query must also remember `teamId IS NULL`, and forgetting it once shows team chats in Personal, even after leaving the team. A `Workspace` table was also rejected: Clerk owns teams, and the table would hold only an id.

### What the user sees

Existing components and tokens only. There is no design image for this.

- **Account menu** (header avatar and sidebar row): "Switch or create a team" (Users icon) and "Manage team" (Settings icon) above Manage account and Sign out.
- **Sheet "Your teams":** Clerk's list laid flat with our tokens, on phones and desktop. The open one is marked.
- **Chat list:** above "Recent", the team's name or "Personal" with an icon. An empty team says "No chats in Acme yet."
- **Message in a team:** the sender's name in `text-caption text-ink-muted` above the bubble, and their initial in the mint circle.

## Cost

0 real generations. The checks use made up images, and the browser test continues a chat with a send that is stopped before any image is made (the checks' refused source), or with rows the test adds. Ask before spending any.

## Steps

- [x] 1. Save every row to a JSON file in the scratchpad, change the contract, plan with `--rename Chat.userId:workspaceId --rename Asset.userId:workspaceId --backfill Generation.workspaceId`, fill the backfills, read the SQL, then apply. (check: the SQL has no DROP COLUMN, row counts are the same as above, every chat's `workspaceId` is its old `userId`, every user message has a sender and no reply does, and the status is clean. If the planner can't express a rename, stop and ask)
- [x] 2. `lib/auth.ts` and `check:auth`. (check: it passes, and fails on an action without a guard)
- [x] 3. `lib/data/*`, `lib/jobs/*`, the actions and the route. (check: `typecheck`, and the old `check:jobs` and `check:uploads` cases pass)
- [x] 4. New team cases in `check:jobs` and `check:uploads`. (check: all pass)
- [x] 5. Sender names: `lib/data/people.ts` with its cache, timeout and fallbacks. (check: a made up user id reads "Former member", and a wrong key reads "Teammate")
- [x] 6. Turn off team deletion, with a dry run first. (check: read the setting back)
- [x] 7. Account menu, sheet, chat list, new chat line, sender line, and asking again on focus. (check: screenshots at 1440 and 390 px)
- [x] 8. End to end with two test users and two tabs, then verification and close out.

## Files

- Create: `migrations/app/<time>_add_teams/`, `lib/data/people.ts`, `components/account/teams-sheet.tsx`, `components/account/workspace-name.tsx`
- Change: `prisma/contract.prisma` and its emitted files, `prisma/seed.ts`, `docs/data-model.md`, `lib/auth.ts`, `lib/clerk-appearance.ts`, `lib/data/{chats,generations,studio,studio-types}.ts`, `lib/jobs/{run,recover}.ts`, `app/studio/{actions,layout,page}.ts(x)`, `app/studio/[chatId]/page.tsx`, the variations route, `components/account/account-button.tsx`, `components/studio/{chat-list,chat-workspace,empty-studio,message}.tsx`, `components/studio/use-live-variations.ts`, `scripts/check-{auth.mjs,jobs.ts,uploads.ts}`, `prompts/README.md`, and `AGENTS.md` at close-out (asking first)

## Acceptance criteria

- WHEN a user opens the account menu THE APP SHALL let them create a team, invite people, join one they are invited to, and switch between Personal and their teams.
- WHEN a user makes a chat THE APP SHALL save it in the team open in their session, or in Personal.
- WHEN a teammate opens the team THE APP SHALL list its chats and let them send, edit, choose and retry.
- WHEN a prompt is shown in a team THE APP SHALL show who sent it.
- WHEN a chat belongs to anywhere but the open one THE APP SHALL answer exactly as if it didn't exist, even to the person who made it.
- WHEN a new chat is sent from a page rendered for another team THE APP SHALL refuse and save nothing.
- WHEN an ad is made in a team THE APP SHALL record the sender's month, not the team's or the chat creator's.
- WHEN a user who had chats before this opens Personal THE APP SHALL show all of them unchanged.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, `npm run check:uploads`, and `npx prisma migration status`.
- `npm run check:jobs`, 0 images, with new cases for users A and B in team T, and A's Personal:
  - A and B both list, read and continue T's chat, and each message has the right sender
  - **the principle:** A's own team chat is missing from A's Personal, and A's Personal chat is missing from T, for every read and write (list, read, poll, send, edit, choose, retry, claim), with the same answer as a made up id
  - A and B send at once: one wins. A and B retry the same failed ad at once: one job
  - B's send in A's chat records B's month and leaves A's alone
  - the database refuses an asset or job whose `workspaceId` isn't its chat's
- `npm run check:uploads`: B can't use A's photo even in the same team, and a photo used in Personal can't be used again in the team.
- Browser, two `+clerk_test` users: create, invite, join, switch, continue a chat, leave. The URL of a Personal chat while in the team shows "This chat doesn't exist", and so does going Back to it after a switch. Two tabs on different teams: a live tile in the background tab finishes after focusing it, and a new chat never lands in the wrong one.
- Screenshots at 1440 and 390 px: the menu, the sheet with an invitation, a team chat with two senders, an empty team.

## Risks and open questions

- **Invitation emails** link to Clerk's hosted sign in page, because Clerk's own invite form can't set another address. Joining from the account menu is the path this plan promises and tests. Test addresses get no email, so please try one real invitation.
- **Image links never expire** (an existing decision). A removed member who saved an image's link can still open that image.
- **Two tabs** depend on Clerk moving the cookie on focus. Step 8 tests it. The comparison on new chats holds even if it is slow.
- **Account deletion plan:** a person's prompts and jobs stay in their teams, so their `User` row (only an id) and the months those jobs point at must stay. `docs/data-model.md` says everything is removed, and this plan updates that line.
- **Billing plan:** `has()` looks at the open team's plan when a team is open, so `lib/entitlements.ts` must ask for the person's own plan.
- Rolling back after teammates have used teams would lose who owns what, so the migration only goes forward.

## Result

Shipped as planned: the account menu creates, joins, switches and manages teams, chats belong to the open workspace, teammates continue them with each sender named, and every older chat is its owner's Personal one.

How the build differed from the plan, and why:

- `components/account/workspace-sync.tsx` is new. After leaving a team, its chat titles stayed in the sidebar under "Personal" (still there after 15 s), because Clerk doesn't refresh the page then. It asks the server again when Clerk's open workspace isn't the one on screen, which took about 1 s.
- `components/account/use-hydrated.ts` is new. Clerk's menu and the team name caused hydration errors in 6 of 8 loads, so both now wait for hydration. After that, 0 of 8.
- The account menu uses Clerk's `UNSAFE_PortalProvider`. In the phone drawer, a modal `<dialog>`, Clerk's menu opened behind it. `Sheet` is also `overflow-visible`, so the menu isn't cut off.
- Every studio tab renews its token on focus, not only team tabs, so Generate works again after using another tab.
- Clerk's texts say "team" where we found "organization", and the sheet says which workspace is open.

Verified: `check:jobs` (51 checks), `check:uploads` (23 checks), `check:auth` (7 entry points), lint, typecheck, build and migration status. In the browser with two Clerk test users: create, invite, join, switch, continue a chat, leave, Back and direct URLs after a switch, and two tabs on different teams (3 runs). The row counts match the backup from before the migration. Test data was removed.

Spent: 0 generations.

Not verified: a real invitation email, being removed by an admin while the studio is open, and a real image made inside a team in the browser (the checks used stored pictures).

One prompt that would have produced this in one pass: "Build plan 08, render Clerk's parts only after hydration and inside the open dialog, and refresh when Clerk's open team isn't the one the server rendered."

## What we learned

Ownership and authorship are two facts, so store both: the workspace decides who can see a chat, and the person decides whose allowance it uses. And when another service holds "which team is open", the page is only a copy of that answer, so compare the two and ask again when they differ.
