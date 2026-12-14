"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

type LoadErrorProps = {
  title: string;
  error: unknown;
  retry: () => void;
};

/** What a data page shows when a read fails, with a way to try again. */
export function LoadError({ title, error, retry }: LoadErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <TriangleAlert aria-hidden strokeWidth={1.75} className="size-8 text-danger" />
      <h2 className="font-display text-h2 text-ink">{title}</h2>
      <p className="max-w-sm text-body text-ink-muted">Something went wrong on our side. Try again in a moment.</p>
      <Button variant="secondary" icon={RotateCcw} onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
