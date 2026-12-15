# 06 · Real ads

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Generate real ads with Cloudinary's image generation using the cloudinary skills and the GPT Image 2.5 model. Whenever the user sends a prompt, in a new chat or in one they already have, make 2 variations from that chat's product photo, save each one as its own private image in Cloudinary, and show each one in the chat as it goes from waiting to generating to done or failed, with a way to retry the failed ones."

## Goal

A signed in user sends a prompt, in a new chat or an existing one, and AdMuse makes 2 ads from that chat's product photo. Each ad has its own tile that moves from Waiting to Generating to the finished image or Failed, without reloading the page. A failed tile has a Try again button. Every ad is a private image in Cloudinary.

## Out of scope

- Charging, refunds and the monthly limit (the billing plan).
- Editing an ad. A follow-up prompt makes 2 new ads from the product photo. It doesn't change an earlier ad.
- 3 or 4 variations, and a new photo in an existing chat.
- The full sweeper, `npm run sweep` (the failure handling plan). This plan only recovers a stuck job when its chat is open.
- Saving which ad the user picked.

## Decisions

Asked:

- Decision: the model is `gpt-image-2.5-flare-edit`, pinned by id, because people wait in the chat for the result. The `gpt-image` family now points at 2.6, so choosing by family would give another model.
- Decision: nothing is charged yet. Each job records `cost` 1, and `UsagePeriod.used` and `CreditEntry` are left alone. Nothing stops a signed in user from spending the shared Cloudinary credits, so billing must come before launch.

Defaults picked:

- **Size:** 1024 × 1280 PNG. It is 4 by 5 like the preview frame, and PNG keeps text sharp.
- **Prompt sent:** the user's text inside fixed instructions: keep the product, its label and its colors exactly as in the photo, and make one finished ad. The second variation also asks for a different composition. `Generation.prompt` stores only the user's text. Earlier messages aren't included.
- **One send at a time per chat.** While a chat has waiting or generating ads, Send is off and the server refuses too. Until billing exists this is the only brake on spending.
- **Reply text:** "Here are 2 takes on your ad." It is a fixed line and reads correctly before and after the ads finish.
- **The 2 / 3 / 4 choice** stays, with 3 and 4 disabled, because Free allows 2.
- **Copy that would be untrue changes.** "1 credit each" becomes "No credits used yet". "Credit refunded" shows only when the ledger has a refund for that job, as the sample chats do.
- **Sample chats:** some have made up jobs that are waiting or generating. Opening one now turns them into Failed, "It took too long". Their sample charges stay, so the sample ledger no longer matches until billing's audit.
- **The first finished ad** fills `Chat.selectedAssetId` when it is empty, as the data model says.
- **No new dependency.** The SDK has no method for this API, so it is `fetch` with a timeout.

## Context

- Read: `docs/data-model.md`, the contract, plans 02, 04 and 05, `lib/**`, `app/studio/**`, `components/studio/**`, `proxy.ts`, `prisma/seed.ts`, `scripts/*`.
- Skills: `cloudinary-docs`, `cloudinary-upload`. Load `prisma-8` before step 2.
- Docs: cloudinary.com/documentation/ `image_generation_addon`, `image_generation_api_reference` and its OpenAPI file `schemas/media-generation-api/schema.yml` (1.8.0). Next.js bundled docs: `after`, `route`, `maxDuration`, `refresh`.
- API facts:
  - Start: `POST https://api.cloudinary.com/v2/generate/<cloud>/image_to_image`, Basic auth, with `prompt`, `model.id`, `reference_images: [{ source_type: "managed_asset", asset_id }]`, `image_size: { width, height }`, `format`, `async: true` and `target: { target_type: "managed_asset", public_id, upload_preset }`. It answers 202 with `data.task_id`.
  - Check: `GET …/tasks/<task_id>` gives `pending`, `processing`, `completed` or `failed`, with the image under `data.result.assets[0]`.
  - Errors: 402 out of credits, 403 no subscription, 422 refused by the content check, 504 model unavailable. The docs don't show what a failed task contains.
- Account, read only: 46 of 50 Image Generation credits left. The only preset is `ml_default`, which allows overwriting. The migration status is clean.

## Design

- **Principle:** the database is the queue and the result's name is known before the work starts, so a crash, a retry or a double click never pays for the same image twice.
- **Data:** no schema change and no migration. New rows in `Message`, `Generation` and `Asset`. A `UsagePeriod` row with `used` 0 is added when the month has none, because `Generation` links to it.
- **Flow (send):**
  1. New chat: `startChat({ uploadId, prompt })` confirms the photo as today. [network call] Then it saves the chat, both messages and 2 queued jobs. [transaction]
  2. Existing chat: `sendPrompt({ chatId, requestId, prompt })` updates the Chat row first, which locks it, and refuses if the chat has live jobs. It then adds both messages and 2 queued jobs, using the latest photo. [transaction]
  3. Job keys are `<uploadId>:1` and `:2`, or `<requestId>:1` and `:2`. The browser makes `requestId` and keeps it until the send succeeds. A repeat (23505) returns what the first one saved.
  4. `after()` runs both jobs side by side, and the user sees the tiles at once.
- **Flow (one job), in `lib/jobs/`:**
  1. Claim: queued to running, only if still queued. [transaction] 0 rows means someone else has it, so stop.
  2. Start the task at `generations/<generationId>`, with a 30 s timeout. It is sent once, ever. [network call] Save `providerTaskId`.
  3. Check every 2 s until done or 90 s after the claim. [network calls]
  4. Rename the image from public `upload` to `authenticated`, then read its size, format and asset id from Cloudinary. [network calls]
  5. Add the Asset, move running to succeeded only if still running, and fill `selectedAssetId` if empty. [transaction]
- **Flow (watch):** for each message with live jobs, the studio calls `GET /api/messages/<messageId>/variations` every 2 s. It returns that message's tiles with signed URLs, and stops when none are live. If a job is older than 100 s, its worker is gone, so the route's `after()` finishes it: a found image completes the job, and anything else fails it.
- **Flow (try again):** `retryVariation({ generationId })` adds a queued job in the same message with `retryOfId`, the same prompt, source and variation instructions, and runs it as above. [transaction]
- **Invariants:**
  - 1: every function takes `userId`. A message, chat or job that is missing, deleted or someone else's gives the same 404 or the same error.
  - 2: no credits move. Billing adds the charge inside the transactions above.
  - 3: keys as above. A retry's key is `retry:<failed job id>`, and `retryOfId` is also unique.
  - 4: every step checks the expected status. **"Failing refunds in the same transaction" doesn't apply until billing, because nothing was charged.**
  - 5: no network call runs inside a transaction.
  - 6 and 8: each result has its own public id, and the preset has overwrite off.
  - 9: zod checks the inputs and every Cloudinary answer. 10: every call has a timeout, and a start is never repeated.
  - 7 isn't touched.
- **Failure modes:**
  - Cloudinary refuses the start (402, 403, 404, 422, 429): the job fails at once with its own sentence. 402 and 403 are logged, because only we can fix them.
  - The start times out or gives a 5xx: we don't know if it ran. Look for the image by its public id until the deadline, then complete or fail.
  - The answer is a temporary image: the API key can't upload, so the job fails and is logged.
  - The server dies while the job is queued: nothing was started. The job fails after 100 s and the user can retry.
  - The server dies after the start: the watching page finishes it after 100 s. If nobody has the chat open, it waits until someone opens it.
  - It dies between the rename and the last transaction: recovery looks for the private image first, then the public one, so the rename is safe to repeat.
  - An image arrives after its job failed: it stays in Cloudinary unseen until the cleanup plan. It may still be public, at an address nobody was given.
  - The page loses its connection: it keeps checking, and a reload shows the true state.
- **Trade-offs:** `after()` with checks every 2 s, against a webhook or a queue service. A webhook needs a public address, which local development doesn't have, and a queue is a new service. The cost is that work stops if the server does, which the recovery step covers.
- **Limit to know:** the API ignores the preset's `type`, so a new ad is public from the moment it is saved until our rename, usually a few seconds. Its address contains a random id that we never send out before then.

### What the user sees

Existing components and tokens only. No new tokens.

- **Tiles:** Waiting and Generating look as they do now. Failed shows the icon, "Failed", a short reason and a secondary sm **Try again** button. The tile grows taller when the text needs it. With 2 tiles the strip uses 2 columns.
- **Failure sentences:** refused: "The image service refused this prompt. Try different words." Timed out: "It took too long, so we stopped it." Anything else: "Something went wrong."
- **Preview:** shows Waiting or Generating until the first ad finishes, then that ad, unless the user picked another. When all fail it shows "This one didn't work." Its Try again button retries every failed ad of the latest message.
- **Existing chat:** Send, Enter and Generate work. The message appears at the bottom, the list scrolls to it, and the box empties. An error shows under the toolbar and keeps the text.
- **New chat note:** "Makes 2 ads from your photo. It usually takes 20 to 40 seconds."
- **Phone (390 px):** the same. Two columns leave room for Try again.

## Cost

Each prompt makes 2 images and each retry makes 1.

This plan's tests make **6 real images at most**: 1 in step 1, 2 in a new chat, 2 in an existing chat and 1 retry. That is above the usual 2 to 4, because new chat, existing chat and retry each need real proof. Cloudinary doesn't publish Flare's price, so step 1 measures it. If one image costs more than 5 of the 46 credits left, stop and ask.

## Steps

- [x] 1. `lib/cloudinary/generations.ts` (start, check, find, make private), `scripts/setup-cloudinary.ts` (the preset `admuse_results`: signed, overwrite off, folder `generations`) and `scripts/check-provider.ts`. (check: one real image ends up private, in the right folder, 1024 × 1280. The old public URL is refused. Write the credits and seconds here) Result: 6 credits and 31 s. The API ignores the preset's folder as well as its type, so the job also sets the folder after the rename. The user approved the 5 remaining images at this price.
- [x] 2. `lib/jobs/` and the writes in `lib/data/`. (check: `npm run check:jobs` passes)
- [x] 3. `startChat`, `sendPrompt`, `retryVariation`, the variations route and the route version of `requireUserId()`. (check: `npm run check:auth` counts 4 actions and 1 route)
- [x] 4. The studio: live tiles, Try again, sending in a chat and the new copy. (check: a new chat in the browser as the Clerk test user, 2 real images)
- [x] 5. Crash test: send in that chat, stop the server once both jobs have a task id, start it again and open the chat. (check: both ads finish with the same task ids and no second start, 2 real images)
- [x] 6. Retry test: a job that Cloudinary refuses at no cost, then Try again with a valid source. (check: the tile goes Failed, Waiting, Generating, done, 1 real image)
- [x] 7. Run everything under Verification, then close out.

## Files

- Create: `lib/cloudinary/generations.ts`, `lib/jobs/{run,recover}.ts`, `lib/data/generations.ts`, `app/api/messages/[messageId]/variations/route.ts`, `components/studio/use-live-variations.ts`, `scripts/{setup-cloudinary,check-provider,check-jobs}.ts`
- Change: `lib/auth.ts`, `lib/data/{chats,studio,studio-types}.ts`, `app/studio/actions.ts`, `app/studio/page.tsx` and `app/studio/[chatId]/page.tsx` (`maxDuration` 120), `components/studio/{chat-workspace,empty-studio,composer,variation-strip,variation-tile,preview-panel}.tsx`, `scripts/check-uploads.ts` (it must save chats without running jobs), `package.json` (3 scripts), `prompts/README.md`, and `AGENTS.md` at close-out (asking first)

## Acceptance criteria

- WHEN a user sends a prompt in a new or existing chat THE APP SHALL show 2 waiting tiles and make 2 ads from that chat's product photo.
- WHEN a job changes status THE APP SHALL show it within about 3 seconds without a reload.
- WHEN an ad finishes THE APP SHALL store it as its own `authenticated` image and show it only through a signed URL.
- WHEN a job fails THE APP SHALL show why and offer Try again, and a retry SHALL add one job however often it is clicked.
- WHEN the same send arrives twice THE APP SHALL keep one message pair and 2 jobs.
- WHEN the server dies after a start THE APP SHALL finish or fail that job without starting it again.
- WHEN someone asks for another user's chat, message or job THE APP SHALL answer as if it doesn't exist.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, `npm run check:uploads`, and `npx prisma migration status` (no change expected).
- `npm run check:jobs` uses made up users on the real database and makes 0 images. It removes only what it created:
  - the same send twice at once makes one message pair and 2 jobs
  - two sends at once in one chat: one wins, the other is told to wait
  - a job claimed twice at once is claimed once, and a finished job can't change
  - a failed job retried twice at once gets one retry, and a job that didn't fail gets none
  - a start Cloudinary refuses (a made up source id) marks the job failed
  - a stuck queued job and a stuck running job with no image both end as failed
  - user B can't send to, read or retry anything of user A's
- Browser, as the Clerk test user: steps 4 to 6, plus signed out and other user requests to the route.
- Cloudinary: every new file under `generations/` is `authenticated`. Database: each succeeded job has one Asset, and `used` hasn't changed.
- Screenshots at 1440 and 390 px: waiting, generating, done, one failed, and all failed.

## Risks and open questions

- Nothing limits spending until billing. When Cloudinary's credits run out, every ad fails for everyone.
- Step 1 must confirm that the API can read an `authenticated` photo by its asset id, and that the rename keeps the image's asset id. If the first is false, stop and ask.
- 90 s may be too short when the model is busy. Step 1 gives one timing, not a range.
- On a host that limits request time, `maxDuration` 120 must be allowed. Check this when choosing one.

## Result

Shipped as planned: 2 ads per prompt in new and existing chats, live tiles, Try again, private results, and recovery after a crash.

How the build differed from the plan, and why:

- One image costs 6 Image Generation credits, not the 5 or less assumed. The user approved the 5 remaining test images at that price.
- The API ignores the preset's folder as well as its type, so the job also sets the folder.
- Cloudinary answers 422 both when it refuses a prompt and when it can't read the photo. Only the first tells the user to try other words.
- Follow-up messages don't hold the photo, because the data model says only the message that brings a photo does. The job still uses the latest one.
- A signed out request to the variations route gets `proxy.ts`'s redirect, not the route's 401, so the polling also stops on a redirect.
- The retry test used jobs marked failed in the database. A start that Cloudinary really refuses is covered by `check:jobs`.
- A layout fix: hidden radios in long chats stretched the desktop page past the screen.

Verified: `check:jobs` (20 checks), `check:uploads` (20 checks), `check:auth`, lint, typecheck and build. In the browser as the Clerk test user: a new chat finished in 40 s, and a double click on Generate made one chat. With the server killed mid generation, both ads finished after the restart with the same task ids, and exactly 12 credits were used for the 2 images. A double click on Try again made one retry, done in 34 s. All 5 ads were `authenticated`, with no public copy, and `used` stayed 0. Test data was removed.

Not verified: a prompt that the content check really refuses, a failed task from Cloudinary (its docs don't show one), running out of credits, and a host other than this computer. `check:provider` failed its folder line before the fix and wasn't run again, because it costs 6 credits. The folder was confirmed on the 5 ads instead. The retry preview change came after the last real image, so it was only tested up to the click.

One prompt that would have produced this in one pass: "Build plan 06, set the folder and the type after each result, keep the photo only on the message that brings it, and treat a redirect as signed out."

## What we learned

Write down the work and the name of its result before paying for it. Then a crash leaves a question, "does this file exist?", and not a guess, so recovery only has to look and never pays twice.
