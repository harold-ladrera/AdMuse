"use client";

import { PanelLeft } from "lucide-react";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { IconButton } from "@/components/ui/icon-button";
import { useOpenChats } from "./studio-shell";

export type PhoneView = "chat" | "preview";

const VIEWS = [
  { value: "chat", label: "Chat" },
  { value: "preview", label: "Preview" },
];

type PhoneBarProps = {
  title: string;
  /** The Chat / Preview switch, shown below 768 px. Leave out to hide it. */
  view?: PhoneView;
  onViewChange?: (view: PhoneView) => void;
};

/**
 * Above the panels below 1280 px: open the chat list, the chat's title, and
 * on phones the Chat / Preview switch. From 1280 px only the title remains,
 * for screen readers.
 */
export function PhoneBar({ title, view, onViewChange }: PhoneBarProps) {
  const openChats = useOpenChats();

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 xl:mb-0">
      <span className="xl:hidden">
        <IconButton icon={PanelLeft} label="Open chats" onClick={openChats} />
      </span>
      <h1 className="min-w-0 flex-1 truncate font-display text-h2 text-ink xl:sr-only">{title}</h1>
      {view && onViewChange && (
        <span className="w-full md:hidden">
          <ChoiceGroup
            name="phone-view"
            label="Show"
            options={VIEWS}
            value={view}
            onChange={(value) => onViewChange(value as PhoneView)}
          />
        </span>
      )}
    </div>
  );
}
