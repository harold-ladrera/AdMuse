import { CornerFrame } from "@/components/ui/corner-frame";
import { Logo } from "@/components/ui/logo";
import { MediaFrame } from "@/components/ui/media-frame";

/** The user's own photo, large, in a camera frame. Their initial when they have none. Decorative: the small photo has the name. */
export function Portrait({ photoUrl, initial }: { photoUrl: string | null; initial: string }) {
  return (
    <CornerFrame className="p-6">
      <div className="relative aspect-376/446">
        {photoUrl ? (
          <MediaFrame src={largePhoto(photoUrl)} alt="" sizes="376px" radius="xl" priority className="size-full" />
        ) : (
          <div
            aria-hidden
            className="flex size-full items-center justify-center rounded-xl bg-mint font-display text-specimen font-bold text-ink"
          >
            {initial}
          </div>
        )}
        {photoUrl && <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 rounded-b-xl bg-linear-to-t from-ink/60 to-transparent" />}
        <div
          aria-hidden
          className={`absolute inset-x-5 bottom-4 flex items-end justify-between font-mono text-body uppercase ${photoUrl ? "text-cream" : "text-ink"}`}
        >
          <span>
            AdMuse
            <br />
            Creative
            <br />
            Profile
          </span>
          <Logo withWordmark={false} tone="current" className="origin-bottom-right scale-75" />
        </div>
      </div>
    </CornerFrame>
  );
}

/** Clerk resizes its photos by query. */
export function largePhoto(url: string, width = 800): string {
  const sized = new URL(url);
  sized.searchParams.set("width", String(width));
  return sized.toString();
}
