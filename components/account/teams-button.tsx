"use client";

import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { TeamsSheet } from "./teams-sheet";

type TeamsButtonProps = Pick<ButtonProps, "variant" | "size" | "children"> & {
  /** Where to go once another workspace is open. */
  returnTo: string;
};

/** Opens "Your teams", to switch or create one. */
export function TeamsButton({ returnTo, ...button }: TeamsButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...button} onClick={() => setOpen(true)} />
      <TeamsSheet open={open} onClose={() => setOpen(false)} returnTo={returnTo} />
    </>
  );
}
