# 09 · Headline, sizes and download

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Add a headline, resize and download to the preview using the cloudinary skills. Draw the headline on the image with a text overlay instead of saving a new file, make 4 by 5 a smart crop, and make 16 by 9 a generative fill that runs once and is reused after that. Give downloads a readable file name."

## Goal

In the preview, a signed in user puts a headline on the chosen ad, picks Original, 1:1, 4:5 or 16:9, and downloads exactly what they see, in a file named like `admuse-rose-perfume-v3-16x9.png`. The headline can be changed or removed at any time. The 16:9 image is made by AI once per ad and is there at once from then on.

## Out of scope

- Charging and limits, including the Pro `hd_download` (billing plan). A fill records `cost` 1 and `used` doesn't move. Everyone downloads at full size.
- Headline fonts, colors, sizes, free placement, and more than one headline.
- Making a different 16:9 image when the first one worked, guiding the fill with words, and editing the wide image.
- Remembering the chosen size after a reload. It stays browser state, as today.

## Decisions

Asked:

- Decision: 16:9 is a size of its ad, not a version, because a size isn't a change. It shares the ad's headline, gets no version number, and can't be chosen, edited or given its own headline.
- Decision: the headline is bold Space Grotesk in white with a soft dark shadow, because it fits the brand and needs no migration. It is weaker on very pale ads.
- Decision: the sizes stay Original, 1:1, 4:5 and 16:9. Every ad made today is 1024 × 1280, so 4:5 looks the same as Original until ads have other shapes.

Defaults picked:

- **1:1 is a smart crop too**, with the same code as 4:5. Today the browser crops the preview to the center.
- **Choosing 16:9 spends nothing.** The sizes are radios, and an arrow key must not start paid work. If there is no wide image yet, the frame offers an "Extend to 16:9" button with "Uses 1 generation".
- **The crop comes first, then the headline**, so no size ever cuts the text. Text size and margins follow the size of the output.
- **The preview shows Cloudinary's image, after Save**, not a browser imitation while typing, so preview and download can't differ.
- **Headline text:** 1 to 80 characters on one line. Emoji and scripts the font can't draw are refused with a sentence, because Cloudinary fails the whole image on them. Saving an empty field removes the headline.
- **Small tiles stay without the headline.** At 130 px it can't be read.
- **Download:** PNG at full size. The name is `admuse-<chat title>-v<version>` plus `-1x1`, `-4x5` or `-16x9`, in lower case ASCII with hyphens and at most 40 characters of title. A title with no usable letters becomes `ad`.
- **The chat records the fill**, as the data model says: "Resize to 16:9" and the reply "Here's your ad in 16:9." with its tile. Picking that tile opens its ad at 16:9.
- **One job at a time per chat** also covers the fill.

## Context

- Read: the contract, `docs/data-model.md`, plans 02, 06 and 07, `lib/{cloudinary,jobs,actions,data}/*`, `app/studio/actions.ts`, the variations route, `components/studio/*`, `components/ui/{choice-group,input,media-frame}.tsx`, `scripts/check-{jobs,effects}.ts`, and the SDK's `lib/utils/index.js`.
- Skills: `cloudinary-transformations`, `cloudinary-docs`, `cloudinary-next`. Load `prisma-8` before step 3. `next-cloudinary` isn't installed and isn't needed, because `CldImage` makes unsigned URLs, which the account blocks.
- Docs, under cloudinary.com/documentation/: `image_text_layers`, `image_text_layer_fonts`, `generative_fill`, `transformation_reference_fl_flag_attachment`, `transformation_counts`.
- API facts:
  - `c_pad,ar_16:9,b_gen_fill` counts 50 transformations, about 0.05 account credits. It needs an image without transparency. As an incoming transformation it may answer 420 `pending`, which `effects.ts` already treats as unknown.
  - Docs say a blurred fill probably means the built in content check found something. There is no error for it.
  - `l_text:Space Grotesk@google_<size>_700:<text>` uses a Google font, and the weight must be a number. A width with `c_fit` breaks lines.
  - Docs advise encoding the whole text twice. The SDK only does that for commas and slashes: it sends `%` as `%25`, and leaves `$(name)` able to act as a variable. So we encode it ourselves.
  - `fl_attachment:<name>` takes the name without an extension. With `f_auto` the file type would depend on the browser, so downloads name PNG.
- Already there: `Asset.headline` and `headlinePosition` with their checks, the `fill` action, and the unique index `generation_one_live_fill`. `startJob` throws on `fill`. The migration status is clean.
- Account: 2.09 of 25 credits used, and 46 of 50 Image Generation credits used.

## Design

- **Principle:** derive what is cheap and store what is expensive. A crop or a headline is only a signed URL, and the fill is a job whose image is kept.
- **Data:** no schema change and no migration. A fill's `Asset` has `parentId` = its ad and an empty headline. What makes it a size and not a version is its job's `action`. `docs/data-model.md` gets that rule.
- **URLs (`lib/cloudinary/urls.ts`):** one function builds an ad's URL from its image, size, headline and purpose:
  1. the crop: none for Original and for the stored wide image, or `c_fill,g_auto` at the exact pixels for 1:1 and 4:5
  2. the headline: text layer, shadow, `fl_layer_apply` at the top, middle or bottom
  3. preview: `c_limit,w_1280`, `q_auto`, `f_auto`. Download: `fl_attachment:<name>` and PNG.
- **Flow (headline):** `saveHeadline({ chatId, adId, text, position })`. Session, then zod and the character check, then one conditional update on the ad (this workspace, this chat not deleted, generated, not a fill). [transaction] Then `refresh()`, and the page gets new signed URLs. No call to Cloudinary.
- **Flow (first 16:9):** `extendAd({ chatId, requestId, adId })`.
  1. Session, then zod.
  2. Lock the chat. A repeat of the request, or a fill of this ad that hasn't failed, returns ok with no new job. Otherwise refuse if the chat has a live job, then add the message pair and 1 queued `fill` job. [transaction]
  3. `after()` runs the job: claim [transaction], then one signed upload of the ad's stored pixels, without the headline, to `generations/<generationId>` with the fill as its incoming transformation. [network call] Read the result [network call], then complete [transaction].
- **Flow (16:9 again):** the wide image is found by its parent and shown. Nothing runs.
- **Completing a fill** adds the Asset but never moves `Chat.selectedAssetId` and copies no headline.
- **Reading:** a `Variation` gets `wideOf`, the ad it extends, or null. The browser finds an ad's wide image by that field, so today's polling per message also covers the fill. A wide image's URLs use its ad's headline and version number.
- **Keeping sizes out of versions:** `findVersions`, `findAd` (edit, choose, headline, extend) and the preview strip leave fills out.
- **Invariants:**
  - 1: every read and write filters by the open `workspaceId`, and a foreign, deleted, missing, uploaded or wide image gives the same answer.
  - 2: no credits move. Billing adds the charge to the same transaction as the other jobs.
  - 3: key `<requestId>:1`. On top, the unique index allows one live fill per ad, and 23505 is read as "already there".
  - 4, 5, 8, 10: the same job code as Background and Remove.
  - 6: only the headline and its position change in place.
  - 7: this is the invariant the plan builds.
  - 9: zod on both actions.
- **Failure modes:**
  - The server dies during a fill: recovery finds the image by its public id, or fails the job after 100 s.
  - The fill fails: the frame says so and offers Try again, which uses the existing retry.
  - Two teammates extend the same ad at once: the lock makes the second one find the first one's job.
  - An old failed fill is retried after a newer one worked: the index refuses, and the retry answers ok with no job.
  - A headline Cloudinary can't draw: refused before saving, because a saved one would break every URL of that ad.
  - Two people save a headline at once: the last one wins.
  - The user edits while viewing 16:9: the edit starts from the ad, and the new version has no wide image yet.
- **Trade-offs:** a stored fill, against `b_gen_fill` in the delivery URL. Cloudinary would cache that, but each headline, width and file type is another URL, and each could run and bill the AI again. It would also be a different picture if the cache were lost. The cost of storing is one more job type.

### What the user sees

Existing components and tokens only. No new tokens and no design image.

- **Buttons under the preview:** Edit, Headline (icon `Type`), Resize, Download. Two per row at 390 px. Headline and Resize open a row above the strip, one at a time.
- **Headline row:** an `Input` labeled "Headline" with a counter near 80, a `ChoiceGroup` for Top, Middle and Bottom (Top first), and Save. Remove shows once there is a headline. Picking another ad loads that ad's headline.
- **Size row:** as today, without the "Preview only" caption. 16:9 is enabled, with the note "1 generation" until the wide image exists.
- **16:9 frame, not made yet:** a 16:9 `bg-mist` frame with "Extend this ad to 16:9", "AI fills in the sides. Uses 1 generation, once for this ad." and the action button "Extend to 16:9". While a job runs in the chat, the button is disabled.
- **16:9 while running:** the same frame with the spinner and "Extending your ad." **Failed:** the reason and Try again.
- **Download** is disabled while the chosen size has no image.
- **Version line** adds the size: "Version 3 · 16:9 · from version 1".
- **Phones:** same order, full width.

## Cost

A fill is 1 generation, once per ad. Headline, crops and downloads are 0. The tests spend at most:

- **Fills:** 4 calls, about 0.2 account credits.
- **Headlines, crops and downloads:** about 60 derived images, about 0.06 account credits.
- **Image Generation credits:** 0. Source ads are `public/studio-samples` uploads and existing dev ads.

Stop and ask before going over.

## Steps

- [x] 1. URL builder, headline rules and file names, with `npm run check:formats`. Without `--yes` it checks encoding, cleaning and names for free. With `-- --yes` it uploads one sample ad and fetches real headlines, crops and downloads. (check: sizes are exact, `50% off, today/now`, `$(w)`, `%2C`, accents and an 80 character text draw as typed and stay inside the image, the download header has the right name, and an unsigned or altered URL is refused. Write down which scripts draw, and allow only those) Result: the font needs `%40` for its `@` and the text needs `~` encoded, or Cloudinary answers 401. `fl_text_no_trim` keeps the shadow whole. A word wider than its box is cut, so the text size follows the longest word. Latin letters and common signs draw, and nothing else is allowed.
- [x] 2. The fill in `lib/cloudinary/effects.ts` and `lib/actions/`. (check: 1 real fill from a private ad is 2276 × 1280 or within 1 px, private, in `generations`, with the product unchanged. Write down the seconds) Result: 9 s, 2492 × 1402 from a 1122 × 1402 ad, private, product and label unchanged.
- [x] 3. `queueFill`, `saveHeadline`, `completeJob`, `findAd`, the retry and the versions. (check: the new `check:jobs` cases pass)
- [x] 4. The actions `saveHeadline` and `extendAd`. (check: `npm run check:auth` finds both)
- [x] 5. `studio.ts`, the types and the polling schema. (check: a chat with a fill reads back with the same version numbers as before)
- [x] 6. The preview: headline row, size row, 16:9 states, download. (check: browser at 1440 and 390 px, no fills made)
- [x] 7. End to end in the browser: headline, each size, one real fill, reload, change the headline, download all four. (check: one `fill` row, and four files with the right names and sizes)
- [x] 8. Verification, then close out.

## Files

- Create: `lib/headline.ts` (text rules, shared with the browser), `lib/cloudinary/ad-urls.ts` if `urls.ts` gets crowded, `components/studio/headline-form.tsx`, `scripts/check-formats.ts`
- Change: `lib/cloudinary/{urls,effects}.ts`, `lib/actions/{edits,start}.ts`, `lib/data/{generations,studio,studio-types}.ts`, `app/studio/actions.ts`, `components/studio/{chat-workspace,preview-panel,variation-strip}.tsx` and `use-live-variations.ts`, `scripts/check-jobs.ts`, `package.json` (1 script), `docs/data-model.md` (a fill is a size, not a version), `prompts/README.md`, and `AGENTS.md` at close-out (asking first)

## Acceptance criteria

- WHEN a user saves a headline THE APP SHALL show it in the preview in every size and store no new image.
- WHEN a user removes the headline THE APP SHALL show the ad as it was.
- WHEN a user picks 1:1 or 4:5 THE APP SHALL show a smart crop with the headline whole.
- WHEN a user extends an ad to 16:9 THE APP SHALL run one fill, and every later view, headline change and download SHALL reuse its image.
- WHEN a user only selects 16:9 THE APP SHALL start nothing.
- WHEN two people extend the same ad at once THE APP SHALL make one job.
- WHEN a fill finishes THE APP SHALL keep the chosen ad and every version number as they were.
- WHEN a fill fails THE APP SHALL say why and offer Try again.
- WHEN a user downloads THE APP SHALL give a PNG that matches the preview, named after the chat, version and size.
- WHEN the ad is missing, deleted, a product photo, a wide image or in another workspace THE APP SHALL answer the same way and change nothing.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, `npm run check:uploads`, `npm run check:formats -- --yes`, and `npx prisma migration status`.
- `npm run check:jobs`, 0 images, with new cases:
  - **the principle:** the same ad extended twice at once, by two teammates with different request ids, makes 1 job, and again after it succeeded makes none
  - a failed fill can be retried, and a retry after a newer fill worked adds nothing
  - a finished fill leaves the chosen ad and the version numbers alone
  - a fill can't be edited, chosen, extended or given a headline
  - another workspace, another chat and a product photo are all refused for both actions
  - an edit of an ad with a headline still copies it
- Cloudinary: the wide image is `authenticated` with no public copy, and changing the headline adds no asset.
- Screenshots at 1440 and 390 px: headline at each position, each size, 16:9 before, during, done and failed.

## Risks and open questions

- The shadow on a text layer and the `@google` font are documented but untried on this account. If Space Grotesk doesn't draw, stop and ask about another font.
- White text may be hard to read on very pale ads. Step 1 looks at one.
- A fill invents the sides. It can repeat props or leave a seam, and there is no second try once it worked.
- A fill blurred by the content check looks like a success to the app.
- A long single word may run past the edge. Step 1 finds out, and the fix is a smaller text size.

## Result

Shipped as planned: a headline, the sizes Original, 1:1, 4:5 and 16:9, and downloads that match the preview with a readable name. The 16:9 fill runs once per ad.

How the build differed from the plan, and why:

- The `@` in `Space Grotesk@google` and a `~` in the text must be percent encoded. Cloudinary encodes them before it checks the signature and the SDK doesn't, so the link answered 401.
- The text size also follows the longest word, because Cloudinary cuts a word that is wider than its box.
- `fl_text_no_trim` was needed, or the shadow ended in a hard edge.
- The URL builder is its own file, `lib/cloudinary/ad-urls.ts`. `signedDownloadUrl` is gone.
- The preview falls back to Original when the chosen ad changes to one without a wide image, so the offer never hides a new version.

Verified: `check:formats -- --yes --fill`, `check:jobs` (69 checks, 18 of them new), `check:uploads`, `check:auth` (9 entry points), lint, typecheck, build and migration status. In the browser as the Clerk test user at 1440 and 390 px: a double clicked Extend made one job in 8.5 s, a reload reused it, a new headline reached the wide image with no new asset, and the four downloads had the right names and sizes. The failed state, removing a headline and white text on plain cream were looked at too. Test data was removed.

Spent: 2 of the 4 planned fills and 0 Image Generation credits. The account went from 2.09 to 2.37 credits, 0.28 against the 0.26 planned, because the headline checks ran several times while fixing the text (about 165 small derived images, not 60).

Not verified: a fill that Cloudinary's content check blurs, a 420 answer, and Try again on a failed fill with a real image (the job itself is covered by `check:jobs`).

One prompt that would have produced this in one pass: "Build plan 09, percent encode the @ and ~ in text layers, and size the headline by its longest word."

## What we learned

Ask what each result costs to make again. A crop or a headline is almost free, so it lives in a link and can change forever. An AI image is slow, paid and never the same twice, so it is made once, stored, and guarded by a unique index rather than by a careful button.
