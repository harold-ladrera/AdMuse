# 02 · Studio

Status: done

**Request:** "Build the studio from the attached design using only our design system components. Include the chat sidebar with New chat, a conversation with variations, the preview, resize and download, and how an ad looks while waiting, generating, done or failed. The design shows one page, so build the empty state with product upload and prompt box from the same components and show me what you chose. Use sample data through a small data layer for now so we can swap in the real database later without touching the components, and make it work on phones. @prompt-assets/admuse-studio.png"

## Goal

A user opens `/studio` and sees the AdMuse studio: the header, a chat list with New chat, and an empty state where they pick a product photo, choose how many variations they want and describe the ad. Opening a chat at `/studio/<chatId>` shows the conversation with its variations, a large preview of the chosen one, a resize preview (original, 1:1, 4:5) and a download. Each variation shows one of four states: waiting, generating, done or failed. All data comes from sample data behind `lib/data/studio.ts`, whose functions have the same shape the database will have, so the database plan replaces only that file's insides. It works at 390 px, 768 px and 1440 px.

## Out of scope

- Every write: sending a message, Generate, Edit, retry, rename and delete chat, saving the chosen variation, uploading to Cloudinary. The controls render as designed but are disabled, with one short line saying they arrive with the database (user's choice: read only).
- Auth. `lib/auth.ts` gets a stub `requireUserId()` that returns the sample user id. The auth plan replaces its body with Clerk.
- Real usage and plans. The credits pill reads sample usage, and nothing is gated by plan yet.
- Polling. The real studio polls a narrow route every 2 s. Sample states are static.
- The 16:9 size, because it is a paid generative fill (1 generation). It shows in the resize choice but disabled, with "1 credit" next to it.
- Headlines on the image. The sample preview has the headline baked into the cropped photo.
- `zod`. It is a new dependency, and the first real boundary (the database plan) adds it. Here the one input from the URL, `chatId`, is checked with a plain pattern.

## Decisions

- Photos: **cropped from the design PNG** into `public/studio-samples/` (user's choice). Exact for comparison, soft at 2× density. Marked as placeholders. The avatar reuses `public/design-system/avatar.png`.
- Writes: **read only** (user's choice). The data layer only has reads. No in-memory store, because it would act as a fake image provider.
- Routes: `/studio` is the empty state (a new chat), `/studio/[chatId]` is one chat, and `/` redirects to `/studio`, which replaces the starter page (plan 01 said this plan would).
- The chat list lives in `app/studio/layout.tsx`, so it stays put while chats change. It marks the open chat with `useSelectedLayoutSegment()` in a small client component, because a layout can't read its child's params.
- Selection, resize ratio, the phone view and the resize panel are client state in one `ChatWorkspace` component. The chosen variation starts from the sample's `selectedVariationId`, and saving it becomes a server action later (invariant 6 says it may change in place).
- Data is read inside `<Suspense>` with skeleton fallbacks, even though sample reads are instant, because the database will be dynamic. The `requireUserId()` stub calls `connection()` first, like real auth would read cookies, so the routes are dynamic now and the boundaries are exercised.
- Times are formatted on the server in UTC (`10:24` for today, `Dec 9` otherwise), after `connection()`, inside the Suspense boundary. The user's own time zone comes later.
- Credits pill: sample usage is Pro, 200 a month, 37 used, so it shows **163 CREDITS**. The design's 240 doesn't fit the plans in AGENTS.md.
- Download in sample mode is a plain `<a download>` of the chosen variation's sample file at its original size. Real crops come as signed URLs later, so the resize choice only changes the preview for now, and a caption says so.
- The design shows two yellow buttons (Generate and Download), one per panel. Followed as drawn.
- New pieces that are generic go in `components/ui/`, and studio compositions go in `components/studio/`. See the component table.
- A dev-only switch in the sample module, `SAMPLE_DELAY_MS` and `SAMPLE_FAIL=1` in `.env`, slows or breaks the sample reads so the loading and error states can be screenshotted. They are read only by `lib/data/sample/`, and named in `.env.example`.
- Screenshots: Playwright MCP if it connects, otherwise headless Edge with a 390 px iframe, like plan 01.

## Context

- Read: `AGENTS.md`, `package.json` (Next 16.5.1, React 19.3.1, Tailwind 4.3.3, lucide-react 1.91.0, `cacheComponents` and `partialPrefetching` on), `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `next.config.ts`, all of `components/ui/`, `app/design-system/page.tsx`, `prompts/01-design-system.md`, `prompts/TEMPLATE.md`.
- Docs: `node_modules/next/dist/docs/app/getting-started/caching.md` (Suspense around runtime data), `.../file-conventions/dynamic-routes.md` ("With Cache Components": params are runtime data without `generateStaticParams`, so read them inside Suspense), `.../file-conventions/loading.md`, `.../config/next-config-js/cacheComponents.md` (Activity keeps hidden routes mounted, so the drawer closes on navigation), `.../config/next-config-js/partialPrefetching.md`.
- Design studied: `prompt-assets/admuse-studio.png` (1448 × 1086).
- Builds on plan 01 (tokens and components).

## Design

- **Principle:** components depend on a data interface, not a data source. Pages call `lib/data/studio.ts`, which returns plain typed view models; components take those as props and never import the source, so swapping sample data for Postgres changes one file.
- **Data:** no tables and no migration. The interface (`lib/data/studio-types.ts`):
  ```ts
  type ImageRef = { src: string; alt: string; width: number; height: number };
  type Variation =
    | { id: string; status: "queued" | "running" }
    | { id: string; status: "succeeded"; image: ImageRef }
    | { id: string; status: "failed"; reason: string; refunded: boolean };
  type Message = { id: string; role: "user" | "assistant"; text: string; createdAt: string; variations: Variation[] };
  type ChatSummary = { id: string; title: string; thumbnail: ImageRef | null; updatedAt: string };
  type ChatDetail = ChatSummary & { messages: Message[]; selectedVariationId: string | null };
  type Usage = { plan: "free" | "pro"; used: number; limit: number; remaining: number };
  ```
  Functions in `lib/data/studio.ts`, each taking `userId` first: `listChats(userId)` (newest first), `getChat(userId, chatId)` (returns `null` when missing or not the user's), `getUsage(userId)`.
- **Flow:** `GET /studio/<chatId>` → layout: `requireUserId()` (stub: `connection()`, then the sample id) → `<Suspense>` header usage and chat list → page: `<Suspense>` → await params → check `chatId` pattern → `getChat(userId, chatId)` → `null` gives `notFound()` → render the workspace. No [transaction] and no [network call].
- **Invariants:** 1 (ownership): every sample row has a `userId`, every function filters by it, and another user's chat is a 404 like a missing one. 6: only the chosen variation and the ratio change, and only in client state. 9: `chatId` is checked against `^[a-z0-9-]{1,64}$` without zod (see Out of scope). The rest aren't touched: no credits, jobs or Cloudinary.
- **Failure modes:** a data read throws → `app/studio/error.tsx` shows "Couldn't load your studio" with a Try again button (`reset`). A missing or foreign chat → `app/studio/[chatId]/not-found.tsx` with a link to New chat. A sample image that fails to load shows the `MediaFrame`'s mist background and its alt text. A picked file that isn't JPG, PNG or WebP, or is over 10 MB → an inline error under the upload box, and nothing is kept.
- **Trade-offs:** chosen: async functions returning view models. Rejected: a repository interface with two implementations picked by an env flag. It would let both run side by side, but adds a layer the app never needs once the database exists. One file with the same signatures is simpler to replace.

### Layout (desktop, from the design at 1440 px)

- Page: cream, 24 px side padding (`px-6`), the `TopNav` (active `studio`) at the top, then 32 px gap, then three panels in a grid `xl:grid-cols-[308fr_575fr_490fr]` with 16 px gaps, filling the viewport height (`h-dvh` flex column, panels `min-h-0 flex-1`). The conversation scrolls inside its panel and the composer stays at its bottom.
- **Panel** (`StudioPanel`): surface fill, 1 px `line` border, `rounded-xl`, `shadow-card`, 24 px padding, with a `CornerFrame size="sm"` inset 12 px.
- **Chat list panel:** a full-width **New chat** button (ghost, mint fill, with a 1 px teal border, Plus, 48 px high); the mono label **RECENT**; a `Divider`; then the items. An item is 64 px square thumbnail (`MediaFrame`, `rounded-md`), the title (body, medium) and the time (mono caption, ink-muted) under it, and a bare 32 px Ellipsis button on the right (disabled, read only). Items are separated by dividers. The open item has a mint fill and `rounded-lg`, with `aria-current="page"`. A horizontal `Barcode` sits at the bottom left.
- **Conversation panel:** a `Tag` with a Zap icon, "AI product ad generator" (mint-soft fill, like the credits pill), at the top left. Messages are a list, 24 px apart. Each has a 40 px round avatar (user: mint with the User icon; assistant: surface with the logo mark), then a bubble: surface, 1 px `line-soft` border, `rounded-lg`, 20 × 14 px padding, body text, and the time bottom right in mono caption. Paragraph breaks in the text are kept. Variations sit under their message, aligned with the bubble, as a row of square tiles about 140 px with 16 px gaps. The chosen one has the teal glow.
- **Composer:** a 52 px pill with a 1 px ink border. A bare Plus button (attach) on the left, the text field ("Describe your next edit…", 500 characters at most), and a bare Send button on the right. Under it, a toolbar of small buttons: **Generate** (action, Sparkles), **Edit** (secondary, Pencil), **Resize** (secondary, Crop), **New chat** (secondary, Plus, a link to `/studio`). In sample mode Plus, Send, Generate and Edit are disabled, and a caption under the toolbar reads "Sample data. Sending and generating arrive with the database."
- **Preview panel:** the chosen variation large (`MediaFrame radius="lg"`, 4:5 when the ratio is "Original" and the source is 4:5-ish, otherwise the chosen ratio, `object-cover`), a vertical `Barcode` along its right edge, then the done variations as a `MediaPicker` (three tiles about 120 px, the chosen one glowing), then three buttons: **Edit** (secondary, disabled), **Resize** (secondary, toggles the resize row), **Download** (action). The resize row is a `ChoiceGroup`: Original, 1:1, 4:5, and 16:9 disabled with a "1 credit" tag, and a caption: "Preview only. Downloads stay at the original size for now."

### The four ad states (`VariationTile`, and the preview when nothing is done)

| State | Tile | Preview panel when the chat has no done variation |
|---|---|---|
| Waiting (`queued`) | mist fill, Clock icon, mono caption "Waiting" | "Waiting to start." |
| Generating (`running`) | mint-soft fill pulsing (`animate-pulse`, off under `motion-reduce`), a spinning LoaderCircle, "Generating" | "Generating your ad. This usually takes 20 to 40 seconds." with a spinner |
| Done (`succeeded`) | the image, selectable, teal glow when chosen | the image |
| Failed (`failed`) | surface fill, `line-soft` border, TriangleAlert in danger, "Failed", and "Credit refunded" when `refunded` | "This one didn't work. Your credit was refunded." and a disabled Try again |

Tiles that aren't done are not selectable. Each tile has an accessible name ("Variation 2, generating"), and the strip is an `aria-live="polite"` region so state changes are read once polling exists.

### Empty state (`/studio`), what I chose

Built from the same panels and components, so New chat looks like the start of a conversation rather than a separate page.

- **Chat list:** unchanged, with no open item.
- **Conversation panel**, top to bottom: the "AI product ad generator" tag; a heading in display H2, "Start with your product."; one body line in ink-muted, "Upload a photo, describe the ad, and get 2 to 4 variations to choose from."; then:
  1. **Upload box:** a `CornerFrame` area 200 px high on a mist fill, `rounded-lg`, with an Upload `IconButton`, "Upload product photo" and the caption "JPG, PNG or WebP, up to 10 MB". The whole box is a `<label>` for a hidden file input, and dropping a file on it works too. After a valid pick it shows the photo (`MediaFrame`, local object URL, never uploaded) with **Replace** (secondary sm) and a Trash `IconButton`. A wrong type or size shows a danger caption.
  2. **Variations:** a `ChoiceGroup` "2 / 3 / 4", default 2, with the caption "1 credit each".
  3. **Ideas:** three ghost sm buttons that fill the prompt: "Luxury studio shot", "Outdoor lifestyle", "Bold color pop".
  4. The **Composer** at the bottom (placeholder "Describe your ad…", with a counter "0 / 500"), and the toolbar with only **Generate**, disabled with the same sample-data caption.
- **Preview panel:** a 4:5 mist frame with ImageIcon and "Your ad shows here", the caption "Pick a variation to preview, resize and download.", and the three buttons disabled.

### Phone and tablet (derived)

- **Below 768 px:** the header is plan 01's phone header. Under it, a bar with a Chats `IconButton` (PanelLeft) that opens the chat list in a drawer, the chat title (truncated), and a `ChoiceGroup` **Chat / Preview** that switches which panel shows. Picking a variation or pressing Resize in the toolbar switches to Preview. Panels lose their fixed height and the page scrolls; the composer is `sticky bottom-0` in the Chat view. Variation tiles are a 3-column grid. Preview buttons share the row equally. On `/studio` the Chat / Preview switch is hidden and only the conversation panel shows.
- **768 to 1279 px:** the same drawer for chats, and Chat and Preview side by side (`md:grid-cols-[1fr_1fr]`).
- **1280 px and up:** the three panels as designed.
- The drawer (`Sheet`) is a native `<dialog>` from the left, 320 px wide on phones up to 85 % width, closed with Esc, its close button or a click on the backdrop, and closed on every navigation (Activity keeps routes mounted).

### Loading, empty and error states

- Loading: `ChatListSkeleton` (five rows of `Skeleton` blocks), `WorkspaceSkeleton` (three message bars and a 4:5 block), and a `Skeleton` pill in place of the credits.
- Empty chat list: "No chats yet." and "Start one with New chat." in ink-muted.
- Error: `app/studio/error.tsx` as above. Not found: as above.

### Components

| Where | Component | Built from | Notes |
|---|---|---|---|
| `ui/` new | `Skeleton` | tokens | `bg-mist animate-pulse`, size and radius by props (`radius: "md" \| "lg" \| "full"`), `motion-reduce:animate-none` |
| `ui/` new | `Sheet` *(client)* | native `<dialog>` | `open`, `onClose`, `label`, side `left` |
| `ui/` change | `IconButton` | — | add `appearance: "outlined" \| "bare"` (bare = no border or shadow, hover mint-soft) and `size: "md" \| "sm"` (44 or 32 px) |
| `ui/` change | `Input` | — | add a `leading` slot (a node, like `trailing`) for the composer's attach button |
| `studio/` | `StudioShell`, `StudioPanel` | `CornerFrame`, tokens | the grid, panels, phone bar and drawer |
| `studio/` | `ChatList` *(client, for the active item)*, `ChatListItem`, `NewChatButton` | `ButtonLink`, `MediaFrame`, `Divider`, `IconButton`, `Barcode` | |
| `studio/` | `Message`, `MessageAvatar` | `Avatar`, `Logo` | |
| `studio/` | `VariationTile`, `VariationStrip` | `MediaFrame` | the four states |
| `studio/` | `Composer`, `ChatToolbar` | `Input`, `IconButton`, `Button`, `ButtonLink` | |
| `studio/` | `PreviewPanel`, `ResizeChoice` | `MediaFrame`, `MediaPicker`, `ChoiceGroup`, `Button`, `Tag`, `Barcode` | |
| `studio/` | `ChatWorkspace` *(client)* | the above | holds chosen variation, ratio, phone view, resize open |
| `studio/` | `EmptyStudio` *(client)*, `UploadBox` *(client)* | `CornerFrame`, `IconButton`, `MediaFrame`, `ChoiceGroup`, `Button`, `Composer` | |
| `studio/` | `ChatListSkeleton`, `WorkspaceSkeleton` | `Skeleton` | |

Proposed tokens: none expected. Any size the build needs that has no token is added to `globals.css` and listed in Result.

### Sample data (`lib/data/sample/studio.ts`)

User `sample-user`, plus one chat owned by `other-user` (id `chat-private`) to prove ownership.

| Chat | Thumbnail | Messages and variation states |
|---|---|---|
| `perfume-campaign` "Perfume Campaign", today 10:25 | chat-perfume | the four messages in the design, word for word; the last has 3 done variations (var-1, 2, 3); var-1 chosen |
| `sneaker-launch` "Sneaker Launch", Dec 9 | chat-sneaker | prompt, then "On it. Here are 2 concepts." with 2 generating |
| `headphone-ad` "Headphone Ad", Dec 8 | chat-headphones | prompt, then 3 waiting |
| `skincare-product` "Skincare Product", Dec 7 | chat-skincare | prompt, then 2 failed (refunded) |
| `coffee-brand` "Coffee Brand", Dec 5 | chat-coffee | prompt, then 1 generating and 1 failed (refunded), a mixed message |

The design's messages: user "Create a luxury perfume campaign for our new fragrance." (10:24); assistant "Got it. I'll generate a high-end product ad with a refined, editorial look.\n\nPrefer any specific style or mood?" (10:24); user "Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline." (10:25); assistant "Perfect. Here are 3 ad concepts for your perfume." (10:25). Dates are fixed in December 2026.

### Placeholder photos (cropped from `admuse-studio.png`, 1448 × 1086, checked in a test crop)

| File in `public/studio-samples/` | left, top, width, height |
|---|---|
| `preview.png` (variation 1, large) | 964, 189, 426, 576 |
| `var-1.png` | 424, 718, 132, 134 |
| `var-2.png` | 579, 712, 131, 144 |
| `var-3.png` | 731, 712, 131, 144 |
| `chat-perfume.png` | 44, 343, 62, 62 |
| `chat-sneaker.png` | 44, 433, 62, 62 |
| `chat-headphones.png` | 44, 524, 62, 62 |
| `chat-skincare.png` | 44, 614, 62, 62 |
| `chat-coffee.png` | 44, 708, 62, 62 |

Variation 1 previews with `preview.png`. Variations 2 and 3 have only their small crops, so their large preview is blurry. That is accepted for sample data.

## Cost

0 generations and 0 Cloudinary credits. Nothing calls Cloudinary.

## Steps

- [x] 1. Crop the nine photos into `public/studio-samples/` with `sharp` from a scratchpad script. (check: nine files at the sizes above)
- [x] 2. Data layer: `lib/data/studio-types.ts`, `lib/data/sample/studio.ts` (with `SAMPLE_DELAY_MS` and `SAMPLE_FAIL`), `lib/data/studio.ts`, the `lib/auth.ts` stub, and `.env.example`. (check: typecheck passes; nothing outside `lib/data/` imports `lib/data/sample`)
- [x] 3. UI additions: `Skeleton`, `Sheet`, `IconButton` appearance and size, `Input` leading slot; add them to the design system page's States card. (check: lint and typecheck; `/design-system` still renders)
- [x] 4. Shell: `app/studio/layout.tsx` with header usage, chat list, drawer, skeletons, empty list, `error.tsx`; `/` redirects to `/studio`. (check: `/studio` renders the list; `SAMPLE_DELAY_MS=3000` shows skeletons; `SAMPLE_FAIL=1` shows the error)
- [x] 5. Chat page: messages, the four tile states, composer and toolbar, `not-found.tsx`. (check: each sample chat shows its state; `/studio/chat-private` and `/studio/nope` are 404s)
- [x] 6. Preview: shared selection, resize choice, download. (check: picking var-2 in either strip moves the glow in both and changes the preview; Download saves the file)
- [x] 7. Empty state on `/studio`: upload box with validation, variations, ideas, composer. (check: a JPG shows, a 12 MB file or a GIF shows the error)
- [x] 8. Phone and tablet: phone bar, drawer, Chat / Preview switch, sticky composer. (check: no horizontal scroll at 390 px)
- [x] 9. Compare: screenshots at 1440 and 390 for `/studio/perfume-campaign`, `/studio`, and one of each state, next to the design; fix and repeat until only accepted differences remain. (check: the screenshots and the difference list in Result)
- [x] 10. Raw-value grep, lint, typecheck, build. (check: all pass)

## Files

- Create: `app/studio/{layout.tsx, page.tsx, error.tsx}`, `app/studio/[chatId]/{page.tsx, not-found.tsx}`, `components/ui/{skeleton.tsx, sheet.tsx}`, `components/studio/*.tsx` (per the table), `lib/data/{studio.ts, studio-types.ts}`, `lib/data/sample/studio.ts`, `lib/auth.ts`, `.env.example`, `public/studio-samples/*.png` (9)
- Change: `app/page.tsx` (redirect), `components/ui/{icon-button.tsx, input.tsx}`, `app/design-system/_parts/states.tsx`, `prompts/README.md`

## Acceptance criteria

- WHEN a user opens `/studio/perfume-campaign` at 1440 px, THE APP SHALL match the design's layout, spacing, colors, type, radii, icons and copy, apart from the listed differences.
- WHEN a user picks a done variation in the conversation or the preview, THE APP SHALL show it large and mark it chosen in both strips.
- WHEN a user picks 1:1 or 4:5, THE APP SHALL crop the preview to that ratio; 16:9 SHALL be disabled with its 1 credit cost shown.
- WHEN a variation is waiting, generating or failed, THE APP SHALL show that state's tile and never let it be chosen.
- WHEN a user opens a chat id that is missing or owned by someone else, THE APP SHALL answer with the same 404.
- WHEN a user picks a file that isn't JPG, PNG or WebP, or is over 10 MB, THE APP SHALL show an error and keep nothing.
- WHEN the page is 390 px wide, THE APP SHALL follow the phone layout with no horizontal scroll, and the chat list SHALL open in a drawer.
- WHEN the data source changes, THE APP SHALL need changes only in `lib/data/studio.ts`.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, with output.
- Screenshots at 1440 and 390 of `/studio/perfume-campaign`, `/studio`, `/studio/sneaker-launch`, `/studio/headphone-ad`, `/studio/skincare-product`, plus the drawer open at 390, next to the design, with a written difference list.
- Loading and error: screenshots with `SAMPLE_DELAY_MS=3000` and with `SAMPLE_FAIL=1`.
- Ownership: `curl -s -o /dev/null -w "%{http_code}"` for `/studio/chat-private` and `/studio/does-not-exist` both print `404` (dev server).
- Principle check (the swap): `rg "lib/data/sample" app components` finds nothing, and `rg "from \"@/lib/data" components` finds only type imports. Then change one sample chat title in `lib/data/sample/studio.ts` and see it change in the list, header bar and page with no component edit, and revert.
- Raw-value grep: `rg -n "#[0-9a-fA-F]{3,8}\b|rgb\(|\[[0-9]+px\]" app components --glob '!app/globals.css'` finds nothing.
- Keyboard: Tab through the studio; the drawer traps focus and Esc closes it; arrow keys move through the variation picker and the ratio choice. (By hand if the browser tool can't drive keys.)

## Risks and open questions

- The `requireUserId()` stub returns a fixed id in every environment. The studio shows only public placeholder data, so nothing leaks, but the auth plan must replace it before any real data exists.
- `chatId` is checked without zod. When the database plan adds zod, this check moves to it.
- Large previews of variations 2 and 3 are blurry (small crops).
- Next.js keeps hidden routes mounted (Activity), so client state such as the chosen variation survives going back to a chat. That is wanted here; the drawer is closed on every navigation so it never reappears open.
- The design's panel heights assume a 1086 px tall window. Shorter windows scroll inside the conversation panel; the preview panel may also need to scroll below about 900 px.

## Result

Shipped as planned: `/studio` (the new-chat empty state), `/studio/[chatId]` with the conversation, all four variation states, the preview, the resize choice and download, the chat list in a panel on desktop and in a drawer below 1280 px, and a Chat / Preview switch on phones. Data comes from `lib/data/studio.ts` over sample data. Lint, typecheck and build pass. Built from `components/ui/` plus 15 studio compositions, with no new tokens and no new dependencies.

How it differed from the plan, and why:

- **404 status.** Missing and foreign chats render the same not-found UI with `noindex`, but the HTTP status is **200**, not 404. Under Cache Components the shell is sent before the page's `notFound()` runs (documented in `file-conventions/loading.md`, "Status codes"). Invariant 1 still holds: both look identical, and the foreign chat's title never appears in the response. A real 404 would need a lookup in `proxy.ts`.
- **`/` redirect** moved from `app/page.tsx` to `redirects()` in `next.config.ts`. A page that only calls `redirect()` logged "Could not validate `instant`" in dev.
- **Errors in the layout.** `app/studio/error.tsx` can't catch errors in its own layout (the header and chat list), so `app/error.tsx` was added as well. Both use `LoadError`.
- **Extra component changes:** `Button` size `lg` (the 48 px New chat), `MediaFrame` radius `md` and an `aspectRatio` prop, `Tag` variant `accent`, `ChoiceGroup` per-option `disabled` and `note`, and `TopNav` `credits: null` for loading. Also `lib/format.ts` for UTC times.
- **Panels** use `pb-10` so the bottom corner brackets stay clear of content, and `px-4` on phones so the bubbles don't wrap after three words.
- **Preview buttons** wrap and grow (`flex-wrap *:flex-1`), because three medium buttons don't fit in a tablet column.

Differences from the design that remain (accepted):

1. Variation 1's thumbnail is a center crop of the large image, so it shows the headline's edge. Real thumbnails will use Cloudinary's automatic crop.
2. Generate, Edit, attach, send and the chat Ellipsis are disabled (50 % opacity), because the studio is read only.
3. The credits pill shows 163, not 240 (sample Pro usage).
4. Message text wraps slightly differently, and the empty space between the variations and the composer is taller.
5. The large previews of perfume variations 2 and 3 are soft (small crops).

Follow-up: the user supplied sample photos. The product shots and the five 4:5 ads in `public/studio-samples/` replace the design crops, except perfume variations 2 and 3. The skincare thumbnail is a square crop of its ad, because there was no plain product shot. Sneaker, Headphone, Skincare and Coffee now have a finished first round, then a refinement that is generating, waiting, failed, or mixed. So the large "Generating", "Waiting" and "Failed" preview placeholders no longer show in sample chats.

Checked: screenshots at 1440 (perfume, every state, empty, loading, error, resize open) and at 390 and 820 through Edge's DevTools protocol with device emulation. Page width is exactly 390 at 390 px. Picking a variation switches the phone to Preview. The drawer moves focus to Close, and Esc closes it. Arrow keys move through the variation and ratio radios, skipping the disabled 16:9. The swap check changed one sample title, and it showed in the list and on the page with no component edit.

Not verified: a page-level error while the layout is fine (`SAMPLE_FAIL` breaks both), and real drag and drop (the code path is shared with the file picker).

One-pass prompt: "Build plan 02 with the home redirect in next.config, an app/error.tsx for layout errors, accept a streamed 200 for not-found, panels padded clear of their corner brackets, and phone checks through Edge DevTools device emulation."

## What we learned

A data layer that returns plain view models makes the UI provably independent of its source: the swap check is one grep plus one edit. With streaming, "not found" becomes a page state rather than a status code, so an ownership invariant should be stated in terms of what the response reveals, not the HTTP status.
