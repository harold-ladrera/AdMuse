import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/workspace-skeleton";
import { requireUserId } from "@/lib/auth";
import { getChat } from "@/lib/data/studio";
import { formatTime } from "@/lib/format";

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
  const userId = await requireUserId();
  const { chatId } = await params;
  const parsedId = chatIdSchema.safeParse(chatId);
  if (!parsedId.success) notFound();

  // Missing, deleted and someone else's look the same.
  const chat = await getChat(userId, parsedId.data);
  if (!chat) notFound();

  const messages = chat.messages.map((message) => ({ ...message, timeLabel: formatTime(message.createdAt) }));
  return <ChatWorkspace key={chat.id} chat={{ ...chat, messages }} />;
}
