import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "ghost";
export type ButtonSize = "md" | "sm";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
};

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  ghost: "bg-brand-tint text-brand-dark hover:bg-brand-tint-hover",
};

const sizes: Record<ButtonSize, string> = {
  md: "px-6 py-3 text-base [&_svg]:size-[18px]",
  sm: "px-4 py-2 text-sm [&_svg]:size-4",
};

// Shared with any non-<button> element (e.g. a Next Link) that needs to
// look like a Button — a <button> can't wrap navigation semantics, so
// styled links build their className with this instead of rendering
// <Button> around an <a>.
export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return cn(base, variants[variant], sizes[size], fullWidth && "w-full", className);
}

export default function Button({
  variant = "primary",
  size = "md",
  fullWidth,
  className,
  ...props
}: ButtonProps) {
  return (
    <button className={buttonClasses({ variant, size, fullWidth, className })} {...props} />
  );
}
