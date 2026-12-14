import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/workspace-skeleton";
import { requireUserId } from "@/lib/auth";
import { getChat } from "@/lib/data/studio";
import { formatTime } from "@/lib/format";

// Chat ids are lowercase letters, digits and dashes. zod replaces this with the database plan.
const CHAT_ID = /^[a-z0-9-]{1,64}$/;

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
  if (!CHAT_ID.test(chatId)) notFound();

  // Missing and someone else's look the same.
  const chat = await getChat(userId, chatId);
  if (!chat) notFound();

  const messages = chat.messages.map((message) => ({ ...message, timeLabel: formatTime(message.createdAt) }));
  return <ChatWorkspace key={chat.id} chat={{ ...chat, messages }} />;
}
