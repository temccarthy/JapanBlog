import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost";
  size?: "md" | "sm";
  fullWidth?: boolean;
};

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:shrink-0";

const variants = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  ghost: "bg-brand-tint text-brand-dark hover:bg-brand-tint-hover",
};

const sizes = {
  md: "px-6 py-3 text-base [&_svg]:size-[18px]",
  sm: "px-4 py-2 text-sm [&_svg]:size-4",
};

export default function Button({
  variant = "primary",
  size = "md",
  fullWidth,
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      className={[
        base,
        variants[variant],
        sizes[size],
        fullWidth ? "w-full" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
