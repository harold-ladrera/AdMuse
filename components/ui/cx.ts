/**
 * Joins class names, skipping false, null and undefined. It does not merge
 * conflicts, so a component's className may only add utilities, never
 * override its own (wrap the component to hide or resize it instead).
 */
export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/** Keyboard focus ring shared by every interactive component. Don't add outline-none: in Tailwind 4 it hides this ring too. */
export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-strong";

/** Press, disabled and transition behaviour shared by buttons and pills. */
export const pressable =
  "transition-[background-color,border-color,box-shadow,color,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";
