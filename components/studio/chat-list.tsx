import { Plus } from "lucide-react";
import { AccountButton } from "@/components/account/account-button";
import { Barcode } from "@/components/ui/barcode";
import { ButtonLink } from "@/components/ui/button";
import { Divider } from "@/components/ui/divider";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChatSummary } from "@/lib/data/studio-types";
import { ChatListRow } from "./chat-list-row";

type ChatListProps = {
  /** Each chat with its time already formatted on the server. */
  chats: Array<ChatSummary & { timeLabel: string }>;
};

/** The left panel: New chat, then recent chats, newest first. */
export function ChatList({ chats }: ChatListProps) {
  return (
    <ChatListFrame>
      {chats.length === 0 ? (
        <div className="flex flex-col gap-1 px-1 py-4">
          <p className="text-body text-ink">No chats yet.</p>
          <p className="text-caption text-ink-muted">Start one with New chat.</p>
        </div>
      ) : (
        <ul className="-mx-2 flex flex-col divide-y divide-line-soft">
          {chats.map((chat) => (
            <ChatListRow key={chat.id} chat={chat} />
          ))}
        </ul>
      )}
    </ChatListFrame>
  );
}

export function ChatListSkeleton() {
  return (
    <ChatListFrame>
      <ul aria-label="Loading chats" className="flex flex-col gap-6 py-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="flex items-center gap-4">
            <Skeleton className="size-16 shrink-0" />
            <span className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-12" />
            </span>
          </li>
        ))}
      </ul>
    </ChatListFrame>
  );
}

function ChatListFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 pt-6">
      <ButtonLink href="/studio" variant="ghost" size="lg" icon={Plus} className="w-full border border-teal">
        New chat
      </ButtonLink>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <h2 className="px-1 font-mono text-label uppercase text-ink-muted">Recent</h2>
        <Divider />
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
      <div className="flex shrink-0 flex-col gap-4">
        <Divider />
        <AccountButton variant="row" />
        <Barcode className="h-4 w-32" />
      </div>
    </div>
  );
}
