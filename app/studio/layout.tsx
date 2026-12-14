import type { Metadata } from "next";
import { Suspense } from "react";
import { TopNav } from "@/components/ui/top-nav";
import { ChatList, ChatListSkeleton } from "@/components/studio/chat-list";
import { StudioShell } from "@/components/studio/studio-shell";
import { requireUserId } from "@/lib/auth";
import { getUsage, listChats } from "@/lib/data/studio";
import { formatChatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Studio · AdMuse",
};

// Placeholder until Clerk: identity is never stored by us (AGENTS.md).
const PLACEHOLDER_USER = { name: "Placeholder avatar", avatarSrc: "/design-system/avatar.png" };

export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  return (
    <div className="mx-auto flex w-full max-w-362 flex-1 flex-col gap-4 p-4 sm:px-6 xl:h-dvh xl:gap-8 xl:py-5">
      <Suspense fallback={<TopNav active="studio" credits={null} user={PLACEHOLDER_USER} />}>
        <StudioHeader />
      </Suspense>
      <StudioShell
        chatList={
          <Suspense fallback={<ChatListSkeleton />}>
            <RecentChats />
          </Suspense>
        }
      >
        {children}
      </StudioShell>
    </div>
  );
}

async function StudioHeader() {
  const userId = await requireUserId();
  const usage = await getUsage(userId);
  return <TopNav active="studio" credits={usage.remaining} user={PLACEHOLDER_USER} />;
}

async function RecentChats() {
  const userId = await requireUserId();
  const chats = await listChats(userId);
  // requireUserId awaited connection(), so reading the clock is per request.
  const now = new Date();
  return <ChatList chats={chats.map((chat) => ({ ...chat, timeLabel: formatChatDate(chat.updatedAt, now) }))} />;
}
