"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { cx, focusRing } from "./cx";
import { Input } from "./input";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type" | "icon" | "trailing">;

/** A password field with a show and hide toggle. */
export function PasswordInput({ disabled, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <Input
      {...props}
      disabled={disabled}
      type={visible ? "text" : "password"}
      icon={Lock}
      trailing={
        <button
          type="button"
          disabled={disabled}
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((v) => !v)}
          className={cx(
            "-mr-2 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-mint-soft disabled:cursor-not-allowed [&_svg]:size-5",
            focusRing,
          )}
        >
          <Icon aria-hidden strokeWidth={1.75} />
        </button>
      }
    />
  );
}
