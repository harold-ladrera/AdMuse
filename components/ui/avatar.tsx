import Image from "next/image";
import { cx } from "./cx";

type AvatarProps = {
  /** Image URL. Without one, the first letter of the name shows instead. */
  src?: string;
  name: string;
  /** Size in px; the image is requested at this size. */
  size?: number;
  className?: string;
};

export function Avatar({ src, name, size = 52, className }: AvatarProps) {
  const classes = cx(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint font-display font-bold text-ink",
    className,
  );

  if (!src) {
    return (
      <span
        role="img"
        aria-label={name}
        className={classes}
        style={{ width: size, height: size, fontSize: size * 0.4 }}
      >
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <Image
      src={src}
      alt={name}
      width={size}
      height={size}
      className={cx(classes, "object-cover")}
    />
  );
}
