"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { Ellipsis } from "lucide-react";
import { cx, focusRing } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/icon-button";
import { MediaFrame } from "@/components/ui/media-frame";
import type { ChatSummary } from "@/lib/data/studio-types";

type ChatListRowProps = {
  chat: ChatSummary & { timeLabel: string };
};

/** One chat in the list. The open chat is highlighted in mint. */
export function ChatListRow({ chat }: ChatListRowProps) {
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
        <IconButton
          icon={Ellipsis}
          label={`More for ${chat.title} (rename and delete arrive with the database)`}
          appearance="bare"
          size="sm"
          disabled
        />
      </div>
    </li>
  );
}
