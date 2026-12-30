"use client";

import { appendZerosToAmount, canAppendZeros, cn, formatAmountInput } from "@/lib/utils";

interface AmountInputProps {
  id?: string;
  value: string;
  onChange: (formattedValue: string) => void;
  placeholder?: string;
  size?: "md" | "lg";
  allowNegative?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function AmountInput({
  id,
  value,
  onChange,
  placeholder = "0",
  size = "md",
  allowNegative = false,
  ariaLabel,
  className,
}: AmountInputProps) {
  const isLg = size === "lg";
  const zerosEnabled = canAppendZeros(value);

  return (
    <div
      className={cn(
        "flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] transition-colors focus-within:border-[var(--primary)]",
        isLg ? "px-3.5" : "px-3",
        className
      )}
    >
      <span
        className={cn(
          "select-none text-[var(--foreground-subtle)]",
          isLg ? "text-lg font-bold" : "text-sm font-semibold"
        )}
      >
        Rp
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(formatAmountInput(e.target.value, { allowNegative }))}
        placeholder={placeholder}
        className={cn(
          "w-full min-w-0 bg-transparent tabular-nums focus:outline-none",
          isLg
            ? "h-14 px-2.5 font-display text-2xl font-bold"
            : "h-11 px-2 text-sm"
        )}
      />
      <button
        type="button"
        disabled={!zerosEnabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onChange(appendZerosToAmount(value, "000", { allowNegative }))}
        aria-label="Tambah tiga nol (000)"
        title="Tambah 000"
        className={cn(
          "shrink-0 select-none rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] font-semibold tabular-nums text-[var(--foreground-muted)] transition-[background-color,color,transform,opacity] duration-[var(--dur-micro)] hover:bg-[var(--border)]/60 hover:text-[var(--foreground)] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[var(--surface-subtle)] disabled:hover:text-[var(--foreground-muted)]",
          isLg ? "h-8 px-2.5 text-xs" : "h-7 px-2 text-[11px]"
        )}
      >
        +000
      </button>
    </div>
  );
}
