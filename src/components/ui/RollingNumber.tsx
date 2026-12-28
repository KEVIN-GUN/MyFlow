"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface RollingNumberProps {
  value: number;
  format?: "idr" | "idr-decimal" | "percent" | "number";
  sign?: "auto" | "always" | "none";
  prefix?: string;
  suffix?: string;
  masked?: boolean;
  maskText?: string;
  duration?: number;
  animateOnMount?: boolean;
  className?: string;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function formatNumberDisplay(
  value: number,
  format: NonNullable<RollingNumberProps["format"]>,
  sign: NonNullable<RollingNumberProps["sign"]>,
  prefix: string,
  suffix: string
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);

  let signStr = "";
  if (sign === "always") {
    if (safe > 0) signStr = "+";
    else if (safe < 0) signStr = "-";
  } else if (sign === "auto" && safe < 0) {
    signStr = "-";
  }

  let body: string;
  if (format === "idr" || format === "idr-decimal") {
    const withDecimals = format === "idr-decimal" && abs % 1 !== 0;
    const formatted = new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: withDecimals ? 2 : 0,
      maximumFractionDigits: withDecimals ? 2 : 0,
    }).format(abs);
    body = `${signStr}Rp ${formatted}`;
  } else if (format === "percent") {
    const formatted = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 1,
    }).format(abs);
    body = `${signStr}${formatted}%`;
  } else {
    const formatted = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 2,
    }).format(abs);
    body = `${signStr}${formatted}`;
  }

  return `${prefix}${body}${suffix}`;
}

interface CharToken {
  key: string;
  char: string;
  isDigit: boolean;
  digit: number;
  digitPosFromRight: number;
}

function tokenizeDisplay(formatted: string): CharToken[] {
  const chars = Array.from(formatted);
  let digitCounter = 0;

  // Walk right-to-left so digit keys stay anchored to their place value
  // (e.g. Rp 950.000 -> Rp 1.250.000 keeps ones..hundred-thousands reels intact)
  const reversed: CharToken[] = [];
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const ch = chars[i];
    const isDigit = ch >= "0" && ch <= "9";
    if (isDigit) {
      const pos = digitCounter;
      digitCounter += 1;
      reversed.push({
        key: `d-${pos}`,
        char: ch,
        isDigit: true,
        digit: Number(ch),
        digitPosFromRight: pos,
      });
    } else {
      const posFromRight = chars.length - 1 - i;
      reversed.push({
        key: `s-${posFromRight}-${ch}`,
        char: ch,
        isDigit: false,
        digit: 0,
        digitPosFromRight: 0,
      });
    }
  }

  return reversed.reverse();
}

export function RollingNumber({
  value,
  format = "idr",
  sign = "auto",
  prefix = "",
  suffix = "",
  masked,
  maskText = "••••••••",
  duration = 480,
  animateOnMount = true,
  className,
}: RollingNumberProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [primed, setPrimed] = useState(false);
  const [instant, setInstant] = useState(true);
  const [settled, setSettled] = useState(false);
  const hasMountedRef = useRef(false);
  const initialMaskedRef = useRef(masked);
  const prevMaskedRef = useRef(masked);
  const prevFormattedRef = useRef<string | null>(null);

  const formatted = useMemo(
    () => formatNumberDisplay(value, format, sign, prefix, suffix),
    [value, format, sign, prefix, suffix]
  );

  const tokens = useMemo(() => tokenizeDisplay(formatted), [formatted]);

  // Track prefers-reduced-motion live
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // Crisp 1-tick odometer settle on first mount (React Strict Mode safe)
  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!animateOnMount || prefersReduced || initialMaskedRef.current) {
      hasMountedRef.current = true;
      setPrimed(Boolean(initialMaskedRef.current));
      setInstant(false);
      setSettled(!initialMaskedRef.current);
      return;
    }

    if (hasMountedRef.current) {
      setPrimed(false);
      setInstant(false);
      return;
    }

    let cancelled = false;
    setInstant(true);
    setPrimed(true);
    setSettled(false);

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return;
        hasMountedRef.current = true;
        setInstant(false);
        setPrimed(false);
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [animateOnMount]);

  // Re-trigger brief settle timer whenever the displayed value rolls
  useEffect(() => {
    if (prevFormattedRef.current === null) {
      prevFormattedRef.current = formatted;
    } else if (prevFormattedRef.current !== formatted && !masked && !reducedMotion) {
      prevFormattedRef.current = formatted;
      setSettled(false);
    }
  }, [formatted, masked, reducedMotion]);

  // Switch back to native inline text once the CSS transition finishes so digits never drift vertically from subpixel reel rounding
  useEffect(() => {
    if (primed || masked || instant) return;
    if (reducedMotion) {
      setSettled(true);
      return;
    }
    if (!hasMountedRef.current) return;
    const maxDelay = 110;
    const timer = window.setTimeout(() => {
      setSettled(true);
    }, duration + maxDelay + 40);
    return () => window.clearTimeout(timer);
  }, [primed, masked, reducedMotion, instant, duration, formatted]);

  // When privacy mask toggles after mount: prime hidden reels after fade-out, smoothly roll on reveal
  useEffect(() => {
    if (masked === undefined) return;
    if (prevMaskedRef.current === masked) return;

    if (reducedMotion) {
      prevMaskedRef.current = masked;
      setPrimed(false);
      setInstant(true);
      setSettled(!masked);
      return;
    }

    if (masked) {
      setSettled(false);
      const timer = window.setTimeout(() => {
        prevMaskedRef.current = true;
        setInstant(true);
        setPrimed(true);
      }, 210);
      return () => window.clearTimeout(timer);
    }

    // Unmasked: glide from primed 1-tick offset into real digits
    setSettled(false);
    let cancelled = false;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return;
        prevMaskedRef.current = false;
        setInstant(false);
        setPrimed(false);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [masked, reducedMotion]);

  const effectiveDuration = reducedMotion || instant ? 0 : duration;

  const reels = settled && !primed ? (
    <span
      aria-hidden="true"
      className="inline-flex h-[1.15em] items-center leading-[1.15] whitespace-pre tabular-nums"
    >
      {formatted}
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="inline-flex items-center leading-[1.15] tabular-nums"
    >
      {tokens.map((token) => {
        if (!token.isDigit) {
          return (
            <span
              key={token.key}
              className="inline-flex h-[1.15em] items-center leading-[1.15em] whitespace-pre"
            >
              {token.char === " " ? "\u00A0" : token.char}
            </span>
          );
        }

        const displayDigit = primed
          ? token.digit === 0
            ? 1
            : token.digit - 1
          : token.digit;
        const delayMs =
          effectiveDuration > 0
            ? Math.min(token.digitPosFromRight * 18, 110)
            : 0;

        return (
          <span
            key={token.key}
            className="relative inline-block h-[1.15em] overflow-hidden leading-[1.15em]"
          >
            <span
              className="mf-digit-reel flex flex-col items-center"
              style={{
                transform: `translateY(-${displayDigit * 10}%)`,
                transitionDuration: `${effectiveDuration}ms`,
                transitionDelay: `${delayMs}ms`,
              }}
            >
              {DIGITS.map((n) => (
                <span
                  key={n}
                  className="flex h-[1.15em] items-center justify-center leading-[1.15em]"
                >
                  {n}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );

  // When masking capability is active, overlap real reels and mask in a single grid cell
  // so toggling hideBalance never shifts layout width or height.
  if (masked !== undefined) {
    return (
      <span className={cn("inline-grid items-center tabular-nums", className)}>
        <span className="sr-only">
          {masked ? "Saldo disembunyikan" : formatted}
        </span>
        <span
          className={cn(
            "col-start-1 row-start-1 transition-[opacity,transform] duration-[var(--dur-short)] ease-[var(--ease-out)]",
            masked
              ? "pointer-events-none -translate-y-0.5 opacity-0 select-none"
              : "translate-y-0 opacity-100"
          )}
        >
          {reels}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "col-start-1 row-start-1 inline-flex h-[1.15em] items-center leading-[1.15em] tracking-wider transition-[opacity,transform] duration-[var(--dur-short)] ease-[var(--ease-out)]",
            masked
              ? "translate-y-0 opacity-100"
              : "pointer-events-none translate-y-0.5 opacity-0 select-none"
          )}
        >
          {maskText}
        </span>
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center tabular-nums", className)}>
      <span className="sr-only">{formatted}</span>
      {reels}
    </span>
  );
}
