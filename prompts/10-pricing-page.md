# 10 · Pricing page

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Build the pricing page from the attached design using our design system components. Show the Free plan with 10 generations a month and 2 variations, Pro at $19 a month with 200 generations, 4 variations, HD downloads and full chat history, and Team at $49 a month for up to 5 people sharing 600 generations with everything in Pro. Keep the plan details in one place so billing can use them later, make it work on phones, and don't connect payments yet.

Design: `prompt-assets/admuse-pricing.png`.

## Goal

Anyone, signed in or not, can open `/pricing` and compare Free, Pro and Team. Free has a working button. Pro and Team say "Coming soon". Every name, price, limit and feature comes from `lib/plans.ts`, which billing will read later. Today the page is a 404, though the header already links to it.

## Out of scope

- Checkout, Clerk Billing plans, `lib/entitlements.ts`, and showing the visitor's current plan.
- Charging, enforcing any limit, HD or history rule, and the shared team pool.
- Database changes.

## Decisions

Answered by the user:

- Decision: the Pro and Team buttons are disabled and say "Coming soon", because a button that says "Upgrade" and leaves you on Free is misleading.
- Decision: the picture is `public/studio-samples/ad-perfume.png` in a rounded frame, as a placeholder, because the repo has no cut-out of the bottle.
- Decision: **ads made in a paid team will use the team's shared 600**. Personal and unpaid teams keep using the person's own month. This changes plan 08's rule for paid teams only, and nothing in the code changes until billing.

Defaults:

- **The request wins over the design's copy.** The design says 1,000 generations for Pro. We show 200.
- **Design bullets we drop:** "Basic AI editing", "Advanced AI editing & transforms" and "Priority generation", because the app has no such difference, and "Chat history (limited)", because no limit has been decided.
- **Free's card** lists 10 generations a month, 2 variations per prompt, "Edit, background and remove", and "Square, 4:5 and 16:9 sizes". The last two are true today.
- **Pro's card** lists 200 generations a month, 4 variations per prompt, HD downloads and full chat history.
- **Team's card** lists 600 generations a month, shared, up to 5 people, and everything in Pro.
- **Free's button** is "Get started" to `/sign-up` when signed out, and "Open studio" to `/studio` when signed in.
- **Pro stays the yellow card.** Team's button is the outlined one, because yellow is only for the main action.
- **Buttons, tags and text use our components and fonts.** So button labels are mono capitals, not the design's bold Inter.
- **Prices** are whole US dollars per month. Clerk Billing only takes USD.

## Context

- Code: `lib/plans.ts`, `lib/data/studio.ts` (`getUsage`, the only reader of `PLANS`), `lib/auth.ts`, `lib/auth-routes.ts`, `proxy.ts`, `app/studio/layout.tsx`, `components/auth/auth-page.tsx`, `components/ui/*`, `app/globals.css`.
- Docs: `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md`. Read `app/getting-started/caching.md` (Prerendering) before step 3.
- Builds on plans 01 (design system), 03 (`/pricing` is already public) and 08 (teams).

## Design

- **Principle:** one source of truth. The page and billing read the same plan record, so what we advertise can't drift from what we enforce.
- **Data:** no tables. `PLANS` in `lib/plans.ts` grows from two fields to this, for `free`, `pro` and `team`:

  | Field | free | pro | team |
  |---|---|---|---|
  | `name` | Free | Pro | Team |
  | `monthlyPriceUsd` | 0 | 19 | 49 |
  | `generations` | 10 | 200 | 600 |
  | `variations` | 2 | 4 | 4 |
  | `maxPeople` | 1 | 1 | 5 |
  | `hdDownload` | false | true | true |
  | `fullHistory` | false | true | true |

  `generations` and `variations` keep their names, so `getUsage` doesn't change. Team's values for Pro's features are spread from Pro, so "everything in Pro" stays true by construction. `maxPeople > 1` means the generations are shared. The page turns these fields into sentences, so no number is typed twice. The keys match Clerk's later plan keys.
- **Flow:** the plan cards are static and prerendered. Two small parts depend on the session, each in its own `<Suspense>`:
  1. The header calls `requireCallerOrNull()`. Signed in, it reads `getUsage(userId)` and shows credits and the account menu. Signed out, it shows neither. The fallback is the signed-out header.
  2. Free's button calls `requireCallerOrNull()`. The fallback is "Get started".
- **Invariants:** 1, because usage is read by the caller's own `userId`. The others are untouched: the page writes nothing, spends nothing and adds no action or route handler. It uses `requireCallerOrNull()` and not `requireCaller()`, because the page is public.
- **Failure modes:** if usage can't be read, the cards must still show. The header catches that read alone and shows the account menu without credits.
- **Trade-offs:** our own cards, against Clerk's `<PricingTable />`. Clerk's table would bring checkout for free, but it needs billing turned on and can't match the design. Billing can still open Clerk's checkout from our buttons.

### What the user sees

**Page frame.** The same `max-w-362` frame and padding as the studio, with `TopNav` (`active="pricing"`). Below it, one `CornerFrame` holds everything, and then the footer line.

**From 1280 px,** four columns inside the corners, about 300 px for the intro and three equal cards, 24 px apart.

- **Intro:** `Tag` "Pricing" with an arrow after the word, the heading "Choose / your plan" in display capitals (`text-display-sm`), and "Generate, edit, and create high-impact product ads with AI." in `text-body`. Under it, the photo in `MediaFrame` inside a smaller `CornerFrame`, with a `GlowStreak` at its top right.
- **Card:** `bg-surface`, 1 px ink border, `rounded-xl`, 24 px padding, and equal heights with the buttons lined up at the bottom. Top to bottom:
  - plan name in a `Tag` (Free `neutral`, Pro and Team `plan`)
  - price in `font-display text-display-md`, with "/ month" in `text-body`
  - one line of description in `text-body`
  - `Divider`
  - the features, each with a Lucide `Check`, and the generation number in bold
  - the button, full width, size `lg`
- **Pro's glow:** a wide teal streak across its top right corner, cut off by the card.
- **Descriptions:** Free "Try AdMuse and create your first ads." Pro "More ads and more options, for creators and businesses." Team "One plan and one shared allowance for your team."
- **Buttons:** Free `secondary`, Pro `action` (yellow), Team `secondary`.
- **Footer line:** `Barcode` on the left, "AdMuse / Pricing" in mono and three small squares on the right, all `text-ink-subtle`. Decorative.

**From 768 to 1279 px:** the intro is a row with the text on the left and the photo on the right. From 1024 px the three cards sit side by side below it. Under that they stack.

**Phones:** one column, in the order intro text, Free, Pro, Team. The photo hides below 768 px, so the first price shows without much scrolling. The footer keeps only the right part.

**Tokens:** every value maps to one that exists, so there are no new tokens. The design's 60 px heading becomes 48 px, because a third card leaves the intro narrower.

**Component changes:** `Card` gets `variant="outline"` (ink border, `rounded-xl`), `GlowStreak` gets `size="lg"`, and `Button` and `ButtonLink` need nothing. Defaults don't change, so other pages look the same.

**Accessibility:** one `h1`, an `h2` per plan, features in a real list, and the disabled buttons read "Pro: coming soon" and "Team: coming soon".

## Cost

0 generations and 0 Cloudinary credits, for users and for tests.

## Steps

- [x] 1. Extend `lib/plans.ts`. (check: typecheck passes and `getUsage` is unchanged)
- [x] 2. Add the `Card` and `GlowStreak` variants. (check: `/design-system` looks the same)
- [x] 3. Build the page, its cards and the header. (check: `/pricing` answers 200 signed out)
- [x] 4. Compare with the design at 1440 and 390 px, and look at 768 and 1024 px. Fix the differences.
- [x] 5. Lint, typecheck, build and `check:auth`. Then close out.

## Files

- Create: `app/pricing/page.tsx`, `components/pricing/plan-card.tsx`, `components/pricing/pricing-header.tsx`
- Change: `lib/plans.ts`, `components/ui/card.tsx`, `components/ui/glow-streak.tsx`, `prompts/README.md`
- At close-out, with the user's approval: `AGENTS.md` (the Plans and Teams lines, and the limits under Cost safety) and `docs/data-model.md` (a note that paid teams will need a shared allowance)

## Acceptance criteria

- WHEN a signed-out visitor opens `/pricing` THE APP SHALL show the three plans, with no credits or account menu and no redirect.
- WHEN a signed-in user opens it THE APP SHALL show their credits and account menu, and Free's button SHALL open the studio.
- WHEN a number in `lib/plans.ts` changes THE PAGE SHALL show it with no other edit.
- WHEN anyone uses the Pro or Team button THE APP SHALL do nothing, and the button SHALL say "Coming soon".
- WHEN the page is 390 px wide THE APP SHALL show one column with no sideways scrolling.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`.
- `curl -I /pricing` signed out gives 200, and `/studio` still redirects to sign in.
- Screenshots at 1440 and 390 px beside the design, plus 768 and 1024 px, signed out and signed in.
- The principle: change Pro to 201 generations in `lib/plans.ts`, see the page show 201, and change it back.
- Keyboard: Tab reaches the header links and Free's button, with a visible focus ring.

## Risks and open questions

- **Not enforced yet.** Until billing, everyone downloads at full size and sees all their chats. The billing plan must decide what Free's downloads and history are limited to, or Pro's "HD downloads" and "Full chat history" mean nothing.
- **The shared 600 needs a data model change in billing.** `UsagePeriod` belongs to a person today, and so do credits (invariants 1 and 2). A paid team needs its own monthly row, and a refund must go back to whoever paid.
- **Who can buy Team,** and what happens to a team of 5 when its plan ends, are also for billing.

## Result

Shipped as planned. `/pricing` is public and prerendered, and only the header and Free's button wait for the session. Changing Pro to 201 generations in `lib/plans.ts` changed the page with no other edit. With the database unreachable, the three plans and the account menu still show, without the credits pill.

Different from the plan:

- From 1280 px the cards are as tall as the intro and sit centered in the corners. Stretching them to fill the window left a large gap above the buttons.
- The large `GlowStreak` went from 96 px to 48 px wide, because the first one filled the corner.

One check failed: the keyboard focus ring doesn't show. This is an older bug in `focusRing` (`components/ui/cx.ts`) and affects every page. In Tailwind 4 `outline-none` also sets the outline style that `outline-2` uses. It needs its own approval, because it changes a shared component.

One prompt that would have produced this in one pass: "Build a public, prerendered /pricing from the design with Free, Pro and Team cards that get every number from lib/plans.ts, Coming soon on the paid buttons, ad-perfume.png as the photo, and no claims the app can't back."

## What we learned

A price page is a promise, so it should read the same record that enforces it. Keeping the session in two small parts lets the rest of a public page be prebuilt, and it still works when the database doesn't.
