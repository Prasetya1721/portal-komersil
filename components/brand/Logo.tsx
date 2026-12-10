import React from "react";
import { cn } from "@/lib/utils";

type LogoVariant = "color" | "white" | "mark";
type LogoSize = "sm" | "md" | "lg";

interface LogoProps {
  variant?: LogoVariant;
  size?: LogoSize;
  showBranchTag?: boolean;
  className?: string;
}

const HEIGHT_MAP: Record<LogoSize, number> = {
  sm: 28,
  md: 34,
  lg: 42,
};

/**
 * Satu-satunya komponen resmi untuk me-render logo BKI, IDSurvey, dan Danantara Indonesia.
 * Menegakkan ukuran minimum (BKI >= 24px, endorser >= 20px, tinggi endorser ~75% BKI) dan jarak aman.
 */
export function Logo({
  variant = "color",
  size = "md",
  showBranchTag = false,
  className,
}: LogoProps) {
  const height = Math.max(24, HEIGHT_MAP[size]);
  const src =
    variant === "mark"
      ? "/brand/bki-mark.svg"
      : variant === "white"
      ? "/brand/bki-white.svg"
      : "/brand/bki-color.svg";

  const width = variant === "mark" ? height : Math.round((height * 148) / 40);

  return (
    <div className={cn("inline-flex items-center gap-3 select-none", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Logo BKI"
        width={width}
        height={height}
        style={{ height: `${height}px`, width: "auto", minHeight: "24px" }}
        className="shrink-0"
      />
      {showBranchTag && (
        <>
          <span
            aria-hidden="true"
            className={cn(
              "h-5 w-px shrink-0",
              variant === "white" ? "bg-white/25" : "bg-gray-300"
            )}
          />
          <span
            className={cn(
              "text-xs font-medium tracking-wide whitespace-nowrap",
              variant === "white" ? "text-white/90" : "text-gray-700"
            )}
          >
            Komersil · Pontianak
          </span>
        </>
      )}
    </div>
  );
}

interface EndorserLogosProps {
  variant?: "color" | "white";
  className?: string;
}

export function EndorserLogos({ variant = "white", className }: EndorserLogosProps) {
  const idSurveySrc =
    variant === "white" ? "/brand/idsurvey-white.svg" : "/brand/idsurvey-color.svg";
  const danantaraSrc =
    variant === "white" ? "/brand/danantara-white.svg" : "/brand/danantara-color.svg";

  return (
    <div className={cn("inline-flex flex-wrap items-center gap-4", className)}>
      <span
        className={cn(
          "text-xs font-medium",
          variant === "white" ? "text-white/65" : "text-gray-500"
        )}
      >
        Bagian dari
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={idSurveySrc}
        alt="Logo IDSurvey"
        width={104}
        height={22}
        style={{ height: "22px", width: "auto", minHeight: "20px" }}
        className="shrink-0"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={danantaraSrc}
        alt="Logo Danantara Indonesia"
        width={132}
        height={22}
        style={{ height: "22px", width: "auto", minHeight: "20px" }}
        className="shrink-0"
      />
    </div>
  );
}
