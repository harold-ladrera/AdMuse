/**
 * npm run clean:chats
 *
 * Erases the files and rows of chats deleted more than 35 days ago. Without
 * `-- --yes` it only lists them. Safe to run again after a failure.
 */
import "dotenv/config";
import { cleanChat, eraseBefore } from "../lib/account/clean-chats";
import { findChatsToErase, findFiles } from "../lib/data/deletes";
import { db } from "../prisma/db";

async function main() {
  const before = eraseBefore();
  const chats = await findChatsToErase(before);
  const erase = process.argv.includes("--yes");
  console.log(`${chats.length} chat(s) deleted before ${before.toISOString()}.`);
  for (const chat of chats) {
    if (!erase) {
      const files = new Set((await findFiles({ workspaceId: chat.workspaceId, chatId: chat.id })).map((file) => file.publicId));
      console.log(`  ${chat.id}: up to ${files.size} file(s)`);
      continue;
    }
    try {
      console.log(`  ${(await cleanChat(chat, before)) ? "✓ erased" : "- skipped, it has running ads or was brought back"} ${chat.id}`);
    } catch (error) {
      process.exitCode = 1;
      console.error(`  ✗ ${chat.id}: some files may be left. Run this again.`, error);
    }
  }
  if (!erase && chats.length > 0) console.log("\nNothing was erased. Run `npm run clean:chats -- --yes` to erase them.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
