import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/workspace-skeleton";
import { requireCaller } from "@/lib/auth";
import { getSenderNames } from "@/lib/data/people";
import { getChat } from "@/lib/data/studio";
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
  const caller = await requireCaller();
  const { chatId } = await params;
  const parsedId = chatIdSchema.safeParse(chatId);
  if (!parsedId.success) notFound();

  // Missing, deleted and another workspace's look the same.
  const chat = await getChat(caller.workspaceId, parsedId.data);
  if (!chat) notFound();

  const inTeam = isTeam(caller);
  const nameOf = await getSenderNames(inTeam ? chat.messages.flatMap((message) => message.senderId ?? []) : []);
  const messages = chat.messages.map((message) => ({
    ...message,
    timeLabel: formatTime(message.createdAt),
    sender:
      inTeam && message.senderId
        ? { name: nameOf(message.senderId), isYou: message.senderId === caller.userId }
        : null,
  }));
  return <ChatWorkspace key={chat.id} chat={{ ...chat, messages }} inTeam={inTeam} />;
}
