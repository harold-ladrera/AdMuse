import { User } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { Logo } from "@/components/ui/logo";

export type Sender = { name: string; isYou: boolean };

type MessageProps = {
  role: "user" | "assistant";
  /** Who wrote a prompt in a team. Null in Personal, where it is always you. */
  sender: Sender | null;
  text: string;
  createdAt: string;
  timeLabel: string;
  /** Shown under the bubble, such as the message's variations. */
  children?: ReactNode;
};

/** One chat message: an avatar, a bubble with the time, and what it produced. */
export function Message({ role, sender, text, createdAt, timeLabel, children }: MessageProps) {
  return (
    <li className="flex items-start gap-3 sm:gap-4">
      <span
        className={cx(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          role === "user" ? "bg-mint text-ink" : "border border-line-soft bg-surface [&_svg]:h-3 [&_svg]:w-6.5",
        )}
      >
        {sender ? (
          <span aria-hidden className="font-display text-label font-bold">
            {sender.name.charAt(0).toUpperCase()}
          </span>
        ) : role === "user" ? (
          <>
            <User aria-hidden strokeWidth={1.75} className="size-5" />
            <span className="sr-only">You</span>
          </>
        ) : (
          <Logo withWordmark={false} />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {sender && (
          <p className="-mb-2 truncate text-caption text-ink-muted">{sender.isYou ? "You" : sender.name}</p>
        )}
        <div className="flex items-end justify-between gap-4 rounded-lg border border-line-soft bg-surface px-4 py-3.5 sm:px-5">
          <p className="min-w-0 whitespace-pre-line text-body text-ink">{text}</p>
          <time dateTime={createdAt} className="shrink-0 font-mono text-caption text-ink-muted">
            {timeLabel}
          </time>
        </div>
        {children}
      </div>
    </li>
  );
}
