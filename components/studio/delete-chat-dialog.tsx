"use client";

import { useState, useTransition } from "react";
import { removeChat } from "@/app/studio/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type DeleteChatDialogProps = {
  open: boolean;
  onClose: () => void;
  chat: { id: string; title: string };
  /** This chat is on screen, so the user has to land somewhere else. */
  isOpenChat: boolean;
  inTeam: boolean;
};

export function DeleteChatDialog({ open, onClose, chat, isOpenChat, inTeam }: DeleteChatDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    setError(null);
    onClose();
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      // On success the row disappears, and this dialog with it.
      const result = await removeChat({ chatId: chat.id, isOpenChat });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      busy={pending}
      title="Delete this chat?"
      actions={
        <>
          <Button variant="secondary" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button variant="danger" loading={pending} onClick={confirm}>
            Delete chat
          </Button>
        </>
      }
    >
      <p className="line-clamp-2 font-medium text-ink">{chat.title}</p>
      <p>
        It disappears now, with all its ads{inTeam && ", for everyone in the team"}. Its files are kept for about a month,
        then erased. Generations you spent don&apos;t come back.
      </p>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </Dialog>
  );
}
