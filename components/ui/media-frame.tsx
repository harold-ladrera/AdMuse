import Image from "next/image";
import { cx } from "./cx";

const radii = { md: "rounded-md", lg: "rounded-lg", xl: "rounded-xl" };

type MediaFrameProps = {
  src: string;
  alt: string;
  /** Responsive sizes hint for next/image, such as "(min-width: 1280px) 130px, 33vw". */
  sizes: string;
  /** Shows the teal glow used for the chosen image. */
  selected?: boolean;
  priority?: boolean;
  /** Width divided by height, for shapes that come from data, such as a chosen crop. */
  aspectRatio?: number;
  /** Corner radius: md for small list thumbnails, lg for thumbnails, xl for hero images. */
  radius?: "md" | "lg" | "xl";
  /** Set the size or aspect here, such as "aspect-square w-32". */
  className?: string;
};

/** An image in a rounded frame that crops to fill. */
export function MediaFrame({
  src,
  alt,
  sizes,
  selected,
  priority,
  aspectRatio,
  radius = "lg",
  className,
}: MediaFrameProps) {
  return (
    <div
      className={cx(
        "relative overflow-hidden bg-mist transition-shadow duration-150",
        radii[radius],
        selected && "shadow-glow-teal",
        className,
      )}
      style={aspectRatio ? { aspectRatio } : undefined}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        // Remote images are signed Cloudinary URLs, already sized. Next.js would
        // keep its own copies of private photos on our server.
        unoptimized={src.startsWith("https://")}
        className="object-cover"
      />
    </div>
  );
}
