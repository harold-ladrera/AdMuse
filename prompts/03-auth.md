# 03 · Sign in, sign up and the account menu

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Add sign in and sign up with Clerk using the clerk skills. Build both pages from the attached designs with Clerk's own components styled with our tokens, with email and password and Continue with Google. Send signed out visitors to sign in on every page except pricing, check the user again inside every server action, and add an account menu at the bottom of the sidebar.

Designs: `prompt-assets/admuse-signin.png`, `prompt-assets/admuse-signup.png`, and the sidebar from `prompt-assets/admuse-studio.png`.

## Goal

A visitor who isn't signed in lands on `/sign-in` from any page except `/pricing`. They can sign in or sign up with email and password, or with Google, on two pages that match the designs: the form on cream on one side and a product ad on the other. Once signed in they reach the studio, which now reads their real Clerk user id. An account menu at the bottom of the chat sidebar, and the avatar in the top nav, open Clerk's menu with Manage account and Sign out. `requireUserId()` stops being a stub.

## Out of scope

- The `/pricing` page itself (plan for billing). It is only on the allow list now, so it 404s for everyone until then.
- The `/profile` page from `admuse-profile.png`. Manage account opens Clerk's profile modal for now.
- The `User` row and the database. There is no database yet, so nothing is written.
- Production Clerk instance, own Google OAuth credentials, removing "Secured by Clerk" (a paid Clerk feature).
- Route handlers. None exist. The first one adds a 401 variant of the guard (see Risks).

## Decisions

- **Email and password only (user).** Sign up asks for email and password, then the email code Clerk's instance already requires. There's no name field, no Confirm password, no Remember me and no Terms checkbox, because Clerk's components don't have the last three and the user chose to leave names out. First and last name stay optional and hidden in Clerk (`showOptionalFields: false`, the default), so Google sign ups still bring a name.
- **Sign in has two steps.** Clerk's `<SignIn />` asks for the email, then the password (or a code) on the next screen. The design draws both on one screen. Matching that needs a custom flow, which the request ruled out.
- **Account menu is Clerk's `<UserButton />` (user).** It goes at the bottom of the sidebar with the name or email showing, and in the top nav as just the avatar. Clerk owns identity, so we style its menu rather than rebuild it. The top nav's chevron and the dead `/profile` link go away, because the `UserButton` is the trigger.
- **Password minimum stays at 15 (user).** No Clerk config change.
- **No Clerk dashboard changes.** The dev instance already has email plus password, Google (Clerk's shared dev credentials), an email code at sign up and a 7 day session. I read this with `clerk config pull`.
- **The proxy has no `createRouteMatcher`.** It's deprecated in `@clerk/nextjs` 7. `proxy.ts` checks the path against a small allow list itself, then calls `auth.protect()`.
- **Clerk URLs go on `<ClerkProvider>` props** (`signInUrl`, `signUpUrl`, fallback redirect `/studio`, `afterSignOutUrl="/sign-in"`), not on env variables, so there are fewer settings to keep in step.
- **Keys move from `.env.local` to `.env`** (AGENTS.md gotcha). This is done by renaming the file, and it's never printed. `.env.example` names `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
- **Sample data follows the caller.** Until the database plan, the sample chats belong to whoever is signed in, and the one `other-user` chat stays foreign, so the 404 path still works. Otherwise every real user would see an empty studio. Only `lib/data/sample/studio.ts` changes.
- **Photos come from the repo, not stock.** Sign in uses `public/studio-samples/ad-perfume.png` and sign up uses `ad-headphones.png`. They are the same images the designs show.
- **Field icons.** Clerk's inputs can't hold React icons, so the leading mail and lock icons are Lucide's SVGs, copied into `public/icons/`, and set as a CSS background on Clerk's input elements. The eye toggle is Clerk's own.
- **The bell stays** on the signed-out header, inert, because the design draws it, and it's as inert in the studio today.
- **Clerk's own header shows only after the first step.** On the first screen our heading says the same thing. On later steps ("Enter your password", "Verify your email") Clerk's title is the only context, so we keep it.
- **An auth guard check script.** `npm run check:auth` fails if any `"use server"` file or `route.ts` doesn't call `requireUserId()` first. There are no server actions yet, so this is what makes "check the user again inside every server action" stick. It's a plain Node script with no new dependency.

## Context

- Read: `AGENTS.md`, `lib/auth.ts`, `app/layout.tsx`, `app/studio/layout.tsx`, `app/studio/page.tsx`, `components/studio/{studio-shell,chat-list,studio-panel}.tsx`, `components/ui/{top-nav,avatar,tag,input,password-input,button,divider,corner-frame,media-frame,logo,glow-streak}.tsx`, `app/globals.css`, `next.config.ts`, `lib/data/studio.ts`, `lib/data/sample/studio.ts`.
- Skills: `clerk-setup`, `clerk-nextjs-patterns`, `clerk-custom-ui`.
- Package source: `@clerk/nextjs` 7.15.0. Its appearance `options` include `socialButtonsPlacement`, `socialButtonsVariant`, `showOptionalFields`, `logoPlacement`, `unsafe_disableDevelopmentModeWarnings`, and `cssLayerName` on the appearance (from `@clerk/react` types).
- Already in the tree, uncommitted, from `clerk init`: `@clerk/nextjs` in `package.json`, `<ClerkProvider>` in `app/layout.tsx`, a bare `proxy.ts`, plain `app/sign-in/[[...sign-in]]/page.tsx` and `app/sign-up/[[...sign-up]]/page.tsx`, and the Clerk skills in `.agents/` and `.claude/skills/`. The linked app is `Harry_Muse`, with a dev instance only.
- Builds on plan 01 (tokens and primitives) and plan 02 (studio, `requireUserId` stub).

## Design

### Principle

Check identity twice: once, optimistically, in `proxy.ts` to redirect early, and once for real in `requireUserId()` on the first line of every page, layout, server action and route handler. The proxy is a convenience, and the guard is the rule.

### Data

No tables or migrations. Identity stays in Clerk. Name, email and avatar are read from Clerk on the client by `UserButton`, and never copied.

### Flow

1. A request for `/studio` → `proxy.ts`: `clerkMiddleware` reads the session cookie [local JWT verify, or a token refresh with Clerk = network call made by the SDK]. The path isn't on the allow list (`/sign-in*`, `/sign-up*`, `/pricing*`), so `await auth.protect()` sends a signed-out document request with a 307 to `/sign-in?redirect_url=…`.
2. `/sign-in` renders `<AuthPage>` (our heading and photo) around a themed `<SignIn />` in `<Suspense>`. Clerk's JS talks to the Clerk Frontend API [network call, browser]. Google goes through Clerk's OAuth redirect and SSO callback, which the catch-all route serves.
3. After sign in, Clerk redirects to `redirect_url`, or `/studio` when there isn't one.
4. The studio layout and page call `requireUserId()` → `auth()`, and `redirectToSignIn()` if there's no user. Data reads take that id.
5. Server actions (future): the first line is `const userId = await requireUserId()`, and a missing session redirects to sign in. `check:auth` enforces it.
6. Sign out from the `UserButton` → `afterSignOutUrl` `/sign-in`.

### Invariants

- **1. Ownership.** Strengthened: `userId` is now the real Clerk id. The sample reader keeps a foreign chat, so a chat that isn't yours still 404s exactly like a missing one.
- **9. Validate at every boundary.** The guard comes before validation in every entry point, unchanged.
- 2 to 8 and 10 are untouched, because there's no billing, jobs or provider calls yet.

### Failure modes

- **Proxy skipped or misconfigured:** the page's own `requireUserId()` still redirects, and no data renders without a user.
- **Session expires mid-session:** the next request fails `auth()` and goes to `/sign-in`, then back to `redirect_url`.
- **Clerk down:** the pages can't sign anyone in, and the studio redirects to `/sign-in`. No data is at risk.
- **Google with Clerk's shared dev credentials:** works in dev only. Production needs our own (out of scope).

### Trade-offs

We chose Clerk's prebuilt components themed with tokens, with a few visible gaps from the design (two-step sign in, Clerk's footer). The strongest rejected option was custom flows with `useSignIn` and `useSignUp`, which match the design exactly. We rejected it because the user asked for Clerk's own components, and the custom flows mean owning verification, errors, the OAuth callback and password reset ourselves.

## Building from the designs

Both pages are the same frame, mirrored.

- **Header.** The existing `TopNav` with a signed-out shape: logo, Studio and Pricing tabs (none active), bell. No credits and no avatar. `credits` and the account slot become optional.
- **Frame.** `CornerFrame size="md"` around a two-column grid, about 690 px of form and 670 px of image at 1440 px, with a gap of about 32 px (`gap-8`). Sign in has the form on the left and the image on the right. Sign up is the reverse.
- **Form column.** `Tag variant="plan"` with SIGN IN or SIGN UP (mint, mono, uppercase) → an `h1` in `font-display`, two lines, about 60 px (**proposed token `--text-display-md: 60px`, line height 1.05, weight 700**). The headings are "Continue with AdMuse" and "Create your AdMuse account" → a subtitle in `text-eyebrow` size and `text-ink-muted`: "Sign in to create, edit, and generate product ads with AI." and "Start creating polished product ads in minutes." → Clerk's form. Behind it is a faint decorative ring (`border border-line-soft rounded-full`, `aria-hidden`).
- **Clerk form, themed.**
  - Variables on `<ClerkProvider>` point at tokens: primary `var(--color-ink)`, background `var(--color-cream)`, input `var(--color-surface)`, foreground `var(--color-ink)`, muted `var(--color-ink-muted)`, border `var(--color-line-soft)`, danger `var(--color-danger)`, ring `var(--color-mint)`, font `var(--font-sans)`.
  - `elements` go on each component (gotcha: on the provider they leak into the profile modal). They make the card, box and footer transparent and borderless.
  - Inputs: `h-12 max-h-none rounded-full border-line-soft bg-surface pl-13`, with the mail or lock icon.
  - Labels: `sr-only`, with placeholders "Email address" and "Password" through `localization`.
  - Primary button: `h-12 rounded-full bg-ink text-cream` with the label "Sign in" or "Create account".
  - Divider: line-soft lines around "OR".
  - Google: `socialButtonsPlacement: "bottom"` and `blockButton`, styled `h-12 rounded-full border-ink bg-surface`.
  - Footer link: a mint pill, "New to AdMuse? Sign up" and "Already have an account? Sign in".
  - `cssLayerName: "clerk"` with `@layer theme, base, clerk, components, utilities;` in `globals.css`, so our utilities beat Clerk's defaults without `!important`.
- **Image column.** `MediaFrame radius="xl"`, filling the column height, with a caption card at the top right: `rounded-lg border border-surface/60 bg-surface/50 backdrop-blur` (opacity on a token, not a new color), `font-mono` text "Turn your products into stunning ads with AI" or "Turn products into stunning ads", and a short `bg-teal-strong` bar under it.
- **Phones (390 px), derived.** The image column is hidden below `lg`. The form takes the full width inside the frame, the heading drops to `text-h1` (48 px), and the nav tabs move to their second row as they already do.
- **Sidebar account menu.** At the bottom of `ChatListFrame`: a `Divider`, then `<UserButton showName />` stretched to the panel width (avatar `size-10`, name in `text-label`), then the barcode as now. The phone drawer reuses the same list, so phones get it too. Popover: `bg-surface border border-line rounded-xl shadow-card`, actions in `text-label`.
- **Top nav account.** `<UserButton />` with the avatar at `size-10 lg:size-13`, in place of the placeholder avatar and chevron.

## Cost

0 generations. No Cloudinary calls.

## Steps

- [x] 1. Commit the `clerk init` scaffolding as is: package, lock, provider, skills (check: `npm ls @clerk/nextjs` shows 7.15.0).
- [x] 2. Move the keys: rename `.env.local` to `.env`, and add the two names to `.env.example` (check: `git check-ignore .env`, and the dev server starts with no keyless banner).
- [x] 3. `lib/auth.ts`: `requireUserId()` uses `auth()`, and calls `redirectToSignIn()` if there's no user. Delete the stub notes. The sample reader follows the caller (check: typecheck).
- [x] 4. `proxy.ts`: the allow list, then `auth.protect()` (check: `curl -I /studio` signed out gives a 307 to `/sign-in`, `/pricing` gives a 404 with no redirect, `/sign-in` gives a 200).
- [x] 5. `<ClerkProvider>`: URLs, variables, `cssLayerName`, and the layer order in `globals.css`, plus the `text-display-md` token (check: build).
- [x] 6. `components/auth/auth-page.tsx`, the `lib/clerk-appearance.ts` elements and localization, `public/icons/{mail,lock}.svg`, and both pages with metadata (check: screenshots at 1440 and 390 match the designs, then fix and repeat).
- [x] 7. `components/account/account-button.tsx` (client, `UserButton` themed, `variant: "row" | "avatar"`). Add it to the bottom of the sidebar and to `TopNav`, and make `TopNav` work signed out (check: the menu opens, Manage account opens the modal, Sign out lands on `/sign-in`).
- [x] 8. `scripts/check-auth.mjs` and `npm run check:auth` (check: it passes now, and fails on a temporary `"use server"` file without the guard, which is then deleted).
- [x] 9. Full verification, then close out.

## Files

- Create:
  - `components/auth/auth-page.tsx`
  - `components/account/account-button.tsx`
  - `lib/clerk-appearance.ts`
  - `public/icons/mail.svg` and `public/icons/lock.svg`
  - `scripts/check-auth.mjs`
- Change:
  - `proxy.ts`
  - `lib/auth.ts`
  - `lib/data/sample/studio.ts`
  - `app/layout.tsx`
  - `app/globals.css`
  - `app/sign-in/[[...sign-in]]/page.tsx` and `app/sign-up/[[...sign-up]]/page.tsx`
  - `app/studio/layout.tsx`
  - `components/ui/top-nav.tsx`
  - `components/studio/chat-list.tsx`
  - `package.json` (script)
  - `.env.example`
- Rename: `.env.local` to `.env`.

## Acceptance criteria

- WHEN a signed-out visitor opens any page except `/sign-in`, `/sign-up` or `/pricing` THE APP SHALL redirect them to `/sign-in`, and back to that page after they sign in.
- WHEN a visitor signs up with an email, a 15+ character password and the emailed code THE APP SHALL land them in the studio, signed in.
- WHEN a visitor chooses Continue with Google THE APP SHALL sign them in or up through Google and land them in the studio.
- WHEN a page, layout or server action runs without a session THE APP SHALL redirect to sign in before reading any data.
- WHEN a signed-in user opens the account menu at the bottom of the sidebar THE APP SHALL show their name or email, Manage account and Sign out, and Sign out SHALL land on `/sign-in`.
- WHEN anyone opens a chat that isn't theirs THE APP SHALL show the same 404 as a missing chat.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, `npx -y clerk@latest doctor`.
- `curl -sI` signed out: `/studio` and `/studio/<id>` give a 307 to `/sign-in?redirect_url=…`, and `/sign-in`, `/sign-up` give a 200. `/pricing` doesn't redirect.
- Principle check: with the proxy temporarily set to allow everything, signed-out `/studio` still redirects through `requireUserId()`. Then revert.
- The guard script fails on a deliberately unguarded `"use server"` file.
- Playwright: sign in as a test user created with `clerk users create` (`…+clerk_test@example.com`, code 424242), and say so in the report. Check the sidebar menu and Sign out. Take screenshots of `/sign-in`, `/sign-up` and `/studio` at 1440 and 390, compare them with the designs, and list the differences.
- Google: I check that the button starts the OAuth redirect. You finish one real Google sign in by hand.

## Risks and open questions

- Clerk's elements API can change between minor versions. The styling is tied to the 7.15.0 element keys.
- In dev, Clerk shows a "Development mode" badge and "Secured by Clerk". Hiding them in production needs Clerk's paid plan.
- The first route handler needs a guard that returns 401 instead of redirecting. Add `requireUserIdForApi()` then.
- Bot protection (captcha) is off on the dev instance, so automated sign up works. Production should turn it on.

## Result

Shipped as planned. Signed-out visitors are sent to `/sign-in` everywhere except `/sign-in`, `/sign-up` and `/pricing`. `requireUserId()` is the real Clerk check, and `npm run check:auth` makes every future server action and route handler call it first. Both pages wrap Clerk's own `<SignIn />` and `<SignUp />` in our frame, and Clerk's `UserButton` is the account menu in the sidebar and the top nav.

How the build differed from the plan, and why:

- **Routes live in `lib/auth-routes.ts`.** `auth.protect()` in the proxy redirects to the middleware's own `signInUrl`, which provider props can't reach. So the sign-in URL and the allow list are written once, and both `proxy.ts` and `<ClerkProvider>` import them. The four URL variables `clerk init` wrote were removed from `.env`.
- **`clerk init` left Clerk as `^7.15.0`.** It's pinned to `7.15.0`, like our other dependencies.
- **Field icons are a mask on a `::before`.** The pseudo-element sits on Clerk's field (email) and input group (password) and takes its color from `bg-ink`, so the SVG files hold no color. On the first step Clerk's empty label row still took a flex gap, so it's `sr-only` there through `globals.css`. The password step keeps it, because it holds "Forgot password?".
- **Both primary buttons read "Continue".** `formButtonPrimary` is one string for the whole app in Clerk's localization, so the design's "Sign In" and "Create account" aren't possible with prebuilt components.
- **`MediaFrame` takes `size-full`, not `absolute inset-0`.** Its own `relative` wins over `absolute` in Tailwind's order.

Remaining differences from the designs, all Clerk's:

- Sign in has two steps (email, then password).
- "Forgot password?" sits above the password field, not beside Remember me.
- Clerk shows "Secured by Clerk" and the dev-only "Development mode".
- The gap between the two sign-up fields is about 8 px wider than drawn.
- On phones the bell hides below 640 px, as it already did in the studio.

Verified: lint, typecheck, build, `check:auth` (and that it fails on unguarded actions), `clerk doctor`, signed-out redirects, the principle check with the proxy off, sign in with the password and the new-device code, return to `redirect_url`, the foreign chat rendering identically to a missing one, the account menu, Manage account, Sign out, and the Google handoff. Screenshots were taken at 1440 and 390 with headless Edge over the DevTools Protocol, because no Playwright MCP was connected.

Not verified by automation: finishing a sign up. Clerk sends automated browsers to a Cloudflare check (`/sign-up/protect-check`) even with captcha off in the instance config.

One prompt that would have produced this in one pass: "Add Clerk auth: themed prebuilt SignIn and SignUp (email and password plus Google) in our AuthPage frame from the designs, a proxy allow list for /sign-in, /sign-up and /pricing from one routes module, requireUserId() as the real check with a check:auth script, and UserButton as the account menu in the sidebar and top nav."

## What we learned

Gate twice. The proxy is a fast, optimistic redirect, and the check in each page and action is the rule. We proved it by switching the proxy off: the page still redirected and leaked no data. With partial prerendering, though, that redirect arrives inside a 200 stream, not as a 307. A config value that both the proxy and the client need, such as the sign-in URL, belongs in one module that both import, not in provider props or env variables that only one side reads.
