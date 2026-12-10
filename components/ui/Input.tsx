"use client";

import React, { useId } from "react";
import { OctagonAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export function Input({
  label,
  hint,
  error,
  leftIcon,
  rightSlot,
  required,
  className,
  id,
  ...props
}: InputProps) {
  const reactId = useId();
  const inputId = id ?? reactId;
  const descId = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-xs sm:text-sm font-medium text-gray-700">
          {label}
          {required && <span className="ml-0.5 text-[var(--danger)]">*</span>}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={descId}
          className={cn(
            "min-h-[44px] sm:min-h-[40px] w-full rounded-[var(--radius-md)] border bg-white px-3 py-2",
            "text-base sm:text-sm text-gray-900 placeholder:text-gray-500",
            "transition-colors duration-150",
            "disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed",
            error ? "border-[var(--danger)]" : "border-[var(--gray-300)] hover:border-gray-400",
            Boolean(leftIcon) && "pl-10",
            Boolean(rightSlot) && "pr-11",
            className
          )}
          {...props}
        />
        {rightSlot && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
            {rightSlot}
          </div>
        )}
      </div>
      {error && (
        <p id={`${inputId}-error`} role="alert" className="flex items-center gap-1.5 text-xs text-[var(--danger)]">
          <OctagonAlert size={13} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {!error && hint && (
        <p id={`${inputId}-hint`} className="text-xs text-gray-500">
          {hint}
        </p>
      )}
    </div>
  );
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Select({
  label,
  hint,
  error,
  required,
  className,
  id,
  children,
  ...props
}: SelectProps) {
  const reactId = useId();
  const selectId = id ?? reactId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-xs sm:text-sm font-medium text-gray-700">
          {label}
          {required && <span className="ml-0.5 text-[var(--danger)]">*</span>}
        </label>
      )}
      <select
        id={selectId}
        required={required}
        aria-invalid={Boolean(error)}
        className={cn(
          "min-h-[44px] sm:min-h-[40px] w-full rounded-[var(--radius-md)] border bg-white px-3 py-2",
          "text-base sm:text-sm text-gray-900",
          "disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed",
          error ? "border-[var(--danger)]" : "border-[var(--gray-300)] hover:border-gray-400",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-[var(--danger)]">
          <OctagonAlert size={13} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {!error && hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Textarea({
  label,
  hint,
  error,
  required,
  className,
  id,
  rows = 3,
  ...props
}: TextareaProps) {
  const reactId = useId();
  const textareaId = id ?? reactId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={textareaId} className="text-xs sm:text-sm font-medium text-gray-700">
          {label}
          {required && <span className="ml-0.5 text-[var(--danger)]">*</span>}
        </label>
      )}
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        className={cn(
          "w-full rounded-[var(--radius-md)] border bg-white px-3 py-2.5",
          "text-base sm:text-sm text-gray-900 placeholder:text-gray-500",
          "disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed",
          error ? "border-[var(--danger)]" : "border-[var(--gray-300)] hover:border-gray-400",
          className
        )}
        {...props}
      />
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-[var(--danger)]">
          <OctagonAlert size={13} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {!error && hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}
