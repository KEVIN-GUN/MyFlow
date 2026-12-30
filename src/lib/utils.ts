import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AccountType } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIDR(amount: number, withDecimals = false): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: withDecimals ? 2 : 0,
    maximumFractionDigits: withDecimals ? 2 : 0,
  }).format(abs);
  return `${amount < 0 ? "-" : ""}Rp ${formatted}`;
}

export function formatCompactIDR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace(".", ",")} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace(".", ",")} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  }
  return `${sign}Rp ${abs}`;
}

export function formatDateID(isoDate: string, style: "short" | "long" = "short"): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("T")[0].split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: style === "short" ? "short" : "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: "Tunai",
  bank: "Rekening bank",
  ewallet: "E-wallet",
  credit_card: "Kartu kredit",
  savings: "Tabungan",
  investment: "Investasi",
};

export interface AmountInputOptions {
  allowNegative?: boolean;
  allowZero?: boolean;
}

export function formatAmountInput(
  raw: string | number,
  options: AmountInputOptions = {}
): string {
  const { allowNegative = false, allowZero = false } = options;

  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return "";
    if (raw === 0) return allowZero ? "0" : "";
    if (raw < 0 && !allowNegative) return "";
    const sign = raw < 0 ? "-" : "";
    const [intPart, decPart] = String(Math.abs(raw)).split(".");
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return decPart ? `${sign}${formattedInt},${decPart}` : `${sign}${formattedInt}`;
  }

  const trimmed = raw.trimStart();
  const isNegative = allowNegative && trimmed.startsWith("-");
  const cleaned = raw.replace(/[^\d,]/g, "");
  if (!cleaned) return isNegative ? "-" : "";

  const [rawInt = "", ...rest] = cleaned.split(",");
  const strippedInt = rawInt.replace(/^0+(?=\d)/, "");
  const formattedInt = strippedInt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = isNegative ? "-" : "";

  if (rest.length > 0) {
    const dec = rest.join("").slice(0, 2);
    return `${sign}${formattedInt || "0"},${dec}`;
  }

  return `${sign}${formattedInt}`;
}

export function parseAmountInput(formatted: string): number {
  const normalized = formatted.trim().replace(/\./g, "").replace(",", ".");
  if (!normalized || normalized === "-") return 0;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num === 0) return 0;
  return num;
}

export function canAppendZeros(formatted: string): boolean {
  if (!formatted || formatted.includes(",")) return false;
  const digits = formatted.replace(/[^\d]/g, "");
  return digits.length > 0 && Number(digits) > 0;
}

export function appendZerosToAmount(
  formatted: string,
  zeros = "000",
  options: AmountInputOptions = {}
): string {
  if (!canAppendZeros(formatted)) return formatted;
  return formatAmountInput(`${formatted}${zeros}`, options);
}
