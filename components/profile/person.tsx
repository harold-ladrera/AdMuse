import { Calendar } from "lucide-react";
import { MediaFrame } from "@/components/ui/media-frame";
import type { Profile } from "@/lib/data/profile";
import { formatMonth } from "@/lib/format";
import { EditPhotoButton, EditProfileButton } from "./clerk-actions";
import { largePhoto } from "./portrait";

/** Who is signed in. Null when Clerk didn't answer: its own screen may still open. */
export function Person({ profile }: { profile: Profile | null }) {
  const title = profile && (profile.name || profile.email);
  return (
    <section aria-label="You" className="flex flex-col gap-6 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-5 sm:gap-9">
        <div className="relative shrink-0">
          {profile?.photoUrl ? (
            <MediaFrame src={largePhoto(profile.photoUrl, 300)} alt={`Photo of ${title}`} sizes="124px" radius="xl" className="size-24 sm:size-31" />
          ) : (
            <div aria-hidden className="flex size-24 items-center justify-center rounded-xl bg-mint font-display text-display-sm text-ink sm:size-31">
              {title ? title.charAt(0).toUpperCase() : "?"}
            </div>
          )}
          <span className="absolute -right-2 -bottom-1">
            <EditPhotoButton />
          </span>
        </div>
        {profile ? (
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="truncate font-display text-h2 font-bold text-ink sm:text-sample">{title}</h2>
            {profile.name && <p className="truncate text-body text-ink">{profile.email}</p>}
            <p className="flex items-center gap-3 text-body text-ink">
              <Calendar aria-hidden strokeWidth={1.75} className="size-5 shrink-0" />
              Member since {formatMonth(profile.joinedAt)}
            </p>
          </div>
        ) : (
          <p role="status" className="text-body text-ink-muted">
            We couldn&apos;t load your details. Try again in a moment.
          </p>
        )}
      </div>
      <EditProfileButton />
    </section>
  );
}
