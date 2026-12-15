import { Plus, User, Users } from "lucide-react";
import Link from "next/link";
import { AccountButton } from "@/components/account/account-button";
import { WorkspaceName } from "@/components/account/workspace-name";
import { Barcode } from "@/components/ui/barcode";
import { ButtonLink } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/cx";
import { Divider } from "@/components/ui/divider";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChatSummary } from "@/lib/data/studio-types";
import { FREE_HISTORY_DAYS } from "@/lib/plans";
import { ChatListRow } from "./chat-list-row";

type ChatListProps = {
  /** The plan hides older chats. */
  hasHidden: boolean;
  /** A team is open, not Personal. */
  inTeam: boolean;
  /** Each chat with its time already formatted on the server. */
  chats: Array<ChatSummary & { timeLabel: string }>;
};

/** The left panel: New chat, then the open workspace's recent chats, newest first. */
export function ChatList({ chats, inTeam, hasHidden }: ChatListProps) {
  const Icon = inTeam ? Users : User;
  return (
    <ChatListFrame
      workspace={
        <p className="flex items-center gap-2 px-1 text-label font-semibold text-ink">
          <Icon aria-hidden strokeWidth={1.75} className="size-5 shrink-0" />
          <span className="min-w-0 truncate">
            <WorkspaceName />
          </span>
        </p>
      }
    >
      {chats.length === 0 ? (
        <div className="flex flex-col gap-1 px-1 py-4">
          <p className="text-body text-ink">
            {inTeam ? (
              <>
                No chats in <WorkspaceName /> yet.
              </>
            ) : (
              "No chats yet."
            )}
          </p>
          <p className="text-caption text-ink-muted">Start one with New chat.</p>
        </div>
      ) : (
        <ul className="-mx-2 flex flex-col divide-y divide-line-soft">
          {chats.map((chat) => (
            <ChatListRow key={chat.id} chat={chat} inTeam={inTeam} />
          ))}
        </ul>
      )}
      {hasHidden && (
        <p className="px-1 py-4 text-caption text-ink-muted">
          Chats older than {FREE_HISTORY_DAYS} days are hidden.{" "}
          <Link href="/pricing" className={cx("rounded-sm text-ink underline underline-offset-2", focusRing)}>
            Upgrade to see them
          </Link>
        </p>
      )}
    </ChatListFrame>
  );
}

export function ChatListSkeleton() {
  return (
    <ChatListFrame workspace={<Skeleton className="h-5 w-24" />}>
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

function ChatListFrame({ workspace, children }: { workspace: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 pt-6">
      <ButtonLink href="/studio" variant="ghost" size="lg" icon={Plus} className="w-full border border-teal">
        New chat
      </ButtonLink>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {workspace}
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
