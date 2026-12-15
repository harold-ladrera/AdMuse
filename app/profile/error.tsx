"use client";

import { LoadError } from "@/components/studio/load-error";

/** A failed database read on the profile page. Clerk not answering has its own fallbacks. */
export default function ProfileError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 flex-col">
      <LoadError title="Couldn't load your profile" error={error} retry={retry} />
    </main>
  );
}
