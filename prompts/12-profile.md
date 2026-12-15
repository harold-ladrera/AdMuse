# 12 · Profile, delete chat and delete account

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the profile page from the attached design with the user's details from Clerk, their plan, this month's usage and when it resets, plus links to Clerk's account and subscription screens. Add delete chat and delete account. Deleting an account removes the user's Personal images, data and Clerk account in an order where a failed step can simply be tried again, with Clerk last. Chats they wrote in a team stay with the team, and a team's only admin can't delete their account."

Design: `prompt-assets/admuse-profile.png`.

## Goal

A signed in user opens `/profile` and sees who they are, the plan of what is open, what is used this month and when it resets, with buttons to Clerk's own account and subscription screens. They can delete a chat from the chat list, and delete their account from the profile. If deleting an account stops halfway, pressing the button again finishes it.

## Out of scope

- Renaming chats, undoing a delete in the app, and deleting teams.
- A scheduler for the cleanup command, `npm run sweep` and the Clerk `user.deleted` webhook.
- Our own forms for name, photo, email or password. Clerk's screens do that.
- Refunds for the unused part of a paid month.

## Decisions

Answered by the user:

- Decision: **a deleted chat hides at once and is erased 35 days later** by a new command, `npm run clean:chats`. It keeps the agreed model, and support can undo a mistake. Nothing runs the command by itself yet.
- Decision: **a team's only admin is blocked, also when they are its only member.** They must make someone else an admin first. Known dead end: a person alone in a team has to invite someone.
- Decision: **the page shows the plan and usage of what is open**, labelled "Personal" or the team's name, so it matches the header.
- Decision: **the large portrait is the user's own Clerk photo.** Without one, a mint card with their initial. Small photos may look soft.

Defaults picked:

- **Account deletion runs in the request, not from a webhook.** This replaces the webhook in `docs/data-model.md`, which deletes the sign in first. With Clerk last, the person can still sign in and try again.
- **Clerk's own "Delete account" must be off**, because it would skip our order and strand the files. It is on now for all 4 users. The setting isn't in the Clerk API we can reach, so the user switches it off in the dashboard, and `check:plans` fails while any user still has it.
- **A paid Personal plan is ended before anything is erased.** Clerk's docs don't say that deleting a user stops the charges, so we don't rely on it.
- **The `User` row stays forever**, with only an id and `deletedAt`. Team messages point at it, and it stops a session that lives up to a minute longer from starting new work.
- **Anyone in a team can delete its chats**, as plan 08 lets both roles do everything in a chat. The dialog says it goes for everyone.
- **Running ads block deleting the account** ("Your last ads are still being made. Try again in a minute."), because an image that lands after the erase would be left behind. Running ads don't block deleting a chat. They finish or refund as normal.
- **Confirming:** a chat needs one click in a dialog. An account needs the word DELETE typed, because there is no undo.
- **Not in the design:** the ⋯ menu's "Delete chat", both dialogs and the "Delete account" card. They use existing tokens.

## Context

- Read: all of `lib/`, `app/studio/`, `app/pricing/`, `components/{account,billing,studio,ui}/`, the contract, `docs/data-model.md`, plans 08 and 11, `scripts/check-{auth,credits,uploads}`.
- Skills: `clerk-webhooks`. Load `prisma-8`, `clerk-custom-ui`, `clerk-billing` and `cloudinary-upload` before building.
- Next.js: `node_modules/next/dist/docs/app/api-reference/functions/refresh.md`. Read `app/guides/server-actions.md` before building.
- Clerk 7.15.0, from the installed types: `openUserProfile({ __experimental_startPath })`, `SubscriptionDetailsButton` in `@clerk/nextjs/experimental`, and on the server `users.deleteUser`, `users.getOrganizationMembershipList`, `organizations.getOrganizationMembershipList`, `billing.getUserBillingSubscription` (has `nextPayment.date`) and `billing.cancelSubscriptionItem(id, { endNow })`.
- Clerk development instance: 4 users, sign in by email code or Google, passwords on, team deletion off, 5 members at most. Two users have no password, so the Password row needs that state.
- Cloudinary: signed image URLs don't expire and stay in the CDN cache, and bulk `delete_resources` doesn't clear that cache by default. `uploader.destroy` with `invalidate: true` does, one file at a time.
- Database: 3 migrations applied, status clean. `User.deletedAt` and `Chat.deletedAt` exist, so **no migration is needed**.

## Design

- **Principle:** a delete across three systems can't be one transaction, so make every step safe to repeat and remove last what you need to try again: files before the rows that list them, rows before the sign in that lets the person come back.
- **Data:** no schema change. `docs/data-model.md` gets a new "Account" paragraph.
- **Flow, page:** `requireMember()`, then side by side: Clerk's user [network call, 3 s], usage [read], and for a paid plan the next payment date [network call, 3 s]. Each part has its own fallback, so one failing never hides the rest.
- **Flow, delete chat:** `requireCaller()`, zod, then one update that sets `deletedAt` where `id`, `workspaceId` and `deletedAt IS NULL` match. Already deleted, missing and another workspace's give the same answer. The list refreshes, and an open chat moves to `/studio`.
- **Flow, `clean:chats`:** for each chat with `deletedAt` over 35 days ago: end stuck jobs (which refunds them), destroy its files [network calls], then delete the Chat row, which cascades [transaction]. Without `--yes` it only lists what it would erase.
- **Flow, delete account:** one action that runs these in order. Every try starts from 1.
  1. `requireUserId()`, and the typed word.
  2. Refuse if they are the only admin of any team, and name the teams. [network call]
  3. Set `User.deletedAt`, adding the row if missing. Sends lock this row in `ensureUser()`, so a send either committed before this and step 4 sees its jobs, or it is refused. [transaction]
  4. Personal jobs: fail queued ones, recover those older than 100 s, and stop with "still being made" if any is left. [transactions and network calls]
  5. End the paid Personal plan, if there is one that isn't ended. [network call]
  6. Destroy the files: every Personal Asset, also in deleted chats, `generations/<id>` for every Personal job as both `authenticated` and `upload`, and photos in `users/<id>/uploads` that were never sent. **Photos used in a team's chat are in that same folder and must stay**, so the list is the folder minus every `publicId` that a team Asset uses. Never delete by prefix. [network calls, 10 at a time]
  7. Delete Personal chats, credit entries and usage months. [transaction]
  8. Check step 2 again, then delete the Clerk user. A 404 counts as done. [network call]
  9. The browser signs out and lands on `/sign-in`.
- **Invariants:**
  - 1: chats filter by the open `workspaceId`. Account deletion uses the person's own id as the workspace, through `toCaller(userId, null)`, also while a team is open.
  - 2 and 4: stuck jobs end through `failJob`, so the refund and status rules hold. Step 7 removes usage and ledger together, the one case `docs/data-model.md` allows.
  - 5: no transaction is open across a network call. 8: `generations/<id>` finds images no row lists.
  - 10: every call has a timeout. `destroy`, ending a plan and deleting a user are safe to repeat, because "already gone" counts as done.
- **Failure modes:**
  | Stops at | What is left | Trying again |
  |---|---|---|
  | 2 | Everything, untouched | Starts over |
  | 3 to 5 | All files and rows, and no new ads can start | Continues, and an ended plan is skipped |
  | 6 | Some files gone, all rows there | Missing files count as done |
  | 7 | No files, all rows (it is one transaction) | Files are "not found", rows go |
  | 8 | Only the Clerk account and the `User` row | Earlier steps find nothing, Clerk goes |
  | Clerk deleted, answer lost | Nothing | Signed out at the next request |
  Once step 3 is done, `/profile` shows "Your account is being deleted" with "Finish deleting", and the studio refuses new ads and photos with a link there. Starting again after step 3 can't be cancelled, and the dialog says so.
- **Trade-offs:** in the request, against a webhook and a background worker. The strongest rejected option answers faster and survives a closed tab, but needs a public webhook and a scheduler, and deletes the sign in before the data is gone. Here the person sees each failure and can act on it. The cost is a wait, about 1 s per 10 to 20 files (a guess, measured in step 5), within a 120 s limit. An account too big for that continues on the next try.

### What the user sees

Page at 1440 px: `max-w-362` and the existing `TopNav` with no active tab. Below it two columns, about 420 and 880 px, 40 px apart.

**Left column**
- `CornerFrame` around the portrait: 376 × 446 px, `rounded-xl`, `object-cover`, "ADMUSE / CREATIVE / PROFILE" bottom left in `font-mono text-label` cream, and a cream logo mark bottom right. On the photo, a gradient from `ink/40` at the bottom keeps the text readable.
- Below, a second `CornerFrame` (bottom corners only) with `NavMenu`, its items 48 px high with `rounded-lg`: **Profile** (User, yellow, current), **Plan & Billing** (CreditCard, opens the subscription screen), **Account Settings** (SlidersHorizontal, opens Clerk's profile), a gap, **Sign Out** (LogOut). A horizontal `Barcode` at the bottom.

**Right column**
- "My Profile" in `text-h1`, "Manage your account and subscription" in `text-body`. `GlowStreak`, a thin arc and a vertical `Barcode` decorate the top right, hidden on phones.
- Person: photo 124 px `rounded-xl` with a round pencil button, name in `text-sample`, email, Calendar icon and "Member since Dec 2026". "Edit Profile" (secondary, Pencil). Both open Clerk's profile.
- Plan card (`Card` outline): mint `Tag` with Zap and the plan, "Your current plan" and the workspace's name. Divider. Calendar with "Next billing date" and "Jan 15, 2027". Yellow "Manage Plan" with ArrowRight.
- Usage card: "Usage", "Your monthly generation usage". Divider. Layers icon, "8", "Generations used". Divider. "192", "Remaining generations", "Resets January 1".
- "Account" and a card with rows Email, Password (dots and "Change") and Connected accounts (a chip per provider, with Google's logo).
- "Delete account" card: one line on what goes and what stays, and a secondary button in `text-danger`.

**Where the data differs from the design**
| Design | Page |
|---|---|
| ∞ remaining | The real number, because no plan is unlimited |
| "240 credits" in the header | The existing usage pill |
| Next billing date, always | Free: "Free plan", "No payments". Cancelled: "Ends on". Clerk silent: "Open Manage Plan to see it" |
| Manage Plan, always | Free or an unpaid team's admin: the existing Upgrade button. Team member: "Ask a team admin", disabled |
| Password dots, always | Without a password: "Not set" and "Set" |
| Google chip, always | Without one: "None connected" |

**Dialogs** (new `components/ui/dialog.tsx`, a centered native `<dialog>` like `Sheet`)
- Chat: "Delete this chat?" "It disappears now, with all its ads. Its files are kept for about a month, then erased. Generations you spent don't come back." In a team also "It goes for everyone in the team." Cancel and "Delete chat".
- Account: "Delete your account?" What goes (Personal chats, photos, ads and usage, the Pro plan with no refund, the sign in), what stays (what you made in teams), "This can't be undone", the DELETE field, Cancel and "Delete account".
- Only admin: "You're the only admin of Acme. Make someone else an admin first, then delete your account." with "Manage team".

**Phones (390 px):** one column in this order: person, plan, usage, account, menu, delete account. The large portrait, arc and vertical barcode are hidden, because the small photo already shows it. Plan and usage cards stack with horizontal dividers, and buttons are full width.

**Tokens:** all values map to existing ones. Proposed new: `--shadow-dialog`, only if `shadow-card` looks flat over the dimmed page. The button colour for deleting is `bg-danger text-cream`, a new `danger` variant of `Button`.

**Getting there:** a "Profile" item in the account menu.

## Cost

0 generations. Checks upload a few small pictures and delete them, which costs no credits worth counting.

## Steps

- [x] 1. `lib/data/profile.ts` and `lib/clerk-api.ts`: the Clerk user, the next payment and the teams where someone is the only admin, all checked with zod. (check: printed for the 4 development users, they match Clerk)
- [x] 2. `/profile`, with loading and fallback states. (check: screenshots at 1440 and 390 px against the design, as Free, Pro, team admin and team member)
- [x] 3. Links to Clerk's account, security and subscription screens, and "Profile" in the account menu. (check: each opens the right screen. If `__experimental_startPath` doesn't work, open the profile's first page)
- [x] 4. Delete chat: data function, action, ⋯ menu and dialog. (check: new `check:deletes` cases, and the open chat moves to `/studio`)
- [x] 5. `lib/cloudinary/erase.ts` and `npm run clean:chats`. (check: a file's URL stops working after the erase, a 34 day old chat stays and a 36 day old one goes)
- [x] 6. `lib/account/delete.ts`, its action, the refusals in `ensureUser()` and `createUpload()`, and the resume state. (check: `check:deletes` stops after every step and tries again)
- [x] 7. The account dialog and sign out. (check: in the browser with a new `+clerk_test` user)
- [x] 8. `check:plans` fails while Clerk's own delete is on. Docs, verification and close out.

## Files

- Create: `app/profile/{page,actions,error}.ts(x)`, `components/profile/*`, `components/ui/dialog.tsx`, `lib/data/{profile,deletes}.ts`, `lib/account/delete.ts`, `lib/cloudinary/erase.ts`, `scripts/{check-deletes,clean-chats}.ts`
- Change: `lib/clerk-api.ts`, `lib/data/generations.ts`, `lib/clerk-appearance.ts`, `app/studio/actions.ts`, `components/account/account-button.tsx`, `components/studio/chat-list{,-row}.tsx`, `components/ui/{button,nav-menu,top-nav}.tsx`, `scripts/check-plans.ts`, `package.json`, `docs/data-model.md`, `prompts/README.md`, and `AGENTS.md` at close-out (asking first)

## Acceptance criteria

- WHEN a signed in user opens `/profile` THE APP SHALL show their name, email, photo and join date from Clerk, and the plan, usage and reset date of what is open.
- WHEN Clerk doesn't answer THE APP SHALL still show plan and usage.
- WHEN a user deletes a chat THE APP SHALL hide it at once everywhere, and answer its link like a chat that never existed.
- WHEN a chat was deleted over 35 days ago and `clean:chats --yes` runs THE APP SHALL erase its files and then its rows, and keep its credit entries.
- WHEN a user deletes their account THE APP SHALL remove their Personal files, then their rows, then their Clerk user.
- WHEN any step fails THE APP SHALL keep the sign in working, and finish when the user tries again.
- WHEN they wrote in a team THE APP SHALL keep those chats, photos and ads working, with the sender shown as "Former member".
- WHEN they are a team's only admin THE APP SHALL change nothing and name the team.
- WHEN an account is being deleted THE APP SHALL refuse new ads and photos from it, also in teams.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `check:auth`, `check:jobs`, `check:credits`, `check:uploads`, `npx prisma migration status`.
- New `npm run check:deletes`, on the real database and Cloudinary with made up users and a stand-in for Clerk:
  - **the principle:** make the delete fail after each of steps 3 to 8, check what is left, try again, and end with no Personal files or rows
  - a photo in a team's chat still loads after its sender is erased, and so do the team's rows and usage
  - the only admin is refused with nothing changed, and becoming the only admin between steps 2 and 8 stops before Clerk
  - a send racing with step 3 either counts as a running job or is refused, 20 times
  - another workspace can't delete a chat, and deleting twice changes nothing
- Browser, test users only: delete a chat while it is open and from the phone drawer. Delete a Pro account, then check the plan ended in Clerk, the files are gone from Cloudinary, and the same email can sign up again.
- Screenshots at 1440 and 390 px: Free, Pro, team member, no photo, no password, both dialogs, only admin, and "Finish deleting".

## Risks and open questions

- **You must turn off "Allow users to delete their accounts" in the Clerk dashboard**, or the profile window offers a second delete that leaves every file behind.
- **Nothing schedules `clean:chats`.** Until someone does, "about a month" is only true if you run it. Decide before launch.
- A photo upload signed just before deleting works for an hour, and an ad that was given up after 90 s can still land later. Either could leave one private or unguessable file behind. `sweep` should look for these.
- A deleted image can stay in a browser's own cache. Clearing Cloudinary's CDN cache can take some minutes.
- `SubscriptionDetailsButton` and the start path are experimental in Clerk, so Clerk stays pinned.
- Someone who deletes their account and signs up again gets 10 new free generations, which `docs/data-model.md` already accepts.

## Result

Shipped. `/profile` shows the person, the plan and usage of what is open and when it resets, and opens Clerk's account, security and subscription screens. Chats are deleted from the list's ⋯ menu, and accounts from the profile.

Checked in Chrome with three Clerk test users, since removed:

- A Pro account, paid with the test card, was deleted with 4 Personal chats (3 already deleted) and 1 team chat. Its 8 ads, photos, rows and Clerk user are gone. The team's chat, photo and 2 ads still load, with "Former member" as the sender. The same email could sign up again.
- The only admin was refused by name, and deleted the account after making someone else an admin.
- Losing the connection showed an error, and trying again finished in 5.7 s.
- Ending the plan turned Pro into Free in Clerk, and doing it twice changed nothing.
- An open chat that is deleted moves to `/studio`, its old link says it doesn't exist, and the phone drawer works too.

`check:deletes` passes: a delete stopped at 7 places still finishes, and of 20 sends racing with a delete, 8 were refused and 12 had their jobs found and ended. Every older check passes.

Different from the plan:

- **Clerk's own "Delete account" was already off** for the instance. The flag on each user said otherwise and is misleading. `check:plans` reads the instance's public setting instead.
- After a successful delete the page first stayed where it was. Clerk's sign out waits for a navigation, which waited for our React transition. It now runs outside one, with a 3 s limit.
- Refused ads and photos name the profile in text, without a link.
- "Open your teams" in the only-admin message, instead of "Manage team", because the team may not be the open one.
- Buttons keep the design system's uppercase mono, where the design uses sentence case. "Remaining" has a gauge icon, because ∞ would be wrong.
- No new tokens.

Not seen in a browser: "Ends on" for a cancelled plan, the password dots, the Google chip, a paid team, and the fallbacks when Clerk is down.

Spent: 0 generations.

One prompt that would have produced this in one pass: "Delete an account in the request, in the order teams, block, plan, files, rows, Clerk, with each step safe to repeat, keep team photos that share the person's upload folder, and sign out outside a React transition."

## What we learned

You can't put Cloudinary, Postgres and Clerk in one transaction, so order does the work a transaction would. Delete the files before the rows that list them, and the sign in last, because it is what lets the person come back and press the button again. A folder name isn't ownership either: a person's folder also held photos that belong to a team.
