import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountButton } from "@/components/account/account-button";
import { WorkspaceSync } from "@/components/account/workspace-sync";
import { TopNav } from "@/components/ui/top-nav";
import { ChatList, ChatListSkeleton } from "@/components/studio/chat-list";
import { StudioShell } from "@/components/studio/studio-shell";
import { requireMember } from "@/lib/auth";
import { getUsage, listChats } from "@/lib/data/studio";
import { formatChatDate } from "@/lib/format";
import { isTeam } from "@/lib/workspace";

export const metadata: Metadata = {
  title: "Studio · AdMuse",
};

export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  return (
    <div className="mx-auto flex w-full max-w-362 flex-1 flex-col gap-4 p-4 sm:px-6 xl:h-dvh xl:flex-none xl:gap-8 xl:py-5">
      <Suspense fallback={<TopNav active="studio" usage={null} account={<AccountButton variant="avatar" />} />}>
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
  const member = await requireMember();
  const usage = await getUsage(member.workspaceId, member.entitlements);
  return <TopNav active="studio" usage={usage} account={<AccountButton variant="avatar" />} />;
}

async function RecentChats() {
  const member = await requireMember();
  const { chats, hasHidden } = await listChats(member.workspaceId, member.entitlements);
  // requireMember read the request (auth()), so reading the clock is per request.
  const now = new Date();
  return (
    <>
      <WorkspaceSync shown={member.workspaceId} />
      <ChatList
        inTeam={isTeam(member)}
        hasHidden={hasHidden}
        chats={chats.map((chat) => ({ ...chat, timeLabel: formatChatDate(chat.updatedAt, now) }))}
      />
    </>
  );
}
