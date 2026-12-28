"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Filter, X } from "lucide-react";
import { prorate14DayBudget, type PaydayPeriod } from "@/lib/finance/cycles";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { SelectField } from "@/components/ui/SelectField";
import { formatCompactIDR, formatDateID, formatIDR, toISODate } from "@/lib/utils";
import type { Account, BudgetCycle, BudgetItem, Transaction } from "@/types/database";

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];

type PresetRange = "current" | "3m" | "6m" | "1y" | "custom";
type ChartMode = "candle" | "bar";

interface CandleDatum {
  key: string;
  label: string;
  tooltipLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  range: [number, number];
  pemasukan: number;
  pengeluaran: number;
  bersih: number;
}

interface TooltipEntry {
  name?: string;
  dataKey?: string;
  value?: number | [number, number];
  color?: string;
  payload?: {
    name?: string;
    total?: number;
    color?: string;
    tooltipLabel?: string;
    open?: number;
    high?: number;
    low?: number;
    close?: number;
    pemasukan?: number;
    pengeluaran?: number;
    bersih?: number;
  };
}

function CandlestickShape(props: unknown) {
  const p = props as {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    payload?: CandleDatum;
  };
  const { x = 0, y = 0, width = 0, height = 0, payload } = p;
  if (!payload || width <= 0) return <g />;

  const { open, high, low, close } = payload;
  const isBull = close >= open;
  const color = isBull ? "var(--income)" : "var(--expense)";
  const centerX = x + width / 2;
  const bodyWidth = Math.max(8, Math.min(34, width * 0.56));
  const bodyX = centerX - bodyWidth / 2;

  const span = high - low;
  const absHeight = Math.abs(height);
  const topY = height >= 0 ? y : y + height;

  if (span <= 0 || absHeight <= 0) {
    return (
      <g>
        <line
          x1={bodyX}
          y1={topY}
          x2={bodyX + bodyWidth}
          y2={topY}
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      </g>
    );
  }

  const openY = topY + ((high - open) / span) * absHeight;
  const closeY = topY + ((high - close) / span) * absHeight;
  const bodyTop = Math.min(openY, closeY);
  const bodyHeight = Math.max(3, Math.abs(closeY - openY));

  return (
    <g>
      <line
        x1={centerX}
        y1={topY}
        x2={centerX}
        y2={topY + absHeight}
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      <rect
        x={bodyX}
        y={bodyTop}
        width={bodyWidth}
        height={bodyHeight}
        rx={3}
        fill={color}
      />
    </g>
  );
}

function parseYMDToUTC(ymd: string): number {
  const [y, m, d] = ymd.split("T")[0].split("-").map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

function formatShortDayMonth(utcMs: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(utcMs));
}

function formatMonthShort(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y || 2026, (m || 1) - 1, 1)));
}

function formatMonthLong(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y || 2026, (m || 1) - 1, 1)));
}

function CandleTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  const open = Number(d.open ?? 0);
  const high = Number(d.high ?? 0);
  const low = Number(d.low ?? 0);
  const close = Number(d.close ?? 0);
  const isBull = close >= open;

  return (
    <div className="mf-float min-w-[215px] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3.5 py-2.5 text-xs">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="font-display font-semibold text-[var(--foreground)]">
          {d.tooltipLabel ?? label}
        </p>
        <span
          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
            isBull
              ? "bg-[var(--income-soft)] text-[var(--income)]"
              : "bg-[var(--expense-soft)] text-[var(--expense)]"
          }`}
        >
          {isBull ? "Naik" : "Turun"}
        </span>
      </div>
      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between gap-4">
          <span className="text-[var(--foreground-subtle)]">Saldo Awal</span>
          <span className="font-medium tabular-nums text-[var(--foreground)]">{formatIDR(open)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[var(--foreground-subtle)]">Tertinggi</span>
          <span className="font-medium tabular-nums text-[var(--income)]">{formatIDR(high)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[var(--foreground-subtle)]">Terendah</span>
          <span className="font-medium tabular-nums text-[var(--expense)]">{formatIDR(low)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[var(--foreground-subtle)]">Saldo Akhir</span>
          <span className="font-semibold tabular-nums text-[var(--foreground)]">{formatIDR(close)}</span>
        </div>
      </div>
      <div className="mt-2 space-y-1 border-t border-[var(--border)] pt-2 text-[11px]">
        <div className="flex justify-between gap-4">
          <span className="text-[var(--foreground-muted)]">Pemasukan</span>
          <span className="font-semibold tabular-nums text-[var(--income)]">+{formatIDR(Number(d.pemasukan ?? 0))}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[var(--foreground-muted)]">Pengeluaran</span>
          <span className="font-semibold tabular-nums text-[var(--expense)]">-{formatIDR(Number(d.pengeluaran ?? 0))}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[var(--foreground-muted)]">Arus Bersih</span>
          <span className="font-semibold tabular-nums text-[var(--foreground)]">{formatIDR(Number(d.bersih ?? 0))}</span>
        </div>
      </div>
    </div>
  );
}

function CashflowTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const heading = payload[0]?.payload?.tooltipLabel ?? label;

  return (
    <div className="mf-float rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3.5 py-2.5 text-xs">
      <p className="mb-2 font-display font-semibold text-[var(--foreground)]">
        {heading}
      </p>
      <div className="space-y-1.5">
        {payload.map((entry) => {
          const seriesLabel =
            entry.dataKey === "pemasukan"
              ? "Pemasukan"
              : entry.dataKey === "pengeluaran"
                ? "Pengeluaran"
                : "Arus Bersih";
          return (
            <div
              key={entry.dataKey ?? entry.name}
              className="flex items-center justify-between gap-5"
            >
              <span className="flex items-center gap-2 text-[var(--foreground-muted)]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: entry.color }}
                />
                <span>{seriesLabel}</span>
              </span>
              <span className="font-semibold tabular-nums text-[var(--foreground)]">
                {formatIDR(Number(Array.isArray(entry.value) ? entry.value[1] : entry.value ?? 0))}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CategoryTooltip({
  active,
  payload,
  totalExpense,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  totalExpense: number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const val = Number(item.value ?? 0);
  const pct = totalExpense > 0 ? Math.round((val / totalExpense) * 100) : 0;

  return (
    <div className="mf-float rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3.5 py-2.5 text-xs">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
          style={{ backgroundColor: item.payload?.color ?? item.color }}
        />
        <span className="font-semibold text-[var(--foreground)]">
          {item.name}
        </span>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-4 tabular-nums">
        <span className="font-semibold text-[var(--foreground)]">
          {formatIDR(val)}
        </span>
        <span className="text-[var(--foreground-subtle)]">{pct}%</span>
      </div>
    </div>
  );
}

export function ReportsClient({
  transactions,
  accounts,
  currentPeriod,
  budgetItems,
  budgetCycles,
}: {
  transactions: Transaction[];
  accounts: Account[];
  currentPeriod: PaydayPeriod;
  budgetItems: BudgetItem[];
  budgetCycles: BudgetCycle[];
}) {
  const [preset, setPreset] = useState<PresetRange>("current");
  const [chartMode, setChartMode] = useState<ChartMode>("candle");
  const [customFrom, setCustomFrom] = useState(currentPeriod.startDate);
  const [customTo, setCustomTo] = useState(currentPeriod.endDate);
  const [accountFilter, setAccountFilter] = useState("");
  const [hoveredCategoryId, setHoveredCategoryId] = useState<string | null>(null);
  const [drilldownCategory, setDrilldownCategory] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const { fromDate, toDate } = useMemo(() => {
    const today = new Date();
    const shiftMonths = (m: number) => {
      const d = new Date(
        Date.UTC(today.getFullYear(), today.getMonth() - m, today.getDate())
      );
      return toISODate(d);
    };
    if (preset === "current") {
      return {
        fromDate: currentPeriod.startDate,
        toDate: currentPeriod.endDate,
      };
    }
    if (preset === "3m") return { fromDate: shiftMonths(3), toDate: toISODate(today) };
    if (preset === "6m") return { fromDate: shiftMonths(6), toDate: toISODate(today) };
    if (preset === "1y") return { fromDate: shiftMonths(12), toDate: toISODate(today) };
    return { fromDate: customFrom, toDate: customTo };
  }, [preset, customFrom, customTo, currentPeriod]);

  const filteredTxs = useMemo(() => {
    return transactions.filter((tx) => {
      if (fromDate && tx.transaction_date < fromDate) return false;
      if (toDate && tx.transaction_date > toDate) return false;
      if (accountFilter && tx.account_id !== accountFilter) return false;
      return true;
    });
  }, [transactions, fromDate, toDate, accountFilter]);

  const kpi = useMemo(() => {
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    for (const tx of filteredTxs) {
      if (tx.type === "income") {
        income += Number(tx.amount);
        incomeCount += 1;
      }
      if (tx.type === "expense") {
        expense += Number(tx.amount);
        expenseCount += 1;
      }
    }
    const net = income - expense;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;
    return { income, expense, net, savingsRate, incomeCount, expenseCount };
  }, [filteredTxs]);

  const rangeDays = useMemo(() => {
    if (!fromDate || !toDate) return 0;
    const diff =
      Math.floor((parseYMDToUTC(toDate) - parseYMDToUTC(fromDate)) / 86_400_000) + 1;
    return Math.max(1, diff);
  }, [fromDate, toDate]);

  const isWeeklyMode =
    preset === "current" || (preset === "custom" && rangeDays <= 35);

  const trendData = useMemo(() => {
    const hasActivity = filteredTxs.some(
      (tx) => tx.type === "income" || tx.type === "expense"
    );
    if (!hasActivity) return [];

    if (isWeeklyMode && fromDate && toDate) {
      const startMs = parseYMDToUTC(fromDate);
      const endMs = parseYMDToUTC(toDate);
      const weekCount = Math.max(1, Math.min(5, Math.ceil(rangeDays / 7)));
      const buckets = Array.from({ length: weekCount }, (_, i) => {
        const bStart = startMs + i * 7 * 86_400_000;
        const bEnd = Math.min(endMs, bStart + 6 * 86_400_000);
        return {
          key: `w-${i + 1}`,
          label: `Mgg ${i + 1}`,
          tooltipLabel: `Minggu ${i + 1} (${formatShortDayMonth(bStart)} – ${formatShortDayMonth(bEnd)})`,
          pemasukan: 0,
          pengeluaran: 0,
          bersih: 0,
        };
      });

      for (const tx of filteredTxs) {
        if (tx.type !== "income" && tx.type !== "expense") continue;
        const dayOffset = Math.floor(
          (parseYMDToUTC(tx.transaction_date) - startMs) / 86_400_000
        );
        const idx = Math.min(
          weekCount - 1,
          Math.max(0, Math.floor(dayOffset / 7))
        );
        if (tx.type === "income") buckets[idx].pemasukan += Number(tx.amount);
        if (tx.type === "expense") buckets[idx].pengeluaran += Number(tx.amount);
        buckets[idx].bersih = buckets[idx].pemasukan - buckets[idx].pengeluaran;
      }

      return buckets;
    }

    const map = new Map<
      string,
      {
        key: string;
        label: string;
        tooltipLabel: string;
        pemasukan: number;
        pengeluaran: number;
        bersih: number;
      }
    >();
    for (const tx of filteredTxs) {
      if (tx.type !== "income" && tx.type !== "expense") continue;
      const ym = tx.transaction_date.slice(0, 7);
      const cur = map.get(ym) ?? {
        key: ym,
        label: formatMonthShort(ym),
        tooltipLabel: formatMonthLong(ym),
        pemasukan: 0,
        pengeluaran: 0,
        bersih: 0,
      };
      if (tx.type === "income") cur.pemasukan += Number(tx.amount);
      if (tx.type === "expense") cur.pengeluaran += Number(tx.amount);
      cur.bersih = cur.pemasukan - cur.pengeluaran;
      map.set(ym, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredTxs, isWeeklyMode, fromDate, toDate, rangeDays]);

  const dynamicMaxBarSize =
    trendData.length <= 2 ? 64 : trendData.length <= 5 ? 36 : 26;

  const { candleData, candleDomain } = useMemo<{
    candleData: CandleDatum[];
    candleDomain: [number, number];
  }>(() => {
    const relevantTxs = filteredTxs
      .filter((tx) => tx.type === "income" || tx.type === "expense")
      .slice()
      .sort((a, b) => {
        if (a.transaction_date !== b.transaction_date) {
          return a.transaction_date.localeCompare(b.transaction_date);
        }
        return (a.created_at ?? "").localeCompare(b.created_at ?? "");
      });

    if (relevantTxs.length === 0) {
      return { candleData: [], candleDomain: [0, 100] };
    }

    const activeAccountTotal = accounts
      .filter((a) => (accountFilter ? a.id === accountFilter : true))
      .reduce((sum, a) => sum + Number(a.current_balance), 0);

    // Reconstruct opening balance at start of selected range from transactions >= fromDate
    const netSinceFrom = transactions
      .filter((tx) => {
        if (tx.type !== "income" && tx.type !== "expense") return false;
        if (fromDate && tx.transaction_date < fromDate) return false;
        if (accountFilter && tx.account_id !== accountFilter) return false;
        return true;
      })
      .reduce(
        (sum, tx) =>
          sum + (tx.type === "income" ? Number(tx.amount) : -Number(tx.amount)),
        0
      );

    let running = activeAccountTotal - netSinceFrom;

    let buckets: {
      key: string;
      label: string;
      tooltipLabel: string;
      txs: Transaction[];
    }[] = [];

    if (isWeeklyMode && fromDate && toDate) {
      const startMs = parseYMDToUTC(fromDate);
      const endMs = parseYMDToUTC(toDate);
      const weekCount = Math.max(1, Math.min(5, Math.ceil(rangeDays / 7)));
      buckets = Array.from({ length: weekCount }, (_, i) => {
        const bStart = startMs + i * 7 * 86_400_000;
        const bEnd = Math.min(endMs, bStart + 6 * 86_400_000);
        return {
          key: `w-${i + 1}`,
          label: `Mgg ${i + 1}`,
          tooltipLabel: `Minggu ${i + 1} (${formatShortDayMonth(bStart)} – ${formatShortDayMonth(bEnd)})`,
          txs: [],
        };
      });

      for (const tx of relevantTxs) {
        const dayOffset = Math.floor(
          (parseYMDToUTC(tx.transaction_date) - startMs) / 86_400_000
        );
        const idx = Math.min(weekCount - 1, Math.max(0, Math.floor(dayOffset / 7)));
        buckets[idx].txs.push(tx);
      }
    } else {
      const map = new Map<string, Transaction[]>();
      for (const tx of relevantTxs) {
        const ym = tx.transaction_date.slice(0, 7);
        const list = map.get(ym) ?? [];
        list.push(tx);
        map.set(ym, list);
      }
      buckets = Array.from(map.keys())
        .sort((a, b) => a.localeCompare(b))
        .map((ym) => ({
          key: ym,
          label: formatMonthShort(ym),
          tooltipLabel: formatMonthLong(ym),
          txs: map.get(ym) ?? [],
        }));
    }

    let minLow = Infinity;
    let maxHigh = -Infinity;

    const data: CandleDatum[] = buckets.map((bucket) => {
      const open = running;
      let high = open;
      let low = open;
      let pemasukan = 0;
      let pengeluaran = 0;

      for (const tx of bucket.txs) {
        const amt = Number(tx.amount);
        if (tx.type === "income") {
          pemasukan += amt;
          running += amt;
        } else {
          pengeluaran += amt;
          running -= amt;
        }
        if (running > high) high = running;
        if (running < low) low = running;
      }

      const close = running;
      if (low < minLow) minLow = low;
      if (high > maxHigh) maxHigh = high;

      return {
        key: bucket.key,
        label: bucket.label,
        tooltipLabel: bucket.tooltipLabel,
        open,
        high,
        low,
        close,
        range: [low, high],
        pemasukan,
        pengeluaran,
        bersih: pemasukan - pengeluaran,
      };
    });

    const span = maxHigh - minLow;
    const pad = span > 0 ? span * 0.12 : Math.max(100_000, Math.abs(maxHigh) * 0.1);
    return {
      candleData: data,
      candleDomain: [Math.floor(minLow - pad), Math.ceil(maxHigh + pad)],
    };
  }, [filteredTxs, transactions, accounts, accountFilter, isWeeklyMode, fromDate, toDate, rangeDays]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; total: number; count: number; color: string }
    >();
    let idx = 0;
    for (const tx of filteredTxs) {
      if (tx.type !== "expense") continue;
      const id = tx.category_id ?? "uncategorized";
      const name = tx.category?.name ?? "Pengeluaran lainnya";
      const existing = map.get(id);
      if (existing) {
        existing.total += Number(tx.amount);
        existing.count += 1;
      } else {
        map.set(id, {
          id,
          name,
          total: Number(tx.amount),
          count: 1,
          color: tx.category?.color || CHART_COLORS[idx % CHART_COLORS.length],
        });
        idx += 1;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredTxs]);

  const budgetComparison = useMemo(() => {
    const spentMap = new Map<string, number>();
    for (const tx of transactions) {
      if (
        tx.type === "expense" &&
        tx.category_id &&
        tx.transaction_date >= currentPeriod.startDate &&
        tx.transaction_date <= currentPeriod.endDate
      ) {
        spentMap.set(
          tx.category_id,
          (spentMap.get(tx.category_id) ?? 0) + Number(tx.amount)
        );
      }
    }

    const rows: {
      id: string;
      name: string;
      budget: number;
      actual: number;
      label?: string;
    }[] = [];
    for (const b of budgetItems) {
      rows.push({
        id: b.id,
        name: b.category?.name ?? "Kategori",
        budget: Number(b.limit_amount),
        actual: spentMap.get(b.category_id) ?? 0,
      });
    }
    for (const c of budgetCycles) {
      const prorated = prorate14DayBudget(
        Number(c.limit_amount),
        c.start_date,
        c.end_date,
        currentPeriod.startDate,
        currentPeriod.endDate
      );
      rows.push({
        id: c.id,
        name: c.category?.name ?? "Kategori",
        budget: prorated,
        actual: spentMap.get(c.category_id) ?? 0,
        label: "14 hari (proporsional)",
      });
    }
    return rows;
  }, [transactions, budgetItems, budgetCycles, currentPeriod]);

  const topExpenses = useMemo(() => {
    return filteredTxs
      .filter((tx) => tx.type === "expense")
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .slice(0, 5);
  }, [filteredTxs]);

  const drilldownTxs = useMemo(() => {
    if (!drilldownCategory) return [];
    return filteredTxs.filter(
      (tx) =>
        tx.type === "expense" &&
        (tx.category_id ?? "uncategorized") === drilldownCategory.id
    );
  }, [filteredTxs, drilldownCategory]);

  const drilldownTotal = useMemo(
    () => drilldownTxs.reduce((sum, tx) => sum + Number(tx.amount), 0),
    [drilldownTxs]
  );

  const activeCategoryId = hoveredCategoryId ?? drilldownCategory?.id ?? null;

  const exportUrl = `/api/export/transactions?from=${encodeURIComponent(
    fromDate
  )}&to=${encodeURIComponent(toDate)}${
    accountFilter ? `&account=${encodeURIComponent(accountFilter)}` : ""
  }`;

  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div
        className="mf-enter flex flex-wrap items-center justify-between gap-3"
        style={{ "--stagger": 0 } as React.CSSProperties}
      >
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Laporan Keuangan
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            {formatDateID(fromDate)} – {formatDateID(toDate)}
          </p>
        </div>

        <a
          href={exportUrl}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} />
          Ekspor Excel (.xlsx)
        </a>
      </div>

      {/* Filter Bar — Inset Segmented Presets */}
      <section
        className="mf-card mf-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5"
        style={{ "--stagger": 1 } as React.CSSProperties}
      >
        <div
          role="group"
          aria-label="Rentang periode laporan"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--surface-subtle)] p-1"
        >
          {(
            [
              { id: "current", label: "Periode Ini" },
              { id: "3m", label: "3 Bulan" },
              { id: "6m", label: "6 Bulan" },
              { id: "1y", label: "1 Tahun" },
              { id: "custom", label: "Kustom" },
            ] as const
          ).map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPreset(p.id)}
                className={`h-8 rounded-lg px-3 text-xs transition-[background-color,color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] active:scale-[0.98] ${
                  active
                    ? "mf-card bg-[var(--surface-card)] font-semibold text-[var(--foreground)]"
                    : "font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {preset === "custom" && (
            <>
              <input
                type="date"
                aria-label="Dari tanggal"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--foreground)]"
              />
              <span className="text-xs text-[var(--foreground-subtle)]">s/d</span>
              <input
                type="date"
                aria-label="Sampai tanggal"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--foreground)]"
              />
            </>
          )}

          <SelectField
            size="sm"
            ariaLabel="Filter rekening"
            value={accountFilter}
            onValueChange={setAccountFilter}
            icon={<Filter className="h-3.5 w-3.5" strokeWidth={1.75} />}
            options={[
              { value: "", label: "Semua Rekening" },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
            className="min-w-[172px]"
          />
        </div>
      </section>

      {/* 4 Pure Editorial KPI Cards with RollingNumber */}
      <div
        className="mf-enter grid grid-cols-2 gap-3 lg:grid-cols-4"
        style={{ "--stagger": 2 } as React.CSSProperties}
      >
        <div className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--foreground-subtle)]">
            Total Pemasukan
          </p>
          <p className="mt-1.5 font-display text-lg font-semibold tracking-[-0.02em] text-[var(--income)] sm:text-xl">
            <RollingNumber value={kpi.income} format="idr" sign="always" />
          </p>
          <p className="mt-1 text-xs text-[var(--foreground-subtle)] tabular-nums">
            {kpi.incomeCount} transaksi masuk
          </p>
        </div>

        <div className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--foreground-subtle)]">
            Total Pengeluaran
          </p>
          <p className="mt-1.5 font-display text-lg font-semibold tracking-[-0.02em] text-[var(--expense)] sm:text-xl">
            <RollingNumber
              value={kpi.expense > 0 ? -kpi.expense : 0}
              format="idr"
              sign="always"
            />
          </p>
          <p className="mt-1 text-xs text-[var(--foreground-subtle)] tabular-nums">
            {kpi.expenseCount} transaksi keluar
          </p>
        </div>

        <div className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--foreground-subtle)]">
            Arus Kas Bersih
          </p>
          <p
            className={`mt-1.5 font-display text-lg font-semibold tracking-[-0.02em] sm:text-xl ${
              kpi.net >= 0 ? "text-[var(--income)]" : "text-[var(--expense)]"
            }`}
          >
            <RollingNumber value={kpi.net} format="idr" sign="always" />
          </p>
          <p className="mt-1 text-xs text-[var(--foreground-subtle)]">
            {kpi.net >= 0 ? "Surplus periode ini" : "Defisit periode ini"}
          </p>
        </div>

        <div className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--foreground-subtle)]">
            Rasio Tabungan
          </p>
          <p className="mt-1.5 font-display text-lg font-semibold tracking-[-0.02em] sm:text-xl">
            <RollingNumber value={kpi.savingsRate} format="percent" />
          </p>
          <p className="mt-1 text-xs text-[var(--foreground-subtle)]">
            Porsi bersih dari pemasukan
          </p>
        </div>
      </div>

      {/* Main Charts Row — Asymmetric 7/5 Hierarchy */}
      <div
        className="mf-enter grid gap-5 lg:grid-cols-12"
        style={{ "--stagger": 3 } as React.CSSProperties}
      >
        {/* Cashflow / Balance Trend Chart — Candlestick default with Bar toggle */}
        <section className="mf-card flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold">
                {chartMode === "candle"
                  ? "Pergerakan Saldo (Candlestick)"
                  : "Tren Pemasukan vs Pengeluaran"}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--foreground-subtle)]">
                {chartMode === "candle"
                  ? isWeeklyMode
                    ? "Rentang saldo awal, tertinggi, terendah, dan akhir per minggu."
                    : "Rentang saldo awal, tertinggi, terendah, dan akhir per bulan."
                  : isWeeklyMode
                    ? "Arahkan kursor ke grafik untuk rincian nominal dan arus bersih mingguan."
                    : "Arahkan kursor ke grafik untuk rincian nominal dan arus bersih bulanan."}
              </p>
            </div>
            <div
              role="group"
              aria-label="Mode grafik"
              className="inline-flex rounded-xl bg-[var(--surface-subtle)] p-1 text-xs font-semibold"
            >
              <button
                type="button"
                onClick={() => setChartMode("candle")}
                className={`rounded-lg px-2.5 py-1 transition-colors ${
                  chartMode === "candle"
                    ? "bg-[var(--surface-card)] text-[var(--foreground)] shadow-xs"
                    : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                }`}
              >
                Candle
              </button>
              <button
                type="button"
                onClick={() => setChartMode("bar")}
                className={`rounded-lg px-2.5 py-1 transition-colors ${
                  chartMode === "bar"
                    ? "bg-[var(--surface-card)] text-[var(--foreground)] shadow-xs"
                    : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                }`}
              >
                Batang
              </button>
            </div>
          </div>

          <div className="relative mt-4 min-h-[340px] w-full flex-1">
            {(chartMode === "candle" ? candleData.length === 0 : trendData.length === 0) ? (
              <div className="flex h-full min-h-[340px] items-center justify-center text-sm text-[var(--foreground-muted)]">
                Belum ada data pada rentang ini.
              </div>
            ) : chartMode === "candle" ? (
              <div className="absolute inset-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={candleData}
                    margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "var(--foreground-subtle)" }}
                    />
                    <YAxis
                      domain={candleDomain}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCompactIDR(Number(v))}
                      tick={{ fontSize: 11, fill: "var(--foreground-subtle)" }}
                      width={88}
                    />
                    <Tooltip
                      content={<CandleTooltip />}
                      cursor={{ fill: "var(--surface-subtle)", fillOpacity: 0.65 }}
                    />
                    <Bar
                      dataKey="range"
                      name="Rentang Saldo"
                      shape={CandlestickShape}
                      isAnimationActive={false}
                      maxBarSize={48}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="absolute inset-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={trendData}
                    barGap={6}
                    barCategoryGap="18%"
                    margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "var(--foreground-subtle)" }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCompactIDR(Number(v))}
                      tick={{ fontSize: 11, fill: "var(--foreground-subtle)" }}
                      width={88}
                    />
                    <Tooltip
                      content={<CashflowTooltip />}
                      cursor={{ fill: "var(--surface-subtle)", fillOpacity: 0.65 }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                      iconType="square"
                      iconSize={10}
                    />
                    <Bar
                      dataKey="pemasukan"
                      name="Pemasukan"
                      fill="var(--income)"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={dynamicMaxBarSize}
                      animationDuration={420}
                    />
                    <Bar
                      dataKey="pengeluaran"
                      name="Pengeluaran"
                      fill="var(--expense)"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={dynamicMaxBarSize}
                      animationDuration={420}
                    />
                    <Line
                      type="monotone"
                      dataKey="bersih"
                      name="Arus Bersih"
                      stroke="var(--chart-2)"
                      strokeWidth={2.25}
                      dot={{ r: 3.5, fill: "var(--surface-card)", strokeWidth: 2 }}
                      activeDot={{ r: 5 }}
                      animationDuration={420}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
          {chartMode === "candle" && candleData.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[var(--foreground-subtle)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--income)]" />
                Saldo Naik (Akhir ≥ Awal)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--expense)]" />
                Saldo Turun (Akhir &lt; Awal)
              </span>
            </div>
          )}
        </section>

        {/* Interactive Category Donut + Synchronized Highlighting */}
        <section className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 lg:col-span-5">
          <h2 className="font-display text-base font-semibold">
            Pengeluaran per Kategori
          </h2>
          <p className="mt-0.5 text-xs text-[var(--foreground-subtle)]">
            Pilih kategori untuk meninjau daftar transaksi terkait.
          </p>

          {categoryBreakdown.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-sm text-[var(--foreground-muted)]">
              Belum ada pengeluaran.
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="total"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={78}
                      paddingAngle={2}
                      animationDuration={420}
                      onMouseEnter={(_, index) =>
                        setHoveredCategoryId(
                          categoryBreakdown[index]?.id ?? null
                        )
                      }
                      onMouseLeave={() => setHoveredCategoryId(null)}
                      onClick={(entry) =>
                        setDrilldownCategory((prev) =>
                          prev?.id === entry.id
                            ? null
                            : { id: entry.id, name: entry.name }
                        )
                      }
                      className="cursor-pointer outline-none"
                    >
                      {categoryBreakdown.map((c, idx) => {
                        const isDimmed =
                          Boolean(activeCategoryId) && activeCategoryId !== c.id;
                        return (
                          <Cell
                            key={c.id}
                            fill={
                              c.color || CHART_COLORS[idx % CHART_COLORS.length]
                            }
                            stroke="var(--surface-card)"
                            strokeWidth={2}
                            fillOpacity={isDimmed ? 0.32 : 1}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip
                      content={<CategoryTooltip totalExpense={kpi.expense} />}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {categoryBreakdown.map((cat) => {
                  const pct =
                    kpi.expense > 0
                      ? Math.round((cat.total / kpi.expense) * 100)
                      : 0;
                  const isSelected = drilldownCategory?.id === cat.id;
                  const isHovered = hoveredCategoryId === cat.id;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onMouseEnter={() => setHoveredCategoryId(cat.id)}
                      onMouseLeave={() => setHoveredCategoryId(null)}
                      onClick={() =>
                        setDrilldownCategory((prev) =>
                          prev?.id === cat.id
                            ? null
                            : { id: cat.id, name: cat.name }
                        )
                      }
                      aria-pressed={isSelected}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-[background-color,color] duration-[var(--dur-micro)] ${
                        isSelected
                          ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                          : isHovered
                            ? "bg-[var(--surface-subtle)] text-[var(--foreground)]"
                            : "text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate font-medium">{cat.name}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-2 tabular-nums">
                        <span
                          className={
                            isSelected
                              ? "text-[var(--primary)]/80"
                              : "text-[var(--foreground-subtle)]"
                          }
                        >
                          {pct}%
                        </span>
                        <span className="font-semibold">
                          {formatIDR(cat.total)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Category Drilldown Panel — Smooth mf-enter reveal */}
      {drilldownCategory && (
        <section
          key={drilldownCategory.id}
          className="mf-card mf-enter rounded-2xl border border-[var(--primary)] bg-[var(--surface-card)] p-5"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3.5">
            <div>
              <h3 className="font-display text-base font-semibold">
                Detail Kategori: {drilldownCategory.name}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--foreground-subtle)]">
                <span>{drilldownTxs.length} transaksi pada periode terpilih</span>
                <span
                  aria-hidden="true"
                  className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                />
                <RollingNumber
                  value={drilldownTotal > 0 ? -drilldownTotal : 0}
                  format="idr"
                  sign="always"
                  className="font-semibold text-[var(--expense)]"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrilldownCategory(null)}
              aria-label="Tutup detail kategori"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--foreground-muted)] transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {drilldownTxs.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {tx.merchant || tx.notes || "Transaksi"}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--foreground-subtle)]">
                    <span>{formatDateID(tx.transaction_date)}</span>
                    {tx.account?.name && (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                        />
                        <span>{tx.account.name}</span>
                      </>
                    )}
                  </div>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-[var(--expense)]">
                  -{formatIDR(Number(tx.amount))}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Row: Budget vs Realization + Top Expenses */}
      <div
        className="mf-enter grid gap-5 lg:grid-cols-2"
        style={{ "--stagger": 4 } as React.CSSProperties}
      >
        <section className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
          <h2 className="font-display text-base font-semibold">
            Anggaran vs Realisasi (Periode Aktif)
          </h2>
          {budgetComparison.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--foreground-muted)]">
              Belum ada anggaran yang ditetapkan pada periode berjalan.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {budgetComparison.map((row) => {
                const pct =
                  row.budget > 0 ? Math.round((row.actual / row.budget) * 100) : 0;
                const ratio = Math.min(1, Math.max(0, pct / 100));
                const over = row.actual > row.budget;
                return (
                  <div key={row.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--foreground)]">
                        <span>{row.name}</span>
                        {row.label && (
                          <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-normal text-[var(--foreground-subtle)]">
                            {row.label}
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          over
                            ? "text-[var(--expense)]"
                            : "text-[var(--foreground-muted)]"
                        }`}
                      >
                        {formatIDR(row.actual)} /{" "}
                        {formatIDR(row.budget, row.budget % 1 !== 0)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className={`mf-progress-bar h-full w-full rounded-full ${
                          over ? "bg-[var(--expense)]" : "bg-[var(--income)]"
                        }`}
                        style={{ transform: `scaleX(${ratio})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
          <h2 className="font-display text-base font-semibold">
            5 Pengeluaran Terbesar
          </h2>
          {topExpenses.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--foreground-muted)]">
              Belum ada pengeluaran pada rentang terpilih.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[var(--border)]">
              {topExpenses.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium">
                      {tx.merchant ||
                        tx.notes ||
                        tx.category?.name ||
                        "Pengeluaran"}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--foreground-subtle)]">
                      <span>{formatDateID(tx.transaction_date)}</span>
                      <span
                        aria-hidden="true"
                        className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                      />
                      <span className="truncate">
                        {tx.category?.name ?? "Umum"}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-[var(--expense)]">
                    -{formatIDR(Number(tx.amount))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
