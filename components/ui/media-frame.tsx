import Image from "next/image";
import { cx } from "./cx";

type MediaFrameProps = {
  src: string;
  alt: string;
  /** Responsive sizes hint for next/image, such as "(min-width: 1280px) 130px, 33vw". */
  sizes: string;
  /** Shows the teal glow used for the chosen image. */
  selected?: boolean;
  priority?: boolean;
  /** Corner radius: lg for thumbnails, xl for hero images. */
  radius?: "lg" | "xl";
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
  radius = "lg",
  className,
}: MediaFrameProps) {
  return (
    <div
      className={cx(
        "relative overflow-hidden bg-mist transition-shadow duration-150",
        radius === "lg" ? "rounded-lg" : "rounded-xl",
        selected && "shadow-glow-teal",
        className,
      )}
    >
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
    </div>
  );
}
