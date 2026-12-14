"use client";

import { LoadError } from "@/components/studio/load-error";

/** A failed read in a layout, such as the studio's header or chat list. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 flex-col">
      <LoadError title="Couldn't load your studio" error={error} retry={retry} />
    </main>
  );
}
