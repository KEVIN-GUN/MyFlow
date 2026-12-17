"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const EMPTY_SENTINEL = "__myflow_empty__";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  icon?: React.ReactNode;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  contentClassName?: string;
}

export function SelectField({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Pilih opsi",
  ariaLabel,
  icon,
  size = "md",
  disabled = false,
  className,
  triggerClassName,
  contentClassName,
}: SelectFieldProps) {
  const hasEmptyOption = options.some((opt) => opt.value === "");
  const rootValue =
    value === "" ? (hasEmptyOption ? EMPTY_SENTINEL : "") : value;

  function handleValueChange(next: string) {
    onValueChange(next === EMPTY_SENTINEL ? "" : next);
  }

  return (
    <Select.Root
      value={rootValue}
      onValueChange={handleValueChange}
      disabled={disabled}
    >
      <Select.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "group inline-flex items-center justify-between border border-[var(--border)] bg-[var(--surface)] font-medium text-[var(--foreground)] transition-[background-color,border-color,color] duration-[var(--dur-micro)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/50 data-[placeholder]:text-[var(--foreground-subtle)] disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm"
            ? "h-9 gap-2.5 rounded-xl px-3 text-xs"
            : "h-10 gap-3 rounded-xl px-3.5 text-sm",
          className,
          triggerClassName
        )}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {icon && (
            <span
              aria-hidden="true"
              className="shrink-0 text-[var(--foreground-subtle)] transition-colors duration-[var(--dur-micro)] group-hover:text-[var(--foreground-muted)]"
            >
              {icon}
            </span>
          )}
          <span className="truncate">
            <Select.Value placeholder={placeholder} />
          </span>
        </span>
        <Select.Icon asChild>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[var(--foreground-subtle)] transition-transform duration-[var(--dur-micro)] ease-[var(--ease-out)] group-data-[state=open]:rotate-180"
            strokeWidth={1.75}
          />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          align="start"
          style={{
            transformOrigin: "var(--radix-select-content-transform-origin)",
          }}
          className={cn(
            "mf-float mf-popover z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-1 text-[var(--foreground)]",
            contentClassName
          )}
        >
          <Select.Viewport className="max-h-64 p-0.5">
            {options.map((opt) => {
              const itemValue = opt.value === "" ? EMPTY_SENTINEL : opt.value;
              return (
                <Select.Item
                  key={itemValue}
                  value={itemValue}
                  disabled={opt.disabled}
                  className={cn(
                    "relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-lg py-2 pr-8 pl-3 outline-none transition-colors duration-[var(--dur-micro)] data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-[var(--surface-subtle)] data-[state=checked]:bg-[var(--primary-soft)] data-[state=checked]:font-semibold data-[state=checked]:text-[var(--primary)]",
                    size === "sm" ? "text-xs" : "text-sm"
                  )}
                >
                  <Select.ItemText>{opt.label}</Select.ItemText>
                  <Select.ItemIndicator className="absolute right-2.5 flex items-center justify-center">
                    <Check
                      className="h-3.5 w-3.5 text-[var(--primary)]"
                      strokeWidth={2}
                    />
                  </Select.ItemIndicator>
                </Select.Item>
              );
            })}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
