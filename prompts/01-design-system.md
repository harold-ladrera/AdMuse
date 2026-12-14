# 01 · Design system

Status: done

**Request:** "Build the design system exactly as shown in the attached image. Turn every color, font, size, radius and glow into theme tokens, and every element into a reusable component with its states. Then add a page that shows them all, in development only, so we can compare it with the image on desktop and phone. @prompt-assets/admuse-design-system.png"

## Goal

AdMuse gets one visual language. Every color, font, type size, radius, shadow and glow is a token in `app/globals.css` (`@theme`). Every element in the design (buttons, pills, inputs, cards, navigation, header and decorations) is a reusable component in `components/ui/` with its states. A development-only page at `/design-system` rebuilds the design image from those components, so we can compare it at 1440 px and 390 px. Later pages (studio, pricing, sign in, profile) build only from these parts.

## Out of scope

- Real data. The header's "240 CREDITS", the avatar and the nav links are static props on the dev page. Clerk, billing and usage come in later plans.
- Rewriting the Create Next App home page (`app/page.tsx`). It still uses raw zinc colors, and the studio plan replaces it.
- Dark mode. The design is light only, so the starter's `prefers-color-scheme: dark` block is removed.
- Auth gating of `/design-system`. There is no `proxy.ts` yet. See Risks.

## Decisions

- Icons: **lucide-react** (latest is 1.91.0, pinned exactly), because it has every glyph in the design in the same rounded line style, and imports load only the icons used. The user approved the dependency.
- Photos: **cropped from the design PNG** into `public/design-system/` (user's choice). They give an exact match for comparison, but at low resolution, so they are for this dev page only and are marked as placeholders.
- Fonts: **follow the labels** (user's choice). Display is Space Grotesk (700 and 600), body is Inter (400, 500 and 600), and the uppercase labels use Space Mono (400 and 700), all through `next/font/google`, so no new dependency. Headings will look rounder than the angular letters in the image. That is accepted and goes in the difference list.
- Spacing stays on Tailwind's `--spacing: 4px` base, so the 8 pt steps are `2`, `4`, `6`, `8` and `12` (8, 16, 24, 32 and 48 px). A custom scale would break every Tailwind utility for no gain.
- The dev-only guard is `notFound()` when `process.env.NODE_ENV === "production"`, so `next build` renders a 404 for it. Linking or hiding it in production needs nothing else.
- Components are server components, except the four that hold state: `PasswordInput`, `Checkbox`, `ChoiceGroup` and `MediaPicker`. Variants come from one small `cx()` helper and plain lookup objects. There is no `clsx`, `cva` or `tailwind-merge`, which avoids more dependencies.
- The display-only pieces on the dev page (swatches, the type specimen, spacing squares and the hero) live in `app/design-system/_parts/`, not in `components/ui/`, because the app never reuses them.
- The logo is redrawn as an inline SVG (a teal dot and two leaf shapes, then the "AdMuse" wordmark in Space Grotesk 700). This is a placeholder until a real logo file exists.
- `npm run typecheck` (`tsc --noEmit`) is added, because AGENTS.md lists it and it is missing.
- Screenshots use **headless Microsoft Edge** from the command line (`msedge --headless --screenshot`), because the Playwright MCP is not connected in this session. If it connects, use it instead.

## Context

- Read: `AGENTS.md`, `package.json` (Next 16.5.1, React 19.3.1, Tailwind 4.3.3 through `@tailwindcss/turbopack`, with `cacheComponents` on), `app/globals.css`, `app/layout.tsx`, `next.config.ts`, and `prompts/TEMPLATE.md`.
- Docs: `node_modules/next/dist/docs/app/api-reference/components/font.md` (the "With Tailwind CSS" section, `variable` option), `.../functions/not-found.md`, and `.../components/image.md` (for local images).
- Designs studied: `admuse-design-system.png` (the target) and `admuse-studio.png` (to confirm the shared header, small toolbar buttons, the selected-thumbnail glow and corner brackets).
- No earlier plans.

## Design

- **Principle:** one source of truth for look. Tokens are defined once in `@theme`, components use only token utilities, and pages compose components without raw values.
- **Data:** none. No tables, no migration.
- **Flow:** `GET /design-system` → server component → in production, `notFound()` → otherwise it renders static components. No [transaction], no [network call] (fonts are downloaded at build by `next/font` and served from the app).
- **Invariants:** none of the ten is touched, because there is no user data, no credits and no Cloudinary. Brand rules hold: yellow is used only for the main action (the Action button) and for the active nav item, exactly as the design shows.
- **Failure modes:** if a font fails to download at build, `next/font` fails the build loudly, and the fix is to retry. A missing cropped photo shows as an empty frame with an alt text, and the crop step's check catches it.
- **Trade-offs:** the chosen approach is Tailwind `@theme` tokens and plain components. The strongest rejected option was a component kit (shadcn/Radix), which brings accessible primitives but several dependencies and its own token names to fight. The design's elements are simple enough to build accessibly by hand: native `<button>`, `<input type="checkbox">`, a radio group made of native radios, and `aria-*` attributes.

### Tokens (`app/globals.css`, `@theme`)

The values in the design's palette are exact. The rest were sampled from the PNG and rounded, and are marked *proposed*.

| Token | Value | Use |
|---|---|---|
| `--color-cream` | `#FAF6ED` | page background |
| `--color-ink` | `#0B0F1A` | text, primary button, active tab |
| `--color-mint` | `#CDEFE4` | ghost button, Pro pill, selected ratio, icon tile, spacing squares |
| `--color-teal` | `#6ECFC0` | checkbox, AI dot, logo, glow |
| `--color-yellow` | `#FFD45C` | Action button, active nav item |
| `--color-surface` *proposed* | `#FDFAF4` | cards, inputs (a little lighter than cream) |
| `--color-mist` *proposed* | `#EFEDE6` | neutral pill (FREE) |
| `--color-mint-soft` *proposed* | `#E6F2EA` | credits pill, hover on outline items |
| `--color-teal-strong` *proposed* | `#22B8AC` | bolt icon, underline accent, focus ring (4.5:1 contrast on cream for icons) |
| `--color-yellow-strong` *proposed* | `#F5C53D` | Action hover |
| `--color-ink-soft` *proposed* | `#1F2433` | Primary hover |
| `--color-ink-muted` *proposed* | `#4A4D55` | hex codes, secondary text |
| `--color-ink-subtle` *proposed* | `#8A8D93` | captions, placeholders |
| `--color-line` *proposed* | `#9EA3AD` | card and button borders (1 px) |
| `--color-line-soft` *proposed* | `#DCDAD3` | input, pill and divider borders |
| `--color-danger` *proposed* | `#C2412D` | invalid input border and message (not in the design, but inputs need an error state) |
| `--font-display` | Space Grotesk | headings, section titles, button labels |
| `--font-sans` | Inter | body |
| `--font-mono` | Space Mono | uppercase labels, hex codes, nav tabs, credits |
| `--text-display` *proposed* | 80px / 0.95, bold, tracking −0.01em | hero "DESIGN SYSTEM" (48 px on phone) |
| `--text-h1` | 48px / 1.05, bold | H1 |
| `--text-h2` | 24px / 1.2, semibold | H2 |
| `--text-title` *proposed* | 22px / 1.2, bold, uppercase | section card titles |
| `--text-body` | 16px / 1.5, regular | body |
| `--text-label` *proposed* | 14px / 1.2, uppercase, tracking 0.02em | buttons, pills, tabs |
| `--text-caption` *proposed* | 12px / 1.35 | descriptions, "48 / Bold" |
| `--text-eyebrow` *proposed* | 18px, tracking 0.3em, uppercase, mono | "THE VISUAL LANGUAGE OF ADMUSE" |
| `--radius-sm` *proposed* | 4px | checkbox |
| `--radius-md` *proposed* | 10px | icon buttons, icon tile, spacing squares |
| `--radius-lg` *proposed* | 16px | cards, swatches, images |
| `--radius-xl` *proposed* | 24px | hero photo, header bar |
| pill radius | Tailwind `rounded-full` | buttons, pills, inputs, nav items |
| `--shadow-card` *proposed* | `0 1px 0 rgb(255 255 255 / .8) inset, 0 1px 3px rgb(11 15 26 / .06)` | cards, header |
| `--shadow-control` *proposed* | `0 1px 2px rgb(11 15 26 / .08)` | icon buttons |
| `--shadow-glow-teal` *proposed* | `0 0 0 2px var(--color-teal), 0 0 18px rgb(110 207 192 / .55)` | selected image, card hover |
| `--shadow-glow-yellow` *proposed* | `0 0 16px rgb(255 212 92 / .6)` | Action hover |
| `--blur-glow` *proposed* | 14px | the diagonal teal streaks in the hero |
| `--spacing` | 4px (Tailwind default) | 8 pt scale = `2 4 6 8 12` |

The starter's Geist fonts, `--background`/`--foreground` and dark block are removed. `body` uses `bg-cream text-ink font-sans`.

### Components (`components/ui/`)

Every interactive component has these states: hover, active (pressed, `translate-y-px`), `focus-visible` (a 2 px `teal-strong` ring with a 2 px cream offset) and disabled (50 % opacity, `cursor-not-allowed`, no hover).

| Component | Variants and props | States beyond the shared set |
|---|---|---|
| `Button` (+ `ButtonLink` on `next/link`) | `primary` (ink, cream text, Sparkles), `action` (yellow, ink text, Zap; the main action), `secondary` (cream, 1 px ink border), `ghost` (mint fill); `size` `md` 40 px and `sm` 32 px (studio toolbar); optional `icon`; mono uppercase label | `loading`: a spinner replaces the icon, with `aria-busy` and disabled |
| `IconButton` | `shape` `square` (44 px, radius-md, line-soft border, shadow-control: Upload, Download, Pencil, Trash, Heart) and `round` (bell); `label` is required and becomes `aria-label` | `pressed` (`aria-pressed`, mint fill), for example Heart |
| `Tag` | `plan` (mint, Zap, "PRO"), `neutral` (mist, "FREE"), `outline` (ink border, "NEW"), `status` (line-soft border and a teal dot, "AI ENHANCED"), `icon` (line-soft border and an icon, "GENERATED") | static, no interaction states |
| `ChoiceGroup` *(client)* | a radio group of pills (1:1, 4:5, 16:9); `value`, `onChange`, `name` | selected = mint fill; unselected = line-soft border; arrow keys move the selection (native radios) |
| `Input` | leading `icon`, `type`, `placeholder`; a pill 48 px high, surface fill, line-soft border | focus = a teal-strong border and ring; `invalid` = danger border with an `aria-describedby` message; disabled |
| `PasswordInput` *(client)* | an `Input` with a Lock icon and an Eye/EyeOff toggle button | shown or hidden (`aria-pressed`, the label changes) |
| `Checkbox` *(client)* | a native checkbox with a 20 px custom box, a teal fill and a white check | checked, unchecked, focus, disabled |
| `Card` | a container: surface, 1 px line border, radius-lg, shadow-card, 24 px padding; optional `title` (display, uppercase, `text-title`) | none |
| `ActionCard` | a link card: a mint icon tile (ImageIcon), title, description and a round ArrowRight | hover = ink border and the teal glow; focus-visible ring |
| `NavMenu` and `NavItem` | vertical menu items (Home, Plan & Billing, Preferences, Sign Out), each a pill with a line border | active (`aria-current="page"`) = yellow fill and no border; hover = mint-soft |
| `NavTab` | a header tab (STUDIO, PRICING) with an icon and a mono label | active (`aria-current`) = ink fill and cream text; hover = mint-soft |
| `CreditsPill` | a teal-strong Zap and "{n} CREDITS" on mint-soft | static |
| `Avatar` | a round image with `alt`; size 52 | a fallback initial when there is no image |
| `TopNav` | a composition: Logo, NavTabs, CreditsPill, round bell IconButton, Avatar with a ChevronDown; radius-xl bar with a line border | as its parts |
| `Logo` | inline SVG mark and wordmark; `withWordmark` | none |
| `MediaFrame` | `next/image` in a rounded-lg frame, `object-cover`, set `aspect` | `selected` = shadow-glow-teal (studio thumbnails); hover lift when it is inside a button |
| `MediaPicker` *(client)* | a row of `MediaFrame`s acting as one choice (radio semantics) | selected and focus |
| `CornerFrame` | four 2 px ink corner brackets around its children (hero, studio panels), decorative (`aria-hidden`) | none |
| `Barcode` | decorative SVG bars from a fixed pattern; `orientation` horizontal or vertical | none |
| `GlowStreak` | a blurred diagonal teal stroke (`blur-glow`), decorative | none |
| `Divider` | a 1 px line-soft rule, horizontal or vertical | none |
| `cx.ts` | joins class names, ignoring false values | — |

### The `/design-system` page

On desktop it is a replica of the image: the `TopNav`, then the hero (a `CornerFrame`, the display title, the mono eyebrow, a faint ring circle, two `GlowStreak`s, the portrait in radius-xl, the index COMPONENTS, TOKENS, PATTERNS and GUIDELINES with a teal underline, and a vertical `Barcode`), then four rows of `Card`s laid out with the image's proportions: Palette (5/12) + Typography (7/12); Buttons, Pills, Form and Cards (four columns); Image styles, Navigation, Other elements and Spacing (four columns). Below the replica, an extra **States** card shows what the image cannot: disabled and loading buttons, an invalid input, a disabled checkbox, a pressed IconButton, `sm` buttons, a selected `MediaPicker`, and the Avatar fallback. Hover and focus are tested live.

**Phone layout (390 px), derived:**
- Header: the logo mark only (no wordmark), the credits pill and the avatar. The STUDIO and PRICING tabs move to a second row as two equal tabs. The bell stays.
- Hero: one column. The title is 48 px, then the eyebrow wraps, then the portrait at full width. The index list and the barcode are hidden. The corner brackets stay.
- Every card is full width, stacked in the same order. The Buttons card keeps its 2 columns, and the Pills, Nav, Other and Spacing cards keep their internal layout and wrap where needed.
- From 768 px there are 2 columns, and from 1280 px the full desktop grid.

### Placeholder photos (cropped from the design PNG, 1448 × 1086)

| File | Crop (left, top, width, height) |
|---|---|
| `public/design-system/hero-portrait.png` | 712, 124, 442, 244 |
| `public/design-system/avatar.png` | 1311, 30, 54, 54 |
| `public/design-system/perfume.png` | 56, 917, 128, 134 |
| `public/design-system/lily.png` | 196, 917, 107, 134 |
| `public/design-system/silk.png` | 315, 917, 94, 134 |

They are cut once with `sharp`, which is already in `node_modules` as a Next dependency, from a throwaway script in the session scratchpad. Only the PNGs are committed. Local files need no `next.config.ts` change.

## Cost

0 generations, and 0 Cloudinary credits.

## Steps

- [x] 1. Install `lucide-react@1.91.0` (exact) and add the `typecheck` script. (check: `npm ls lucide-react` shows 1.91.0)
- [x] 2. Tokens: rewrite `app/globals.css` with the `@theme` table above, and change `app/layout.tsx` to load Space Grotesk, Inter and Space Mono as variables, with the title "AdMuse". (check: `npm run build` passes)
- [x] 3. Crop the five photos into `public/design-system/`. (check: five files at the expected sizes)
- [x] 4. Primitives: `cx`, `Button`/`ButtonLink`, `IconButton`, `Tag`, `ChoiceGroup`, `Input`, `PasswordInput`, `Checkbox`. (check: lint and typecheck pass)
- [x] 5. Containers and navigation: `Card`, `ActionCard`, `NavMenu`/`NavItem`, `NavTab`, `CreditsPill`, `Avatar`, `Logo`, `TopNav`. (check: lint and typecheck pass)
- [x] 6. Media and decorations: `MediaFrame`, `MediaPicker`, `CornerFrame`, `Barcode`, `GlowStreak`, `Divider`. (check: lint and typecheck pass)
- [x] 7. The `/design-system` page with `_parts/` and the States card, guarded by `notFound()` in production. (check: in dev it renders; after `npm run build && npm start` it is a 404)
- [x] 8. Compare: screenshot at 1440 and 390, list the differences next to the design, fix them and repeat until only the accepted ones remain. (check: the final screenshots and the difference list in Result)
- [x] 9. Grep for raw values: no hex, `rgb(`, `px` font sizes or arbitrary radii outside `globals.css`. (check: the grep output is empty, except `app/page.tsx`, which is out of scope)

## Files

- Create: `components/ui/{cx.ts, button.tsx, icon-button.tsx, tag.tsx, choice-group.tsx, input.tsx, password-input.tsx, checkbox.tsx, card.tsx, action-card.tsx, nav-menu.tsx, nav-tab.tsx, credits-pill.tsx, avatar.tsx, logo.tsx, top-nav.tsx, media-frame.tsx, media-picker.tsx, corner-frame.tsx, barcode.tsx, glow-streak.tsx, divider.tsx}`, `app/design-system/page.tsx`, `app/design-system/_parts/{hero.tsx, palette.tsx, typography.tsx, spacing.tsx, states.tsx}`, `public/design-system/*.png` (5 files)
- Change: `app/globals.css`, `app/layout.tsx`, `package.json`, `package-lock.json`, `prompts/README.md`

## Acceptance criteria

- WHEN a developer opens `/design-system` in `npm run dev`, THE APP SHALL show every section of the design image, built only from `components/ui/` and tokens.
- WHEN the app runs a production build, THE APP SHALL answer `/design-system` with a 404.
- WHEN a component is hovered, pressed, focused with the keyboard or disabled, THE APP SHALL show the matching state from the table above.
- WHEN the page is 390 px wide, THE APP SHALL follow the phone layout above, with no horizontal scroll.
- WHEN anyone searches the code outside `app/globals.css`, THE APP SHALL contain no raw colors, fonts or radii (except the out-of-scope `app/page.tsx`).

## Verification

- `npm run lint`, `npm run typecheck` and `npm run build` pass, with the output shown.
- `npm start`, then `curl -s -o /dev/null -w "%{http_code}" localhost:3000/design-system` prints `404`.
- Screenshots of the dev page at 1440 × 1086 (full page) and 390 px wide, next to the design, with a written list of differences.
- Keyboard pass: Tab through the page, confirm a visible focus ring on every control, arrow keys change the ratio, and Space toggles the checkbox and the password eye.
- Principle check: change `--color-teal` once in `globals.css`, then confirm the checkbox, dot, glow and logo all change, then revert.
- Raw value grep: `rg -n "#[0-9a-fA-F]{3,8}\b|rgb\(|\[[0-9]+px\]" app components --glob '!app/globals.css' --glob '!app/page.tsx'` finds nothing.

## Risks and open questions

- Space Grotesk headings won't match the image's angular letters. This is accepted (user's choice), and it will be listed as a known difference.
- The cropped photos are low resolution (the portrait is 442 × 244), so they look soft at 2× density. They are for the dev page only, and real photos are needed before they appear anywhere else.
- When Clerk arrives, `proxy.ts` will sign-in gate `/design-system`. The auth plan should decide whether to add it to the allow list in dev.
- Headless Edge must be installed (it ships with Windows 11). If it is missing, stop and ask.

## Result

Shipped as planned: about 35 tokens in `app/globals.css`, 22 components in `components/ui/`, five cropped placeholder photos, and `/design-system`, which renders in dev and returns 404 after `next build`. Lint, typecheck, build, the raw-value grep and the production 404 all pass. The screenshots were taken with headless Edge (the phone view through a 390 px iframe, because the headless window has a minimum width).

How it differed from the plan, and why:

- **`cx` does not merge classes**, so a `className` can only add utilities. Passing `hidden` to a component that already had `inline-flex` lost to it, which showed the logo twice on the phone, and `px-3` fought `px-4` on tags. The fixes: wrap a component to hide it, add props for real variants (`MediaFrame radius`), and make conflicting base classes conditional. This rule is now in the comment on `cx.ts`.
- **Cards got `min-w-0`**, because button labels that don't wrap stretched the grid cells past 390 px.
- **Added tokens:** `--shadow-focus` (the input focus ring), `--text-display-sm` (the hero on phones), and `--text-specimen` and `--text-sample` (the "Aa" and the H1 sample as the design draws them).
- **Avatar** takes its size from `className` instead of a `size` prop, which removed an inline style.
- **The principle check** worked for every `teal` use (swatch, glows, AI dot, checkbox). The logo, the bolt icon and the hero underline use `teal-strong`, a separate token, so they did not move. The plan had wrongly said the logo would.
- **Spacing squares** are drawn at the image's scale (18 to 76 px), and the labels give the real 8 to 48 px values.

Differences from the image that remain (accepted):

1. The display type is Space Grotesk, rounder than the image's angular letters (the user's choice to follow the labels).
2. Space Mono labels are wider than the image's, so the two small tags use caption size to fit on one row.
3. The logo is a redraw, and the barcode pattern differs.
4. At 1440 px, "Create product ads with AI." wraps to two lines in the Cards card.
5. The hero hairline, ring and streak positions are approximations.
6. The 404 response still carries the page title metadata. This is harmless.

Not verified: the keyboard pass (Tab, arrow keys and Space), because the headless browser can't drive input. Do it by hand.

One-pass prompt: "Build plan 01's tokens and components with a cx that never overrides base classes, cards with min-w-0, screenshots through a 390 px iframe in headless Edge, and tokens for every size the dev page draws."

## What we learned

A design system is only a single source of truth when overriding it is impossible, not just discouraged. Resetting Tailwind's color and radius namespaces made stray values fail at build time, and the no-merge `cx` rule makes overrides visible as props instead of hidden class fights. Visual checks need a real phone width: a 390 px window in a headless browser can quietly render wider.
