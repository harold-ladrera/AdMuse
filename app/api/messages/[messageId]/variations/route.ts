import { after } from "next/server";
import { z } from "zod";
import { requireMemberOrNull } from "@/lib/auth";
import { getMessageVariations } from "@/lib/data/studio";
import { recoverJobs, STALE_MS } from "@/lib/jobs/recover";

export const maxDuration = 120;

const messageIdSchema = z.uuid();
const noStore = { "Cache-Control": "private, no-store" };

/** One message's tiles. The studio asks every 2 s while any of them is waiting or generating. */
export async function GET(_request: Request, { params }: RouteContext<"/api/messages/[messageId]/variations">) {
  const member = await requireMemberOrNull();
  if (!member) return Response.json({ error: "Sign in first." }, { status: 401, headers: noStore });

  const messageId = messageIdSchema.safeParse((await params).messageId);
  const found = messageId.success ? await getMessageVariations(member.workspaceId, messageId.data, member.entitlements) : null;
  // Missing, deleted and another workspace's look the same.
  if (!found) return Response.json({ error: "Not found." }, { status: 404, headers: noStore });

  const stale = found.liveJobs.filter((job) => Date.now() - job.since.getTime() > STALE_MS);
  if (stale.length > 0) after(() => recoverJobs(member.workspaceId, stale));
  return Response.json({ variations: found.variations }, { headers: noStore });
}
