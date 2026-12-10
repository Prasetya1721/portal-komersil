"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white border-transparent shadow-[var(--shadow-sm)]",
  secondary:
    "bg-white hover:bg-gray-50 text-gray-900 border-[var(--gray-300)] shadow-[var(--shadow-sm)]",
  tertiary:
    "bg-transparent hover:bg-[var(--brand-blue-50)] text-[var(--primary)] border-transparent",
  danger:
    "bg-[var(--danger)] hover:opacity-95 text-white border-transparent shadow-[var(--shadow-sm)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[38px] sm:min-h-[34px] px-3 text-xs",
  md: "min-h-[44px] sm:min-h-[40px] px-4 text-sm",
  lg: "min-h-[46px] px-5 text-sm",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  loadingText,
  leftIcon,
  rightIcon,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] border font-medium",
        "transition-colors duration-150 cursor-pointer",
        "disabled:opacity-55 disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin shrink-0" /> : leftIcon}
      <span>{loading && loadingText ? loadingText : children}</span>
      {!loading && rightIcon}
    </button>
  );
}
