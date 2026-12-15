# 07 · Edit ads

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Make the Edit, Background and Remove pills work on the selected ad using the cloudinary skills. Every edit saves a new version linked to the one it came from, so the user can go back to any version and keep editing from there."

## Goal

A signed in user picks any finished ad in a chat, presses Edit, Background or Remove, and says what to change. AdMuse makes one new version and keeps the old one. Every version shows which one it came from. The user can go back to any of them, and the next edit starts there.

## Out of scope

- Charging and the monthly limit (billing plan). Each job records `cost` 1, and `used` doesn't move.
- Headlines and the 16 by 9 fill. If a version has a headline it is copied, as the data model says.
- Painting a mask, undo, deleting a version, a tree diagram, and editing the product photo.
- More than one job at a time in a chat.

## Decisions

Asked:

- Decision: Background uses `e_gen_background_replace` and Remove uses `e_gen_remove`, because they aim to change only that part of the ad, and they use the account quota (0.5 of 25 used) and not the Image Generation credits (40 of 50 used).
- Decision: Edit uses `gpt-image-2.5-flare-edit`, the model that makes the ads, because its price and speed are known.
- Decision: the pills switch the message box. No pill means new ads, as today.
- Decision: picking a version saves it. A finished edit becomes the chosen ad only if its source is still the chosen one. This changes one rule in `docs/data-model.md`.

Defaults picked:

- **Prompt length:** Edit 500 characters, Background and Remove 200, because those effects want a short description.
- **Text in the chat:** Edit shows the user's words. The others show "Background: marble table" and "Remove: the flowers", so the history reads well. `Generation.prompt` stores only the user's words.
- **Replies:** "Here's your edited version.", "Here's your ad with a new background." and "Here's your ad without it." Like today's line, they show above the waiting tile.
- **A prompt is required** for all three.
- **Version numbers** are counted when reading: the chat's finished ads, oldest first. They are not stored.
- **Pills turn off** (back to new ads) after a successful send, so the next message isn't an edit by surprise.
- **Remove that finds nothing** fails with its own sentence, if Cloudinary reports it. `failureCode` is plain text, so `not_found` needs no migration.

## Context

- Read: the contract, `docs/data-model.md`, plans 02 and 06, `lib/cloudinary/*`, `lib/jobs/*`, `lib/data/*`, `app/studio/*`, the variations route, `components/studio/*`, `scripts/check-{jobs,provider}.ts`.
- Skills: `cloudinary-docs`, `cloudinary-transformations`. Load `cloudinary-upload` and `prisma-8` before building.
- Docs, under cloudinary.com/documentation/: `image_generation_addon`, `schemas/media-generation-api/schema.yml`, `generative_remove`, `generative_replace`, `generative_background_replace`, `eager_and_incoming_transformations`, `transformation_counts`.
- API facts:
  - `e_gen_remove:prompt_<text>` counts 50 transformations and `e_gen_background_replace:prompt_<text>` 230, plus 1 each. The usage report shows 292 transformations as 0.29 credits, so that is about 0.05 and 0.23 credits.
  - An upload can take our own signed URL as its file and apply the effect before storing (an incoming transformation). The result is a new asset with the public id, type and folder we choose, so it is private from the start.
  - Docs say an incoming generative effect may first answer 420 with status `pending`. For `gen_replace` a missing object gives a 400, `Could not find "lion" in the image`. For `gen_remove` that isn't documented.
- Already there: `Asset.parentId`, the `edit`, `background` and `remove` actions, and `sourceAssetId`. Nothing fills `parentId` yet. The migration status is clean.

## Design

- **Principle:** versions are immutable and point at their parent, so going back is only choosing another row, and no edit can damage an earlier one.
- **Data:** no schema change and no migration. `Asset.parentId` gets filled for the three new actions.
- **Flow (send):** `editAd({ chatId, requestId, sourceId, action, prompt })`. `sourceId` is the selected variation's id, which is its Generation id.
  1. Session, then zod: the ids are UUIDs, the action is one of three, and the prompt fits that action's limit.
  2. Lock the chat. If `<requestId>:1` exists, return it. Refuse if the chat has a live job. Find the source: a generated Asset with that `generationId`, this `chatId` and this `userId`. Set `selectedAssetId` to the source. Add both messages and 1 queued job with `sourceAssetId`. [transaction]
  3. `after()` runs the job.
- **Flow (one job):** claim as today [transaction], then `lib/actions/` picks the provider call:
  - Edit: the existing start, check and collect, with an edit prompt ("change only what is asked, keep everything else, including the product, its label and the layout") and the source's own size. [network calls]
  - Background and Remove: one signed upload to `generations/<generationId>` with `type: authenticated`, `overwrite: false`, `asset_folder: generations`, PNG, and the effect as its transformation. Sent once, with a 75 s timeout. [network call] Then the existing `collectResult` reads it. [network call]
  - If the answer is unknown (timeout, 420 or 5xx), look for the image every 10 s until 90 s after the claim, as jobs do today.
  - Finish: running to succeeded if still running, add the Asset with `parentId` = the source and its headline copied, and move `selectedAssetId` to it where it is empty or still the source. [transaction]
- **Flow (go back):** picking a tile shows it at once and calls `selectAd({ chatId, adId })`, which checks owner, chat and kind in one conditional update. The next edit starts from what is shown.
- **User text in a transformation:** this text becomes part of a Cloudinary transformation, where `/ , ; : ( ) $` and `%` have meaning. Unescaped text could add a layer that shows another user's private image. So keep only letters, marks, digits, spaces, `.`, `'` and `-`, turn the rest into spaces, then URL encode. If nothing is left, refuse. This is one function with its own checks.
- **Invariants:**
  - 1: source, chat and job are filtered by `userId`, and a foreign, deleted or missing one gives the same answer.
  - 2: no credits move. Billing adds the charge to the same transactions.
  - 3: key `<requestId>:1`. 4: the same compare and set as today.
  - 5: no network call in a transaction.
  - 6: the edit is a new Asset with `parentId`. Only `selectedAssetId` changes in place.
  - 7: the effect runs once and is stored, never put in a delivery URL. The "one live job per source and action" part holds through the one job per chat rule.
  - 8: same public id rule, so recovery works unchanged. 9 and 10: zod on every answer, a timeout on every call, no second start.
- **Failure modes:**
  - The server dies before the call: the job ends after 100 s and can be retried.
  - It dies after the call: recovery finds the image by its public id and completes the job, with the same `parentId`, because `completeJob` reads it from the job row.
  - Cloudinary refuses: the job fails with a sentence, and Try again makes a new job with the same source and action.
  - The user picks another version while an edit runs: the edit finishes without taking over the choice.
  - Saving the choice fails: the ad still shows, an error line appears, and only a reload forgets it.
  - The image arrives after the deadline: it stays unseen and private until the cleanup plan.
- **Trade-offs:** an upload with an incoming effect, against an eager derived image. Eager results belong to the source and would need a second copy step to become a version. Uploading makes the stored version directly. The cost is one long request, which the 75 s timeout and the lookup cover.

### What the user sees

Existing components and tokens only. No new tokens.

- **Toolbar:** Generate, Edit, Background, Remove, Resize, New chat. The three edit pills are toggles (`aria-pressed`, `bg-mint` when on, icons Pencil, Image and Eraser). They are disabled with no finished ad selected or while a job runs. They wrap on phones.
- **Message box with a pill on:** above it, a row with a 40 px thumbnail, "Editing version 3" and a Cancel button. The main button reads "Edit ad", "Change background" or "Remove". Placeholders: "What should change?", "Describe the new background…" and "What should we remove?" Enter sends the same thing.
- **Line under the toolbar:** "Makes 1 new version. Version 3 stays as it is." With no pill it stays as today.
- **Preview:** under the ad, "Version 4 · from version 2", where "version 2" is a button that selects it. First ads say only "Version 1". The strip keeps every finished version and adds the number to each tile's accessible name. The preview's Edit button turns the Edit pill on, opens the chat view on phones, and puts the cursor in the box.
- **While an edit runs:** the preview keeps showing the source with a small "Making the new version" line. New ads keep today's placeholder.
- **Failed:** the existing tile and Try again. `not_found` says "We couldn't find that in the ad. Describe it another way."

## Cost

Each edit of any kind is 1 generation. The tests spend at most:

- **Edit:** 1 real image, 6 of the 10 Image Generation credits left. 4 remain, which isn't enough for another ad or edit this month.
- **Background:** 2 calls. **Remove:** 4 calls. Together about 0.7 of the 24.5 account credits left.

Source ads come from `public/studio-samples` uploads or existing dev ads, never from new generations. Stop and ask before going over.

## Steps

- [x] 1. `lib/cloudinary/effects.ts` (clean the text, start an effect, read the answer) and `npm run check:effects -- --yes`. (check: 1 background and 2 removals, one for an object that isn't there. Results are private, in `generations`, and the source's size. Write down the seconds, the credits, what "not there" answers and whether 420 happens. If the effects can't read a signed private URL, stop and ask) Result: 18 s for a background, 5 to 10 s for a removal, no 420. Product and label unchanged. Remove needs `multiple_true`, or "the flowers" loses only one flower. An object that isn't there gives the same picture and no error, so a Remove job compares the pixels and fails as `not_found`. 1 background and 3 removals cost 0.41 account credits.
- [x] 2. `lib/actions/`, the edit prompt, and `lib/jobs/run.ts` choosing the call by action. (check: `check:jobs` still passes)
- [x] 3. `queueEdit`, `selectAd`, `completeJob` with parent and headline, `claimJob` with action and size. (check: the new `check:jobs` cases pass)
- [x] 4. The actions `editAd` and `selectAd`. (check: `npm run check:auth` counts 6 actions and 1 route)
- [x] 5. Version number and parent in `studio.ts`, the types and the polling schema. (check: a chat with a branch reads back the right parents)
- [x] 6. The studio: pills, message box, preview line, saved choice. (check: browser at 1440 and 390 px, with no images made)
- [x] 7. End to end in the browser: one Background, one Remove, then go back to version 1 and make one real Edit from it. (check: the tree has two branches, and a reload opens on the right version)
- [x] 8. Verification, then close out.

## Files

- Create: `lib/cloudinary/effects.ts`, `lib/actions/index.ts`, `scripts/check-effects.ts`
- Change: `lib/cloudinary/{generations,urls}.ts`, `lib/jobs/run.ts`, `lib/data/{generations,studio,studio-types}.ts`, `app/studio/actions.ts`, `components/studio/{chat-workspace,chat-toolbar,composer,preview-panel,variation-strip}.tsx` and `use-live-variations.ts`, `scripts/check-jobs.ts`, `package.json` (1 script), `docs/data-model.md` (the `selectedAssetId` rule), `prompts/README.md`, and `AGENTS.md` at close-out (asking first)

## Acceptance criteria

- WHEN a user sends an Edit, Background or Remove THE APP SHALL make exactly one new version from the ad shown and leave that ad unchanged.
- WHEN a version is made from another THE APP SHALL store its parent and show "from version N".
- WHEN a user picks an older version and edits it THE APP SHALL start from that version, and both branches SHALL stay available.
- WHEN a user reloads THE APP SHALL open on the last chosen version.
- WHEN an edit finishes after the user picked another version THE APP SHALL keep the user's choice.
- WHEN the same edit is sent twice THE APP SHALL keep one message pair and one job.
- WHEN an edit fails THE APP SHALL say why and offer Try again from the same source.
- WHEN the source is missing, deleted, a product photo, from another chat or someone else's THE APP SHALL answer the same way and start nothing.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, `npm run check:uploads`, and `npx prisma migration status`.
- `npm run check:jobs`, 0 images, with new cases:
  - the same edit twice at once makes 1 message pair and 1 job
  - an edit and a new prompt at once: one wins
  - **the principle:** edit version 1 twice in turn, and both children have version 1 as parent while version 1's row is unchanged
  - an edit that finishes after another pick doesn't take over the choice, and otherwise it does
  - a retry of a failed edit keeps its source and action
  - recovery completes a running edit with the right parent (checked with `completeJob` directly, no image)
  - user B can't edit or select user A's ad, and neither works across chats or on a product photo
- Text cleaning: `x/l_authenticated:users:abc`, `a,b;c:d(e)`, `%2F`, `$v_1`, emoji only, and accented and Japanese words.
- Cloudinary: every new file is `authenticated` with no public copy.
- Screenshots at 1440 and 390 px: each pill on, running, done with its parent line, failed.

## Risks and open questions

- Step 1 must prove that the effects work on a signed private URL and don't outlast 75 s. If they do outlast it, the lookup still covers 90 s.
- Background replace is in beta and finds the product by itself. Text or props in the ad may count as background and disappear.
- A long chain of Edits can drift from the real product, because each one redraws the last. Going back to an earlier version is the way out.
- With 4 Image Generation credits left after the test, a second real Edit must wait for the quota to renew or for a paid plan.

## Result

Shipped as planned: Edit, Background and Remove change the ad in the preview, each making one private version linked to its source, and any version can be picked, saved and edited again.

How the build differed from the plan, and why:

- Cloudinary doesn't report a missing object. Remove gives the same picture back with no error, so a Remove job compares the pixels of both images and fails as `not_found` when they are equal.
- Remove sends `multiple_true`, because without it "the flowers" lost only one flower.
- The cleaned text isn't URL encoded. The SDK sends it as a form field, and no character with a meaning is left in it.
- Cloudinary repeats our signed URL in its errors, so it is cut out before logging.
- Edit sizes are rounded to steps of 16 as a precaution. Our own ads already fit.
- Messages carry `changesAdId`, so the preview can keep the source on screen while its new version is made.

Verified: `check:jobs` (37 checks), `check:effects`, `check:uploads` (20 checks), `check:auth` (7 entry points), lint, typecheck and build. In the browser as the Clerk test user, with every send double clicked: Background took 19 s, Remove 13 s and Edit 35 s, and the tree was 3 from 1, 4 from 3 and 5 from 1. A reload opened version 5. Recovery finished a stored effect with the right parent, and an unchanged one failed as `not_found`. Every file was `authenticated` at 1024 × 1280 with no public copy, and `used` stayed 0. Test data was removed.

Spent: 1 real Edit (6 Image Generation credits, 4 of 50 left), 2 backgrounds and 4 removals (about 0.7 account credits).

Not verified: a prompt that Cloudinary's content check refuses, a 420 answer, an effect that outlasts 75 s, and Edit on an ad that already has edits.

Seen: where a flower overlapped the bottle, Background kept a small notch in the bottle's edge. The effect is in beta and finds the product by itself.

One prompt that would have produced this in one pass: "Build plan 07, send multiple_true with Remove, and compare pixels to notice when nothing was removed."

## What we learned

If nothing is ever changed in place, undo needs no code: a version is a row that points at its parent, and going back is choosing another row. And a service that answers "done" may have done nothing, so check the result, not only the answer.
