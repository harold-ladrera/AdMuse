# AdMuse data model

Agreed on 2026-12-15, with teams added the same day (plan 08). Change it only with the user, and with a migration.

## Diagram

```mermaid
erDiagram
    User |o--o{ Message : sends
    User ||--o{ Generation : "asks for"
    Chat ||--|{ Message : contains
    Chat ||--o{ Asset : holds
    Chat |o--o| Asset : "selected ad"
    Message }o--o| Asset : "photo used"
    Message ||--o{ Generation : shows
    Asset ||--o{ Generation : "is source of"
    Generation |o--o| Asset : "makes"
    Asset |o--o{ Asset : "parent of"
    Generation |o--o| Generation : "retried by"
    UsagePeriod ||--o{ Generation : "is charged for"
    UsagePeriod ||--o{ CreditEntry : "is explained by"

    User {
        text id PK "Clerk user id"
        timestamptz createdAt
        timestamptz deletedAt "null unless being erased"
    }
    Chat {
        uuid id PK
        text workspaceId "Clerk team id, or user id for Personal"
        text title
        uuid selectedAssetId FK "nullable"
        timestamptz createdAt
        timestamptz updatedAt "last activity"
        timestamptz deletedAt "nullable"
    }
    Message {
        uuid id PK
        uuid chatId FK
        int position "unique in the chat"
        text role "user or assistant"
        text senderId FK "filled for user messages"
        text text
        uuid photoAssetId FK "nullable"
        timestamptz createdAt
    }
    Asset {
        uuid id PK
        text workspaceId FK "the chat's, and pays"
        uuid chatId FK
        text kind "upload or generated"
        uuid generationId FK "unique, null for uploads"
        uuid parentId FK "nullable"
        text publicId UK
        text cloudinaryAssetId UK
        int width
        int height
        text format
        int bytes
        text headline "nullable"
        text headlinePosition "top, middle, bottom"
        timestamptz createdAt
    }
    Generation {
        uuid id PK
        text userId FK "who asked"
        text workspaceId FK "the chat's"
        uuid chatId FK
        uuid messageId FK
        uuid sourceAssetId FK
        uuid retryOfId FK "unique, nullable"
        text action
        text prompt
        text status
        text failureCode "nullable"
        text providerTaskId UK "nullable"
        text idempotencyKey "unique per user"
        int cost
        date periodStart FK
        timestamptz createdAt
        timestamptz startedAt "nullable"
        timestamptz finishedAt "nullable"
    }
    UsagePeriod {
        text workspaceId PK "who pays"
        date periodStart PK "first day, UTC"
        int used
    }
    CreditEntry {
        uuid id PK
        text workspaceId FK
        date periodStart FK
        int amount "charge above 0, refund below 0"
        text reason "charge or refund"
        uuid generationId "plain value, not a foreign key"
        timestamptz createdAt
    }
```

## Not stored

Email, name and plan (Clerk), teams, their names, members and invitations (Clerk), plan limits (`lib/plans.ts`), image files (Cloudinary), square and 4 by 5 crops and downloads (signed links).

## Workspace

- Not a table. It is the Clerk team open in the session, or the user's own id for Personal. Chats, assets and jobs carry it as `workspaceId`.
- Everyone in a team reads and continues its chats. A chat from any other workspace looks like one that doesn't exist, even to the person who made it.
- `workspaceId` has no foreign key, because Clerk owns teams. A check requires it to start with `user_` or `org_`.
- The open workspace pays, so usage and credits belong to it. Idempotency keys and unsent uploads belong to the person.

## User

- Added with the first write, so signing in alone stores nothing.
- `deletedAt` blocks new work from the moment the account is being deleted, and stays set.

## Chat

- Created with its first message, so there are no empty chats.
- The title starts as the first prompt cut to about 60 characters. The user can rename it.
- `updatedAt` changes when a message is sent, not on a rename. The list is newest first.
- `selectedAssetId` is a generated ad from the same chat. The first finished ad fills it when empty. After that the user changes it by picking an ad or by editing one, and a finished edit takes over from its source, unless the user picked another ad while it ran.
- A chat with `deletedAt` behaves exactly like one that doesn't exist.

## Message

- The user's message and AdMuse's reply are saved together.
- `position` sets the order. Sending updates the Chat row first, which locks it, so two tabs can't take the same position.
- User text is 1 to 500 characters. Replies are short fixed lines written by the app. There is no text AI.
- `senderId` is who wrote the prompt. It is filled exactly when `role` is `user`.
- `photoAssetId` is the upload used by that message. A chat's first message needs one. The latest photo carries on until replaced, and the chat list shows the first.
- Button jobs (Background, Remove, 16 by 9) also add a message pair, such as "Resize to 16:9". Messages are never edited.

## Asset

- Pixels never change. Only `headline` and `headlinePosition` change in place. Both are filled or both empty, only on generated images, with at most 80 characters.
- `generationId` is filled exactly when `kind` is `generated`. Because it is unique, a job makes at most one image.
- A photo belongs to one chat. Its row is saved when the message is sent, after the server confirms the file with Cloudinary. A cleanup removes files that were uploaded but never sent.
- **Versions.** A change makes a new Asset whose `parentId` is the ad it came from. It is empty for uploads and first ads. Users can edit from any version, so versions form a tree. The headline is copied to the new version, and the copies are then independent.
- **16 by 9.** The image of a `fill` job is a size of its ad, not a version. Its `parentId` is the ad, it uses the ad's headline and version number and stores no headline, and it can't be chosen, edited or extended.

## Generation

- One row is one image. It is the job queue. The record of charges is CreditEntry.
- `userId` is who asked. The job's workspace pays, from the month in `periodStart`.
- `action` is `generate`, `edit`, `background`, `remove` or `fill`. The source is a product photo for `generate` and an ad for the others.
- `status` goes queued, running, then succeeded or failed, and never back. `failureCode` is filled exactly when failed, and the app turns it into a sentence.
- "Try again" adds a new job in the same message with `retryOfId` set, and the screen shows only the latest attempt. A job can be retried once, only if it failed, and a retry is charged like any job.
- Only one `fill` per source image may exist that hasn't failed.

## UsagePeriod

- One row per workspace per UTC month, added with the month's first job. No row means 0 used, so nothing needs resetting.
- The limit isn't stored. Upgrading raises it at once and keeps `used`. After a downgrade, a workspace over the limit waits for next month.
- A paid team shares one row of 600. A team without a plan has a limit of 0, so nobody can generate in it, and a person's own Pro doesn't help there. `workspaceId` has no foreign key and the same `user_` or `org_` check as Chat.

## CreditEntry

- The ledger: one row for every charge and every refund. Rows are only added, never changed, and are removed only when the account is erased.
- It is separate from Generation because a job belongs to its chat and goes with it, while the record of a charge must outlive the chat.
- `amount` is the job's `cost` for a charge and minus that for a refund. `periodStart` is the month of the original charge, for both.
- `generationId` is a plain value with no foreign key, so it survives the job being erased.
- `reason` can gain values such as `purchase` or `goodwill` later. Credit packs still need their own design, because `used` and the monthly limit don't cover bought credits.

## Credits

1. In one transaction, save the messages, add the cost to `used` only if `used + cost <= limit` (one SQL statement), and add the jobs with one `charge` entry each.
2. Call Cloudinary only after it commits.
3. A failure, only if this call moved the status, marks the job failed and subtracts its cost from its own `periodStart` month and adds a `refund` entry, in one transaction.

- **Not enough left:** nothing is made or charged, and the app says how many are left.
- **Repeats:** `idempotencyKey` is unique per user, and each variation has its own key. A repeat hits the unique rule, rolls back, and returns the existing jobs. Before answering "not enough left", look for the key, because the first click may have spent the last credits.
- **Failed always means refunded**, so there is no refund column.
- **Self check:** `used` equals the sum of `amount` in that workspace's entries for that month. `npm run check:credits` proves it. This works for every month, even after chats are erased. Jobs that still exist are checked too: each has one charge, and a refund exactly when it failed.

## Deleting

- **Chat.** Hidden at once, and spent credits are not returned. Running jobs finish or refund as normal. 35 days after `deletedAt`, `npm run clean:chats` removes the Cloudinary files and then the rows. The wait is only there so support can undo a mistake, and it can be shortened freely, as long as running jobs have finished. Credit entries stay. The delete dialog says files are kept for about a month.
- **Account.** The person deletes it on their profile, and it runs in that request: refuse a team's only admin, set `User.deletedAt` (which blocks new work), end Personal jobs, end their own paid plan, delete their Personal files, delete those rows, and delete the Clerk user last. A failed step leaves the sign in, so trying again finishes it. What they made in a team stays with the team, including photos, which are in the person's upload folder, so never delete that folder by its name. Their `User` row (only an id) stays for good, because team messages point at it. There is no undo. Clerk's own "Delete account" must stay off, because it would skip all this (`npm run check:plans` proves it).
- **Team.** Deleting one is turned off in Clerk, because its chats would have no owner. It needs its own cleanup first.
- Files always go before rows, because rows are the only list of files. Include `generations/<id>` for every job, even failed ones, because a late result may exist. Cleanup is safe to run again after a partial failure.
- **Accepted risk:** deleting an account and signing up again gives 10 new free generations.

## What the database enforces

| Rule | How |
|---|---|
| Linked rows share one chat | Foreign keys that include `chatId`: Chat to selected Asset, Message to photo, Asset to parent and Generation, Generation to Message, source and retried job |
| Linked rows share one workspace | Asset and Generation reference Chat by (`chatId`, `workspaceId`) |
| Every prompt has a sender | `senderId` references User, and a check fills it exactly when `role` is `user` |
| One position per chat | Unique (`chatId`, `position`) |
| No double jobs | Unique (`userId`, `idempotencyKey`) |
| One image per job, one retry per job | Unique `generationId`, unique `retryOfId` |
| One charge and one refund per job | Unique (`generationId`, `reason`) on CreditEntry |
| One live fill per image | Unique `sourceAssetId` where `action = 'fill'` and `status <> 'failed'` |
| Valid values | Checks on `role`, `kind`, `action`, `status`, `reason` and `headlinePosition`, plus `used >= 0`, `cost > 0`, `amount` above 0 for a charge and below 0 for a refund, `periodStart` is day 1, text lengths, and the "filled exactly when" rules |

The code enforces the rest: the selected Asset is generated, a message photo is an upload, jobs attach to assistant messages, only failed jobs are retried, and status moves forward.

**Indexes:** Chat (`workspaceId`, `updatedAt` descending) where not deleted, Chat (`deletedAt`) where deleted, Asset (`chatId`), Generation (`messageId`), CreditEntry (`workspaceId`, `periodStart`), and Generation (`status`, `createdAt`) where queued or running.

## For the plans that build this

- **Database:** some tables point at each other (Chat and Asset, Asset and Generation). Prove on a real database that Prisma 8 supports these multi-column foreign keys and that erasing a chat and a user works.
- **Database:** replace the sample reply "Prefer any specific style or mood?", because replies are fixed lines.
- **Account deletion (built):** runs in the app with Clerk last, so there is no webhook.
- **History (built):** Free and unpaid teams see chats active in the last 30 days. It filters by `updatedAt` when reading and needs no column.
