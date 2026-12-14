import Image from "next/image";
import { cx } from "./cx";

type AvatarProps = {
  /** Image URL. Without one, the first letter of the name shows instead. */
  src?: string;
  name: string;
  /** Set the size here, such as "size-10 lg:size-13". */
  className: string;
};

export function Avatar({ src, name, className }: AvatarProps) {
  const classes = cx(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint font-display text-label font-bold text-ink",
    className,
  );

  if (!src) {
    return (
      <span role="img" aria-label={name} className={classes}>
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }

  // 104 px covers the largest avatar (52 px) at 2x density.
  return <Image src={src} alt={name} width={104} height={104} className={cx(classes, "object-cover")} />;
}
