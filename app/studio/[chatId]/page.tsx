import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { WorkspaceUpgrade } from "@/components/billing/workspace-upgrade";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/workspace-skeleton";
import { requireMember } from "@/lib/auth";
import { getSenderNames } from "@/lib/data/people";
import { getChat, getUsage } from "@/lib/data/studio";
import { formatTime } from "@/lib/format";
import { isTeam } from "@/lib/workspace";

/** Seconds. Ads are made in after(), within the action's own request. */
export const maxDuration = 120;

const chatIdSchema = z.uuid();

export default function ChatPage({ params }: PageProps<"/studio/[chatId]">) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <ChatLoader params={params} />
    </Suspense>
  );
}

async function ChatLoader({ params }: Pick<PageProps<"/studio/[chatId]">, "params">) {
  const member = await requireMember();
  const { chatId } = await params;
  const parsedId = chatIdSchema.safeParse(chatId);
  if (!parsedId.success) notFound();

  // Missing, deleted, hidden by the plan and another workspace's look the same.
  const chat = await getChat(member.workspaceId, parsedId.data, member.entitlements);
  if (!chat) notFound();

  const inTeam = isTeam(member);
  const [nameOf, usage] = await Promise.all([
    getSenderNames(inTeam ? chat.messages.flatMap((message) => message.senderId ?? []) : []),
    getUsage(member.workspaceId, member.entitlements),
  ]);
  const messages = chat.messages.map((message) => ({
    ...message,
    timeLabel: formatTime(message.createdAt),
    sender:
      inTeam && message.senderId
        ? { name: nameOf(message.senderId), isYou: message.senderId === member.userId }
        : null,
  }));
  return (
    <ChatWorkspace
      key={chat.id}
      chat={{ ...chat, messages }}
      inTeam={inTeam}
      usage={usage}
      maxVariations={member.entitlements.maxVariations}
      hd={member.entitlements.hdDownload}
      upgrade={member.canBuy && <WorkspaceUpgrade plan={member.entitlements.plan} />}
    />
  );
}
