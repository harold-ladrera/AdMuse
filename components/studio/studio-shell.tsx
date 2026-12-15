"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Sheet } from "@/components/ui/sheet";
import { StudioPanel } from "./studio-panel";

const OpenChatsContext = createContext<() => void>(() => {});

/** Opens the chat list drawer (phones and tablets). */
export function useOpenChats() {
  return useContext(OpenChatsContext);
}

type StudioShellProps = {
  /** The chat list. Shown as a panel from 1280 px, and in a drawer below that. */
  chatList: ReactNode;
  children: ReactNode;
};

export function StudioShell({ chatList, children }: StudioShellProps) {
  const [open, setOpen] = useState(false);

  return (
    <OpenChatsContext value={() => setOpen(true)}>
      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[308fr_1081fr]">
        <div className="hidden min-h-0 min-w-0 xl:flex">
          <StudioPanel aria-label="Chats" className="flex-1">
            {chatList}
          </StudioPanel>
        </div>

        <Sheet open={open} onClose={() => setOpen(false)} label="Chats" className="xl:hidden">
          {/* Any link inside (a chat, New chat) navigates, so close the drawer. */}
          <div
            className="flex flex-1 flex-col"
            onClickCapture={(event) => {
              if ((event.target as HTMLElement).closest("a")) setOpen(false);
            }}
          >
            {chatList}
          </div>
        </Sheet>

        <div className="flex min-h-0 min-w-0 flex-col">{children}</div>
      </div>
    </OpenChatsContext>
  );
}
