"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { cx, focusRing } from "@/components/ui/cx";
import { MediaFrame } from "@/components/ui/media-frame";
import { RowMenu } from "@/components/ui/row-menu";
import type { ChatSummary } from "@/lib/data/studio-types";
import { DeleteChatDialog } from "./delete-chat-dialog";

type ChatListRowProps = {
  chat: ChatSummary & { timeLabel: string };
  inTeam: boolean;
};

/** One chat in the list. The open chat is highlighted in mint. */
export function ChatListRow({ chat, inTeam }: ChatListRowProps) {
  const [deleting, setDeleting] = useState(false);
  // Inside app/studio/layout, the segment is the open chat's id.
  const active = useSelectedLayoutSegment() === chat.id;

  return (
    <li className="py-1">
      <div
        className={cx(
          "flex items-center gap-2 rounded-lg pr-2 transition-colors duration-150",
          active ? "bg-mint" : "hover:bg-mint-soft",
        )}
      >
        <Link
          href={`/studio/${chat.id}`}
          aria-current={active ? "page" : undefined}
          className={cx("flex min-w-0 flex-1 items-center gap-4 rounded-lg p-2", focusRing)}
        >
          {chat.thumbnail ? (
            <MediaFrame
              src={chat.thumbnail.thumbSrc}
              alt=""
              sizes="64px"
              radius="md"
              className="size-16 shrink-0"
            />
          ) : (
            <span aria-hidden className="size-16 shrink-0 rounded-md bg-mist" />
          )}
          <span className="flex min-w-0 flex-col gap-1">
            <span className="truncate text-body font-medium text-ink">{chat.title}</span>
            <time dateTime={chat.updatedAt} className="font-mono text-caption text-ink-muted">
              {chat.timeLabel}
            </time>
          </span>
        </Link>
        <RowMenu
          label={`More for ${chat.title}`}
          items={[{ label: "Delete chat", icon: Trash2, onSelect: () => setDeleting(true) }]}
        />
      </div>
      <DeleteChatDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        chat={chat}
        isOpenChat={active}
        inTeam={inTeam}
      />
    </li>
  );
}
