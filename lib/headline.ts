/** Rules for an ad's headline. Plain data and text, safe for the browser. */
export const HEADLINE_MAX = 80;

export const HEADLINE_POSITIONS = ["top", "middle", "bottom"] as const;
export type HeadlinePosition = (typeof HEADLINE_POSITIONS)[number];

export type Headline = { text: string; position: HeadlinePosition };

/** One line, with single spaces. */
export function tidyHeadline(text: string): string {
  return text.normalize("NFC").replace(/[\s\p{Cc}]+/gu, " ").trim();
}

/**
 * True when the headline's font has every character. Cloudinary fails the whole
 * image on one it can't draw, such as an emoji, so this is checked before saving.
 */
export function canDrawHeadline(text: string): boolean {
  return /^[ -~À-ÖØ-öø-ſƠơƯưẠ-ỹ¡¿«»“”‘’„…–—•·°©®™€£¥¢×]*$/u.test(text);
}
