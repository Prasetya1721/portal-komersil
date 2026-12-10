const MONTHS_ID_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export const WIB_TIMEZONE = "Asia/Pontianak";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/**
 * Mengembalikan tanggal hari ini di zona waktu Asia/Pontianak (YYYY-MM-DD).
 * Hanya panggil di event handler, useEffect, atau komponen di dalam <Suspense>.
 */
export function getTodayWibDateString(nowMs?: number): string {
  const date = typeof nowMs === "number" ? new Date(nowMs) : new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  const d = parts.find((p) => p.type === "day")?.value ?? "11";
  return `${y}-${m}-${d}`;
}

function parseYmdToUtcMs(ymd: string): number {
  const clean = ymd.slice(0, 10);
  const [y, m, d] = clean.split("-").map((n) => Number(n));
  if (!y || !m || !d) return 0;
  return Date.UTC(y, m - 1, d);
}

/**
 * Selisih hari antara validUntil (YYYY-MM-DD) dan todayWib (YYYY-MM-DD).
 * Positif = sisa hari, 0 = hari ini, negatif = sudah lewat.
 */
export function diffDaysFromWib(validUntil: string, todayWib: string): number {
  const targetMs = parseYmdToUtcMs(validUntil);
  const todayMs = parseYmdToUtcMs(todayWib);
  return Math.round((targetMs - todayMs) / 86_400_000);
}

/**
 * Format tanggal murni YYYY-MM-DD atau ISO ke "07 Des 2026" (WIB).
 */
export function formatDateId(input: string | null | undefined): string {
  if (!input) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [y, m, d] = input.split("-").map(Number);
    if (!y || !m || !d) return input;
    return `${String(d).padStart(2, "0")} ${MONTHS_ID_SHORT[m - 1]} ${y}`;
  }
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return input;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    day: "2-digit",
    month: "numeric",
    year: "numeric",
  }).formatToParts(date);
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  const monthIdx = Number(parts.find((p) => p.type === "month")?.value ?? "1") - 1;
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  return `${day} ${MONTHS_ID_SHORT[monthIdx] ?? "Jan"} ${year}`;
}

/**
 * Format timestamptz ISO ke "07 Des 2026, 14.30 WIB".
 */
export function formatDateTimeWib(input: string | null | undefined): string {
  if (!input) return "—";
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return input;
  const datePart = formatDateId(input);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hh = parts.find((p) => p.type === "hour")?.value ?? "00";
  const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${datePart}, ${hh}.${mm} WIB`;
}

/**
 * Format waktu relatif singkat dalam Bahasa Indonesia terhadap nowMs.
 */
export function formatRelativeTimeId(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "";
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return "";
  const diffSec = Math.round((nowMs - target) / 1000);
  if (diffSec < 60) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo} bulan lalu`;
  return `${Math.floor(diffDay / 365)} tahun lalu`;
}

export function formatCountdownLabel(daysLeft: number): string {
  if (daysLeft > 0) return `${daysLeft} hari lagi`;
  if (daysLeft === 0) return "Berakhir hari ini";
  return `−${Math.abs(daysLeft)} hari (${Math.abs(daysLeft)} hari lalu)`;
}

export function formatNumberId(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace(".", ",")} MB`;
}

export function addMonthsYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, d));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function getNext12MonthsWib(todayWib: string): Array<{ key: string; label: string; fullLabel: string }> {
  const [y, m] = todayWib.split("-").map(Number);
  const result: Array<{ key: string; label: string; fullLabel: string }> = [];
  for (let i = 0; i < 12; i++) {
    const dt = new Date(Date.UTC(y, m - 1 + i, 1));
    const yy = dt.getUTCFullYear();
    const mmIdx = dt.getUTCMonth();
    const key = `${yy}-${String(mmIdx + 1).padStart(2, "0")}`;
    const shortYear = String(yy).slice(2);
    result.push({
      key,
      label: `${MONTHS_ID_SHORT[mmIdx]} '${shortYear}`,
      fullLabel: `${MONTHS_ID_SHORT[mmIdx]} ${yy}`,
    });
  }
  return result;
}
