# 05 · Product photo upload

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Connect Cloudinary using the cloudinary skills and make the product photo upload work. Upload straight from the browser to a private place in the user's folder that our server picks and signs, and when they press Generate, check with Cloudinary that the file really is this user's image before saving the chat with it. Show photos only through signed URLs, and add a script that proves unsigned and other users' requests are refused."

## Goal

On New chat, a signed in user picks a product photo and it uploads straight to a private Cloudinary folder of theirs. They describe the ad and press Generate. The server confirms the photo with Cloudinary, saves the chat, and opens it with the photo under their message. Every photo and ad in the studio loads through a URL our server signed.

## Out of scope

- Making ads: no `Generation` rows, no credits charged, no provider call.
- Photos and messages in an existing chat. Its composer stays disabled.
- Removing files that were uploaded but never sent. The cleanup plan does that.
- Crops, headlines, and the Pro `hd_download` limit.
- A limit on how many photos one user can upload (see Risks).

## Decisions

Asked:

- Decision: Generate saves the user's message and one fixed reply, "Your photo is saved. Making ads isn't built yet.", then opens the chat, because generation doesn't exist yet and nothing should be charged or left waiting forever.
- Decision: the sample images move to Cloudinary and the sample rows get real ids, because then there is one way to show a photo.
- Decision: the photo shows under the user's message. The design didn't have it, but without it a new chat shows no sign that the upload worked.

Defaults picked:

- **The upload starts when the photo is picked**, so Generate is quick. Generate stays disabled until the upload is done and there is a prompt.
- **The browser sends back only an upload id (a UUID), never a public id or URL.** The server rebuilds the public id from the signed in user, so a request can't even name another user's file.
- **Public ids:** `users/<userId>/uploads/<uploadId>` for photos. Generated ads keep invariant 8's `generations/<generationId>`. The account uses dynamic folders (checked), so `asset_folder` is set as well, or the files land in the root of the Media Library.
- **The upload id also prevents duplicates.** `Asset.publicId` is already unique, so a double click or retry finds the first chat. No new column is needed.
- **Package:** `cloudinary` 2.11.0, the only new dependency. It signs uploads and URLs and calls the Admin API. Not `next-cloudinary`: `CldImage` builds unsigned URLs, and the upload widget asks our server to sign params the browser chose.
- **No upload preset.** The skill recommends one, but each of these params must be fixed by our signature, and the folder differs per user. In code they are also reviewed and versioned.
- **Next.js doesn't optimize these images (`unoptimized`).** Its optimizer would keep copies of private photos in our server's cache, with no way to remove them. The data layer signs two sizes instead, 320 px and 1280 px wide, with `q_auto` and `f_auto`. Neither is an AI effect, so `f_auto` bills nothing extra here.
- **Download gets its own signed URL** with `fl_attachment`, because browsers ignore `<a download>` for another site's files.
- **The 2 / 3 / 4 choice isn't sent**, because nothing uses it until ads are made.
- The existing `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` are used. `CLOUDINARY_URL` repeats them and can be removed from `.env`.
- The sample files stay in `public/studio-samples/`, because the sign in pages use two of them and the seed reads the rest.

## Context

- Read: `docs/data-model.md`, the contract, plans 02 and 04, `lib/**`, `components/studio/**`, `media-frame.tsx`, `prisma/seed.ts`, `scripts/check-auth.mjs`.
- Skills: `cloudinary-upload`, `cloudinary-next`, `cloudinary-docs`.
- Docs: cloudinary.com/documentation/ `authentication_signatures`, `client_side_uploading`, `control_access_to_media`, `delivery_url_signatures`, `image_upload_api_reference_upload`, `admin_api_resources_get_details_of_a_single_resource_by_public_id`. Next.js bundled docs: `serverActions`, `refresh`, `image`.
- Account, read only: the keys work, it's the Free plan with dynamic folders, and its own limits are 10 MB and 25 megapixels per image.
- The docs disagree about two things, so step 1 tests them on the real account:
  - One page says resized versions of `authenticated` images can't be made on request. Another says a signed URL does it.
  - The upload reference says `type` goes in the REST address. The SDK sends it as a signed field. It must be signed, or a browser could make its upload public.

## Design

- **Principle:** the browser carries the bytes, and the server makes every decision. Nothing the browser says about the file is trusted.
- **Data:** no schema change and no migration. New rows in `User`, `Chat`, `Asset` (`kind` upload) and two in `Message`. The sample rows get new `publicId` and `cloudinaryAssetId` values.
- **Flow (upload):**
  1. The user picks a file. The browser checks its type and size.
  2. `createUpload()` server action: `requireUserId()`, makes a UUID, and signs exactly `public_id`, `asset_folder`, `type=authenticated`, `allowed_formats=jpg,png,webp`, `overwrite=false` and `timestamp`. It takes no input.
  3. The browser posts the file and those fields to Cloudinary. [network call]
- **Flow (Generate):**
  1. `startChat({ uploadId, prompt })` server action: `requireUserId()`, then zod (UUID, prompt trimmed, 1 to 500 characters).
  2. If this user already has an Asset with that public id, open its chat and stop.
  3. Ask the Admin API for `users/<userId>/uploads/<uploadId>` as an `authenticated` image, with a 10 s timeout. [network call] Check the answer with zod: same public id, type, format, at most 10 MB, and a width and height.
  4. Add the User if missing, the Chat (title is the prompt cut to 60 characters), the Asset with Cloudinary's own values, and both messages. [transaction]
  5. `refresh()`, then redirect to the chat.
- **Flow (show):** `lib/data/studio.ts` filters by `userId` as today, then turns each `publicId` into signed URLs. Components only receive finished URLs.
- **Invariants:**
  - 1 (ownership): the public id comes from the session, and every query filters by `userId`. A missing file and someone else's file give the same error.
  - 3 (idempotency): the unique `publicId`. A 23505 returns the first chat.
  - 5: the Admin API call finishes before the transaction opens.
  - 6: `overwrite=false` is signed, so a signature used twice can't change the pixels.
  - 8: deterministic public ids. 9: zod on the action input and on Cloudinary's answer. 10: timeouts everywhere.
  - 2, 4 and 7 aren't touched.
- **Failure modes:**
  - Upload fails or takes over 2 minutes: the box shows "The upload didn't finish. Try again." with a Try again button, which gets a new signature and id.
  - The user replaces the photo mid upload: the old request is cancelled and its answer ignored.
  - Cloudinary doesn't have the file, or it fails a check: "We couldn't confirm that photo. Add it again." Nothing is saved.
  - Cloudinary is down or rate limits us: "We couldn't check your photo. Try again in a moment." Nothing is saved, and the photo and prompt stay.
  - The server dies after the check: nothing is saved, and pressing Generate again works. After the commit: pressing again opens the saved chat.
  - A photo that is never sent stays in the user's folder until the cleanup plan. Its path names the owner, so cleanup can find it.
- **Trade-offs:** direct upload, against sending the file through our server. Ours could inspect the bytes first, but Server Actions stop at 1 MB and every photo would travel twice. The cost is a second check at Generate and possible unsent files.
- **Limit to know:** a signed URL doesn't expire, so anyone the user gives it to can open that image. It can't be guessed or changed to show another image. Links that expire need Cloudinary's token based access, which is a paid feature.

### What the user sees

Existing components and tokens only. No new tokens.

- **Upload box, photo picked:** the same row as today (96 px photo, name, size, Replace, Remove). The size line adds the state: "2.1 MB · Uploading…" with a small spinner, then "2.1 MB · Uploaded". On failure, a danger caption under the row and a secondary sm **Try again** button.
- **New chat toolbar:** Generate (yellow) turns on when the upload is done and the prompt isn't empty. While saving it shows its spinner, and the photo, prompt and ideas are locked. The composer's Send button and Enter do the same as Generate. The composer's attach button opens the file picker.
- **Note under the toolbar:** "Generate saves your chat for now. Making ads isn't built yet, so it costs nothing." Errors replace it, in danger color with `role="alert"`.
- **Saved chat:** a 128 px square `MediaFrame` (`rounded-lg`) under the user's bubble, aligned with its left edge. The preview stays "Your ad shows here". Existing chats keep the current "aren't built yet" note.
- **Phone (390 px):** the same, with Try again wrapping under the file name.

## Cost

0 generations. Real Cloudinary use: 12 sample files uploaded to about 17 ids (about 25 MB), and a few small test files per `check:uploads` run, which deletes its own. Each photo makes 2 resized versions. All of it should stay well under 1 of the 25 monthly credits.

## Steps

- [x] 1. Add `cloudinary` 2.11.0 and `lib/cloudinary/{client,uploads,urls}.ts`. Test the two unclear points from Context with one small file, then delete it. (check: a signed resized URL gives 200, unsigned gives 401 or 404, and changing `type` breaks the signature)
- [x] 2. If step 1 disproves either point, stop and ask before going on. (check: the results are written here) Both hold: signed resized URLs give 200 and unsigned ones 401, and changing or dropping `type` gives 401 Invalid Signature.
- [x] 3. `lib/data/chats.ts` (save the chat) and `app/studio/actions.ts` (`createUpload`, `startChat`). (check: `npm run check:auth` counts 2 actions)
- [x] 4. `scripts/check-uploads.ts` and `npm run check:uploads`. (check: every line under Verification passes)
- [x] 5. The upload box, Generate and the error states. (check: upload and save in the browser as the Clerk test user)
- [x] 6. Signed URLs in `lib/data/studio.ts`, `unoptimized` images, the download URL, and the photo under the message. (check: every studio image comes from `/image/authenticated/s--…`)
- [x] 7. Change the seed to upload the sample files first, then save rows, and to update rows that still have placeholder ids. Run it on the user's account. (check: 0 rows with `samples/` ids, and all five chats look the same)
- [x] 8. Run everything under Verification, then close out.

## Files

- Create: `lib/cloudinary/{client,uploads,urls}.ts`, `lib/data/chats.ts`, `app/studio/actions.ts`, `scripts/check-uploads.ts`
- Change: `package.json`, `package-lock.json`, `.env.example`, `lib/data/{studio,studio-types}.ts`, `prisma/seed.ts`, `components/studio/{upload-box,empty-studio,composer,chat-toolbar,chat-workspace,message,chat-list-row,variation-strip,preview-panel}.tsx`, `components/ui/media-frame.tsx`, `prompts/README.md`, and `AGENTS.md` at close-out (asking first)

## Acceptance criteria

- WHEN a user picks a JPG, PNG or WebP up to 10 MB THE APP SHALL upload it from the browser to `users/<their id>/uploads/<server chosen id>` as an `authenticated` image.
- WHEN they press Generate THE APP SHALL save the chat only after Cloudinary confirms that file, and store Cloudinary's size and format, not the browser's.
- WHEN the upload id is missing, made up or another user's THE APP SHALL save nothing and show the same message for all three.
- WHEN Generate is sent twice THE APP SHALL keep one chat.
- WHEN any studio photo loads THE APP SHALL use a URL signed by the server.
- WHEN the browser changes any signed upload field CLOUDINARY SHALL refuse the upload.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, and `npx prisma migration status` (no change expected).
- `npm run check:uploads` uses two made up users, A and B, against the real Cloudinary and database. It fails if any line fails, and removes only what it created:
  - **Reading A's photo:** the signed URL works. Refused: no signature, a changed signature, a changed size, the same path as a public `upload` image, and A's signature on B's photo.
  - **Uploading:** refused when there is no signature, when `public_id` is changed to B's folder, when `type` is changed to public, when the signature is over an hour old, and when the file is a GIF. A second upload with the same signature leaves the first file unchanged.
  - **Saving (the principle check):** B sends A's upload id and gets the "couldn't confirm" result with 0 rows saved. A sends it twice at the same moment and gets one chat.
  - **Account settings:** an unsigned new size of a public sample image is refused (strict transformations), and so is an unsigned fetched URL.
- Browser, as the Clerk test user: upload, Generate, see the photo in the chat; then a GIF, an 11 MB file, a cancelled upload and a blocked network. Search the built browser files for the API secret and find nothing.
- Screenshots at 1440 and 390 px: New chat (empty, uploading, uploaded, failed), the saved chat, and a sample chat.

## Risks and open questions

- **The user must turn on two settings** in the Cloudinary Console under Settings, Security: strict transformations, and "Fetched URL" under restricted image types. The API doesn't report them, so `check:uploads` proves them. Photos are protected without them, because `authenticated` images always need a signature, but the check fails until they are on.
- A signed in user can upload many photos without sending any. Each signature allows one file of at most 10 MB, but there is no count limit yet. Decide that with the cleanup plan or before launch.
- The Admin API has an hourly limit, and each Generate uses one call. That is fine now; check the limit before launch.
- Public ids contain the Clerk user id, so it is visible in the user's own image URLs. It isn't a secret.

## Result

Shipped as planned: upload on pick, the check at Generate, signed URLs everywhere in the studio, and `npm run check:uploads`.

How the build differed from the plan, and why:

- The sample chats hold 12 photos, not about 17.
- A chosen photo's local URL is freed when it is replaced, not in an effect. Next.js keeps New chat mounted while hidden, so the old way broke the photo after visiting another page. For the same reason the form empties itself once its chat is saved.
- Two layout fixes in existing code: a long chat title stretched the chat list, and on desktop the studio grew past the screen instead of scrolling inside its panels.
- The upload row puts its buttons under the file name on phones, because they overlapped.

Verified on the real account and database: all 20 lines of `check:uploads` pass. Strict transformations failed until the user turned the setting on in the Cloudinary Console. In the browser, as the Clerk test user: wrong type, over 10 MB, a fake PNG, no network, cancel, retry, a made up upload id, and a double click on Generate, which made one chat. All 36 image URLs of the sample chats are signed and load. The API secret is in none of the browser files. Test data was removed.

Not verified: signing in as the user's own account (its data was checked through the data layer), and the "couldn't check your photo" message with Cloudinary down.

One prompt that would have produced this in one pass: "Build plan 05 with `type` signed as a form field, `asset_folder` next to `public_id`, `unoptimized` images, and a form that resets when its page is hidden."

## What we learned

Let the browser carry the bytes, but never let it describe them. The server signs where the file goes, then asks Cloudinary what arrived, and builds the path from the session, so there is no way to even name another user's photo. A setting is only a claim: the script showed which protection was really on.
