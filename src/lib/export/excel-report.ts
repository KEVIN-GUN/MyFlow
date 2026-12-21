import ExcelJS from "exceljs";
import { ACCOUNT_TYPE_LABELS, formatDateID, toISODate } from "@/lib/utils";
import type { Account, Transaction } from "@/types/database";
import {
  injectNativeChartsIntoXlsx,
  type ColumnChartSpec,
  type DoughnutChartSpec,
} from "./ooxml-charts";

const TYPE_LABEL_ID: Record<string, string> = {
  expense: "Pengeluaran",
  income: "Pemasukan",
  transfer: "Transfer",
  balance_adjustment: "Penyesuaian Saldo",
};

const SOURCE_LABEL_ID: Record<string, string> = {
  manual: "Manual",
  import: "Impor Mutasi",
  recurring: "Berulang",
};

const MONTH_SHORT_ID = [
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

const CHART_PALETTE_HEX = [
  "065F46", // Deep Forest Emerald
  "0284C7", // Sky Blue
  "D97706", // Amber
  "C2410C", // Terracotta
  "DB2777", // Rose
  "0D9488", // Teal
  "475569", // Slate
  "059669", // Emerald
  "2563EB", // Royal Blue
  "64748B", // Muted Slate
];

const IDR_FORMAT = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
const PCT_FORMAT = "0.0%";

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${MONTH_SHORT_ID[m - 1] ?? m} ${String(y).slice(-2)}`;
}

function parseYMDToUTCDate(ymd: string): Date {
  const [y, m, d] = ymd.split("T")[0].split("-").map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function thinBorder(color = "FFE2E8F0"): Partial<ExcelJS.Borders> {
  return {
    top: { style: "thin", color: { argb: color } },
    left: { style: "thin", color: { argb: color } },
    bottom: { style: "thin", color: { argb: color } },
    right: { style: "thin", color: { argb: color } },
  };
}

export interface BuildExcelReportInput {
  transactions: Transaction[];
  accounts?: Account[];
  from?: string | null;
  to?: string | null;
  userName?: string | null;
}

export async function buildMyFlowExcelReport(
  input: BuildExcelReportInput
): Promise<Buffer> {
  const { transactions, accounts = [], from, to, userName } = input;

  const wb = new ExcelJS.Workbook();
  wb.creator = "MyFlow";
  wb.created = new Date();
  wb.modified = new Date();

  // Compute aggregates
  let totalIncome = 0;
  let totalExpense = 0;

  const monthlyMap = new Map<string, { income: number; expense: number }>();
  const categoryMap = new Map<string, { total: number; count: number }>();

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    const ym = (tx.transaction_date || "").slice(0, 7);

    if (tx.type === "income") {
      totalIncome += amt;
      if (ym) {
        const cur = monthlyMap.get(ym) ?? { income: 0, expense: 0 };
        cur.income += amt;
        monthlyMap.set(ym, cur);
      }
    } else if (tx.type === "expense") {
      totalExpense += amt;
      if (ym) {
        const cur = monthlyMap.get(ym) ?? { income: 0, expense: 0 };
        cur.expense += amt;
        monthlyMap.set(ym, cur);
      }
      const catName = tx.category?.name || "Pengeluaran Lainnya";
      const curCat = categoryMap.get(catName) ?? { total: 0, count: 0 };
      curCat.total += amt;
      curCat.count += 1;
      categoryMap.set(catName, curCat);
    }
  }

  const netCashflow = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? netCashflow / totalIncome : 0;

  const monthlySorted = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, v]) => ({
      ym,
      label: formatMonthLabel(ym),
      income: v.income,
      expense: v.expense,
    }));

  const categoriesSorted = Array.from(categoryMap.entries())
    .sort(([, a], [, b]) => b.total - a.total)
    .map(([name, v]) => ({ name, total: v.total, count: v.count }));

  const periodLabel =
    from && to
      ? `${formatDateID(from)} – ${formatDateID(to)}`
      : from
        ? `Mulai ${formatDateID(from)}`
        : to
          ? `Sampai ${formatDateID(to)}`
          : "Semua Periode";

  // =========================================================================
  // SHEET 1: Ringkasan & Grafik (Executive Dashboard + Native Charts)
  // =========================================================================
  const summarySheetName = "Ringkasan & Grafik";
  const wsSummary = wb.addWorksheet(summarySheetName, {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: "FF065F46" } },
  });

  wsSummary.columns = [
    { width: 26 }, // A: Label / Bulan / Kategori
    { width: 19 }, // B: Pemasukan / Transaksi
    { width: 19 }, // C: Pengeluaran / Total
    { width: 19 }, // D: Arus Bersih / Porsi
    { width: 14 }, // E: Rasio / Status
    { width: 3 },  // F: Gutter spacer
    { width: 16 }, // G..M: Native Charts & KPI area
    { width: 16 }, // H
    { width: 16 }, // I
    { width: 16 }, // J
    { width: 16 }, // K
    { width: 16 }, // L
    { width: 16 }, // M
  ];

  // Executive Brand Header Banner (A1:M2)
  wsSummary.mergeCells("A1:M1");
  wsSummary.mergeCells("A2:M2");
  wsSummary.getRow(1).height = 30;
  wsSummary.getRow(2).height = 20;

  const titleCell = wsSummary.getCell("A1");
  titleCell.value = "MYFLOW — LAPORAN KEUANGAN PRIBADI";
  titleCell.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };

  const subCell = wsSummary.getCell("A2");
  subCell.value = `Periode: ${periodLabel}   |   Diekspor: ${formatDateID(toISODate(new Date()))}${
    userName ? `   |   Pemilik: ${userName}` : ""
  }`;
  subCell.font = { name: "Calibri", size: 10, color: { argb: "FFD1FAE5" } };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };

  wsSummary.getRow(3).height = 12;

  // 4 Executive KPI Cards (Rows 4–6)
  const kpiCards = [
    {
      rangeTop: "A4:B4",
      rangeVal: "A5:B6",
      label: "TOTAL PEMASUKAN",
      value: totalIncome,
      numFmt: IDR_FORMAT,
      bg: "FFECFDF5",
      labelColor: "FF065F46",
      valueColor: "FF047857",
      borderColor: "FFA7F3D0",
    },
    {
      rangeTop: "C4:D4",
      rangeVal: "C5:D6",
      label: "TOTAL PENGELUARAN",
      value: totalExpense,
      numFmt: IDR_FORMAT,
      bg: "FFFEF2F2",
      labelColor: "FF991B1B",
      valueColor: "FFDC2626",
      borderColor: "FFFECACA",
    },
    {
      rangeTop: "G4:I4",
      rangeVal: "G5:I6",
      label: "ARUS KAS BERSIH (SELISIH)",
      value: netCashflow,
      numFmt: IDR_FORMAT,
      bg: "FFF8FAFC",
      labelColor: "FF334155",
      valueColor: netCashflow >= 0 ? "FF047857" : "FFDC2626",
      borderColor: "FFCBD5E1",
    },
    {
      rangeTop: "K4:M4",
      rangeVal: "K5:M6",
      label: "RASIO TABUNGAN",
      value: savingsRate,
      numFmt: PCT_FORMAT,
      bg: "FFF8FAFC",
      labelColor: "FF334155",
      valueColor: "FF0F172A",
      borderColor: "FFCBD5E1",
    },
  ];

  wsSummary.getRow(4).height = 20;
  wsSummary.getRow(5).height = 22;
  wsSummary.getRow(6).height = 14;

  for (const card of kpiCards) {
    wsSummary.mergeCells(card.rangeTop);
    wsSummary.mergeCells(card.rangeVal);

    const topCell = wsSummary.getCell(card.rangeTop.split(":")[0]);
    topCell.value = card.label;
    topCell.font = { name: "Calibri", size: 9, bold: true, color: { argb: card.labelColor } };
    topCell.alignment = { vertical: "bottom", horizontal: "left", indent: 1 };
    topCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: card.bg } };

    const valCell = wsSummary.getCell(card.rangeVal.split(":")[0]);
    valCell.value = card.value;
    valCell.numFmt = card.numFmt;
    valCell.font = { name: "Calibri", size: 15, bold: true, color: { argb: card.valueColor } };
    valCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    valCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: card.bg } };

    // Apply crisp outer box borders across merged range
    const [startTop, endTop] = card.rangeTop.split(":");
    const [startVal, endVal] = card.rangeVal.split(":");
    const c1 = wsSummary.getCell(startTop).col;
    const c2 = wsSummary.getCell(endTop).col;
    const r1 = wsSummary.getCell(startTop).row;
    const r2 = wsSummary.getCell(endVal).row;
    for (let r = Number(r1); r <= Number(r2); r++) {
      for (let c = Number(c1); c <= Number(c2); c++) {
        const cell = wsSummary.getCell(r, c);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: card.bg } };
        cell.border = {
          top: r === Number(r1) ? { style: "thin", color: { argb: card.borderColor } } : undefined,
          bottom: r === Number(r2) ? { style: "thin", color: { argb: card.borderColor } } : undefined,
          left: c === Number(c1) ? { style: "thin", color: { argb: card.borderColor } } : undefined,
          right: c === Number(c2) ? { style: "thin", color: { argb: card.borderColor } } : undefined,
        };
      }
    }
    void startVal;
  }

  wsSummary.getRow(7).height = 14;

  // -------------------------------------------------------------------------
  // Table 1 (Left): Tren Arus Kas Bulanan (A8:E...)
  // -------------------------------------------------------------------------
  let cursorRow = 8;
  wsSummary.mergeCells(`A${cursorRow}:E${cursorRow}`);
  const sec1 = wsSummary.getCell(`A${cursorRow}`);
  sec1.value = "Tren Arus Kas Bulanan";
  sec1.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF0F172A" } };
  wsSummary.getRow(cursorRow).height = 24;
  cursorRow += 1;

  const monthlyHeaderRow = cursorRow;
  const monthlyHeaders = [
    "Bulan",
    "Pemasukan",
    "Pengeluaran",
    "Arus Bersih",
    "Rasio",
  ];
  wsSummary.getRow(monthlyHeaderRow).height = 24;
  monthlyHeaders.forEach((h, i) => {
    const c = wsSummary.getCell(monthlyHeaderRow, i + 1);
    c.value = h;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    c.alignment = { vertical: "middle", horizontal: i === 0 ? "left" : "right", indent: i === 0 ? 1 : 0 };
    c.border = thinBorder("FF0F172A");
  });
  cursorRow += 1;

  const monthlyDataStart = cursorRow;
  const effectiveMonthly =
    monthlySorted.length > 0
      ? monthlySorted
      : [{ ym: toISODate(new Date()).slice(0, 7), label: formatMonthLabel(toISODate(new Date()).slice(0, 7)), income: 0, expense: 0 }];

  effectiveMonthly.forEach((m, idx) => {
    const r = cursorRow;
    wsSummary.getRow(r).height = 21;
    const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";

    const cMonth = wsSummary.getCell(r, 1);
    cMonth.value = m.label;
    cMonth.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF1E293B" } };
    cMonth.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const cInc = wsSummary.getCell(r, 2);
    cInc.value = m.income;
    cInc.numFmt = IDR_FORMAT;
    cInc.font = { name: "Calibri", size: 10, color: { argb: "FF047857" } };
    cInc.alignment = { vertical: "middle", horizontal: "right" };

    const cExp = wsSummary.getCell(r, 3);
    cExp.value = m.expense;
    cExp.numFmt = IDR_FORMAT;
    cExp.font = { name: "Calibri", size: 10, color: { argb: "FFDC2626" } };
    cExp.alignment = { vertical: "middle", horizontal: "right" };

    const cNet = wsSummary.getCell(r, 4);
    cNet.value = { formula: `B${r}-C${r}`, result: m.income - m.expense };
    cNet.numFmt = IDR_FORMAT;
    cNet.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: m.income - m.expense >= 0 ? "FF0F172A" : "FFDC2626" },
    };
    cNet.alignment = { vertical: "middle", horizontal: "right" };

    const cRate = wsSummary.getCell(r, 5);
    cRate.value = {
      formula: `IF(B${r}>0,(B${r}-C${r})/B${r},0)`,
      result: m.income > 0 ? (m.income - m.expense) / m.income : 0,
    };
    cRate.numFmt = PCT_FORMAT;
    cRate.font = { name: "Calibri", size: 10, color: { argb: "FF475569" } };
    cRate.alignment = { vertical: "middle", horizontal: "right" };

    for (let col = 1; col <= 5; col++) {
      const cell = wsSummary.getCell(r, col);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
      cell.border = thinBorder();
    }
    cursorRow += 1;
  });

  const monthlyDataEnd = cursorRow - 1;
  // Monthly Total Row
  wsSummary.getRow(cursorRow).height = 23;
  wsSummary.getCell(cursorRow, 1).value = "Total Periode";
  wsSummary.getCell(cursorRow, 2).value = {
    formula: `SUM(B${monthlyDataStart}:B${monthlyDataEnd})`,
    result: totalIncome,
  };
  wsSummary.getCell(cursorRow, 3).value = {
    formula: `SUM(C${monthlyDataStart}:C${monthlyDataEnd})`,
    result: totalExpense,
  };
  wsSummary.getCell(cursorRow, 4).value = {
    formula: `B${cursorRow}-C${cursorRow}`,
    result: netCashflow,
  };
  wsSummary.getCell(cursorRow, 5).value = {
    formula: `IF(B${cursorRow}>0,D${cursorRow}/B${cursorRow},0)`,
    result: savingsRate,
  };
  for (let col = 1; col <= 5; col++) {
    const cell = wsSummary.getCell(cursorRow, col);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } };
    cell.border = thinBorder("FFA7F3D0");
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF065F46" } };
    cell.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "right", indent: col === 1 ? 1 : 0 };
    if (col >= 2 && col <= 4) cell.numFmt = IDR_FORMAT;
    if (col === 5) cell.numFmt = PCT_FORMAT;
  }
  cursorRow += 2;

  // -------------------------------------------------------------------------
  // Table 2 (Left): Pengeluaran per Kategori (A..D)
  // -------------------------------------------------------------------------
  wsSummary.mergeCells(`A${cursorRow}:E${cursorRow}`);
  const sec2 = wsSummary.getCell(`A${cursorRow}`);
  sec2.value = "Pengeluaran per Kategori";
  sec2.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF0F172A" } };
  wsSummary.getRow(cursorRow).height = 24;
  cursorRow += 1;

  const catHeaderRow = cursorRow;
  const catHeaders = ["Kategori", "Jumlah", "Total (Rp)", "Porsi (%)", "Rata-rata"];
  wsSummary.getRow(catHeaderRow).height = 24;
  catHeaders.forEach((h, i) => {
    const c = wsSummary.getCell(catHeaderRow, i + 1);
    c.value = h;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };
    c.alignment = { vertical: "middle", horizontal: i === 0 ? "left" : "right", indent: i === 0 ? 1 : 0 };
    c.border = thinBorder("FF065F46");
  });
  cursorRow += 1;

  const catDataStart = cursorRow;
  const catTotalRowEstimate =
    catDataStart + Math.max(1, categoriesSorted.length);

  if (categoriesSorted.length === 0) {
    wsSummary.getRow(cursorRow).height = 21;
    wsSummary.getCell(cursorRow, 1).value = "Belum ada pengeluaran";
    wsSummary.getCell(cursorRow, 2).value = 0;
    wsSummary.getCell(cursorRow, 3).value = 0;
    wsSummary.getCell(cursorRow, 4).value = 0;
    wsSummary.getCell(cursorRow, 5).value = 0;
    for (let col = 1; col <= 5; col++) {
      const cell = wsSummary.getCell(cursorRow, col);
      cell.border = thinBorder();
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
    }
    cursorRow += 1;
  } else {
    categoriesSorted.forEach((cat, idx) => {
      const r = cursorRow;
      wsSummary.getRow(r).height = 21;
      const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";

      const cName = wsSummary.getCell(r, 1);
      cName.value = cat.name;
      cName.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF1E293B" } };
      cName.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

      const cCnt = wsSummary.getCell(r, 2);
      cCnt.value = cat.count;
      cCnt.numFmt = '#,##0"x"';
      cCnt.font = { name: "Calibri", size: 10, color: { argb: "FF475569" } };
      cCnt.alignment = { vertical: "middle", horizontal: "right" };

      const cTot = wsSummary.getCell(r, 3);
      cTot.value = cat.total;
      cTot.numFmt = IDR_FORMAT;
      cTot.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };
      cTot.alignment = { vertical: "middle", horizontal: "right" };

      const cPct = wsSummary.getCell(r, 4);
      cPct.value = {
        formula: `IF($C$${catTotalRowEstimate}>0,C${r}/$C$${catTotalRowEstimate},0)`,
        result: totalExpense > 0 ? cat.total / totalExpense : 0,
      };
      cPct.numFmt = PCT_FORMAT;
      cPct.font = { name: "Calibri", size: 10, color: { argb: "FF475569" } };
      cPct.alignment = { vertical: "middle", horizontal: "right" };

      const cAvg = wsSummary.getCell(r, 5);
      cAvg.value = {
        formula: `IF(B${r}>0,C${r}/B${r},0)`,
        result: cat.count > 0 ? cat.total / cat.count : 0,
      };
      cAvg.numFmt = IDR_FORMAT;
      cAvg.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
      cAvg.alignment = { vertical: "middle", horizontal: "right" };

      for (let col = 1; col <= 5; col++) {
        const cell = wsSummary.getCell(r, col);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
        cell.border = thinBorder();
      }
      cursorRow += 1;
    });
  }

  const catDataEnd = cursorRow - 1;
  wsSummary.getRow(cursorRow).height = 23;
  wsSummary.getCell(cursorRow, 1).value = "Total Pengeluaran";
  wsSummary.getCell(cursorRow, 2).value = {
    formula: `SUM(B${catDataStart}:B${catDataEnd})`,
    result: categoriesSorted.reduce((s, c) => s + c.count, 0),
  };
  wsSummary.getCell(cursorRow, 3).value = {
    formula: `SUM(C${catDataStart}:C${catDataEnd})`,
    result: totalExpense,
  };
  wsSummary.getCell(cursorRow, 4).value = totalExpense > 0 ? 1 : 0;
  wsSummary.getCell(cursorRow, 5).value = "";
  for (let col = 1; col <= 5; col++) {
    const cell = wsSummary.getCell(cursorRow, col);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF2F2" } };
    cell.border = thinBorder("FFFECACA");
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF991B1B" } };
    cell.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "right", indent: col === 1 ? 1 : 0 };
    if (col === 2) cell.numFmt = '#,##0"x"';
    if (col === 3) cell.numFmt = IDR_FORMAT;
    if (col === 4) cell.numFmt = PCT_FORMAT;
  }
  cursorRow += 2;

  // -------------------------------------------------------------------------
  // Table 3 (Left): Ringkasan Saldo Rekening (if accounts provided)
  // -------------------------------------------------------------------------
  if (accounts.length > 0) {
    wsSummary.mergeCells(`A${cursorRow}:E${cursorRow}`);
    const sec3 = wsSummary.getCell(`A${cursorRow}`);
    sec3.value = "Ringkasan Saldo Rekening";
    sec3.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF0F172A" } };
    wsSummary.getRow(cursorRow).height = 24;
    cursorRow += 1;

    const accHeaders = ["Rekening", "Jenis", "Status", "Masuk Total", "Saldo Saat Ini"];
    wsSummary.getRow(cursorRow).height = 24;
    accHeaders.forEach((h, i) => {
      const c = wsSummary.getCell(cursorRow, i + 1);
      c.value = h;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
      c.alignment = { vertical: "middle", horizontal: i === 4 ? "right" : "left", indent: i === 0 ? 1 : 0 };
      c.border = thinBorder("FF334155");
    });
    cursorRow += 1;

    const accStart = cursorRow;
    let totalNetWorth = 0;
    accounts.forEach((acc, idx) => {
      const r = cursorRow;
      wsSummary.getRow(r).height = 21;
      const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";
      const bal = Number(acc.current_balance) || 0;
      if (acc.include_in_net_worth) totalNetWorth += bal;

      wsSummary.getCell(r, 1).value = acc.name;
      wsSummary.getCell(r, 2).value = ACCOUNT_TYPE_LABELS[acc.type] ?? acc.type;
      wsSummary.getCell(r, 3).value = acc.is_archived ? "Diarsipkan" : "Aktif";
      wsSummary.getCell(r, 4).value = acc.include_in_net_worth ? "Ya" : "Tidak";
      wsSummary.getCell(r, 5).value = bal;

      for (let col = 1; col <= 5; col++) {
        const cell = wsSummary.getCell(r, col);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
        cell.border = thinBorder();
        cell.font = {
          name: "Calibri",
          size: 10,
          bold: col === 1 || col === 5,
          color: { argb: acc.is_archived ? "FF94A3B8" : "FF1E293B" },
        };
        cell.alignment = { vertical: "middle", horizontal: col === 5 ? "right" : "left", indent: col === 1 ? 1 : 0 };
        if (col === 5) cell.numFmt = IDR_FORMAT;
      }
      cursorRow += 1;
    });

    const accEnd = cursorRow - 1;
    wsSummary.getRow(cursorRow).height = 23;
    wsSummary.mergeCells(`A${cursorRow}:D${cursorRow}`);
    wsSummary.getCell(cursorRow, 1).value = "Total Saldo Bersih (Terhitung)";
    wsSummary.getCell(cursorRow, 5).value = {
      formula: `SUMIF(D${accStart}:D${accEnd},"Ya",E${accStart}:E${accEnd})`,
      result: totalNetWorth,
    };
    for (let col = 1; col <= 5; col++) {
      const cell = wsSummary.getCell(cursorRow, col);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } };
      cell.border = thinBorder("FFA7F3D0");
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF065F46" } };
      cell.alignment = { vertical: "middle", horizontal: col === 5 ? "right" : "left", indent: col === 1 ? 1 : 0 };
      if (col === 5) cell.numFmt = IDR_FORMAT;
    }
  }

  // =========================================================================
  // SHEET 2: Transaksi (Styled Ledger with Freeze Panes, AutoFilter & Totals)
  // =========================================================================
  const wsTx = wb.addWorksheet("Transaksi", {
    views: [{ state: "frozen", ySplit: 4 }],
    properties: { tabColor: { argb: "FF0F172A" } },
  });

  wsTx.columns = [
    { width: 15 }, // A: Tanggal
    { width: 18 }, // B: Jenis Transaksi
    { width: 19 }, // C: Nominal (Rp)
    { width: 22 }, // D: Kategori
    { width: 20 }, // E: Rekening
    { width: 20 }, // F: Rekening Tujuan
    { width: 24 }, // G: Merchant
    { width: 32 }, // H: Catatan
    { width: 14 }, // I: Sumber
    { width: 11 }, // J: Struk
  ];

  wsTx.mergeCells("A1:J1");
  wsTx.mergeCells("A2:J2");
  wsTx.getRow(1).height = 28;
  wsTx.getRow(2).height = 19;

  const txBanner = wsTx.getCell("A1");
  txBanner.value = "MYFLOW — RIWAYAT TRANSAKSI";
  txBanner.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  txBanner.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  txBanner.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };

  const txSub = wsTx.getCell("A2");
  txSub.value = `Periode: ${periodLabel}   |   Total Baris: ${transactions.length} transaksi`;
  txSub.font = { name: "Calibri", size: 10, color: { argb: "FFD1FAE5" } };
  txSub.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  txSub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };

  wsTx.getRow(3).height = 10;

  const txHeaders = [
    "Tanggal",
    "Jenis Transaksi",
    "Nominal (Rp)",
    "Kategori",
    "Rekening",
    "Rekening Tujuan",
    "Merchant / Toko",
    "Catatan",
    "Sumber",
    "Struk",
  ];
  wsTx.getRow(4).height = 26;
  txHeaders.forEach((h, i) => {
    const c = wsTx.getCell(4, i + 1);
    c.value = h;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    c.alignment = {
      vertical: "middle",
      horizontal: i === 2 ? "right" : i >= 8 ? "center" : "left",
      indent: i === 0 ? 1 : 0,
    };
    c.border = thinBorder("FF0F172A");
  });

  wsTx.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: 10 },
  };

  let txRow = 5;
  transactions.forEach((tx, idx) => {
    wsTx.getRow(txRow).height = 21;
    const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";
    const isIncome = tx.type === "income";
    const isExpense = tx.type === "expense";

    const cDate = wsTx.getCell(txRow, 1);
    cDate.value = parseYMDToUTCDate(tx.transaction_date);
    cDate.numFmt = "dd mmm yyyy";
    cDate.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const cType = wsTx.getCell(txRow, 2);
    cType.value = TYPE_LABEL_ID[tx.type] ?? tx.type;
    cType.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: {
        argb: isIncome ? "FF047857" : isExpense ? "FFDC2626" : "FF475569",
      },
    };

    const cAmt = wsTx.getCell(txRow, 3);
    cAmt.value = Number(tx.amount) || 0;
    cAmt.numFmt = IDR_FORMAT;
    cAmt.alignment = { vertical: "middle", horizontal: "right" };
    cAmt.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: {
        argb: isIncome ? "FF047857" : isExpense ? "FFDC2626" : "FF0F172A",
      },
    };

    wsTx.getCell(txRow, 4).value = tx.category?.name ?? "-";
    wsTx.getCell(txRow, 5).value = tx.account?.name ?? "-";
    wsTx.getCell(txRow, 6).value = tx.destination_account?.name ?? "-";
    wsTx.getCell(txRow, 7).value = tx.merchant ?? "-";
    wsTx.getCell(txRow, 8).value = tx.notes ?? "-";

    const cSrc = wsTx.getCell(txRow, 9);
    cSrc.value = SOURCE_LABEL_ID[tx.source] ?? tx.source;
    cSrc.alignment = { vertical: "middle", horizontal: "center" };

    const cReceipt = wsTx.getCell(txRow, 10);
    cReceipt.value = tx.receipt_path ? "Ada" : "-";
    cReceipt.alignment = { vertical: "middle", horizontal: "center" };

    for (let col = 1; col <= 10; col++) {
      const cell = wsTx.getCell(txRow, col);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
      cell.border = thinBorder();
      if (col !== 2 && col !== 3) {
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF1E293B" } };
      }
      if (!cell.alignment) {
        cell.alignment = { vertical: "middle", horizontal: "left" };
      }
    }

    txRow += 1;
  });

  // Live SUMIF Footer Rows on Sheet 2
  if (transactions.length > 0) {
    const lastDataRow = txRow - 1;
    txRow += 1;

    const footers = [
      {
        label: "Total Pemasukan",
        formula: `SUMIF(B5:B${lastDataRow},"Pemasukan",C5:C${lastDataRow})`,
        result: totalIncome,
        bg: "FFECFDF5",
        color: "FF047857",
        border: "FFA7F3D0",
      },
      {
        label: "Total Pengeluaran",
        formula: `SUMIF(B5:B${lastDataRow},"Pengeluaran",C5:C${lastDataRow})`,
        result: totalExpense,
        bg: "FFFEF2F2",
        color: "FFDC2626",
        border: "FFFECACA",
      },
    ];

    for (const f of footers) {
      wsTx.getRow(txRow).height = 23;
      wsTx.mergeCells(`A${txRow}:B${txRow}`);
      const lbl = wsTx.getCell(txRow, 1);
      lbl.value = f.label;
      lbl.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

      const val = wsTx.getCell(txRow, 3);
      val.value = { formula: f.formula, result: f.result };
      val.numFmt = IDR_FORMAT;
      val.alignment = { vertical: "middle", horizontal: "right" };

      for (let col = 1; col <= 3; col++) {
        const c = wsTx.getCell(txRow, col);
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: f.bg } };
        c.border = thinBorder(f.border);
        c.font = { name: "Calibri", size: 10, bold: true, color: { argb: f.color } };
      }
      txRow += 1;
    }
  }

  // Generate base ExcelJS buffer
  const rawBuffer = Buffer.from(await wb.xlsx.writeBuffer());

  // Build native OOXML charts referencing Sheet 1 tables (placed cleanly in columns G..M!)
  const columnChart: ColumnChartSpec | undefined =
    effectiveMonthly.length > 0
      ? {
          title: "Tren Pemasukan vs Pengeluaran",
          sheetName: summarySheetName,
          categories: effectiveMonthly.map((m) => m.label),
          categoryRange: `$A$${monthlyDataStart}:$A$${monthlyDataEnd}`,
          series: [
            {
              name: "Pemasukan",
              nameCell: `$B$${monthlyHeaderRow}`,
              valueRange: `$B$${monthlyDataStart}:$B$${monthlyDataEnd}`,
              values: effectiveMonthly.map((m) => m.income),
              colorHex: "047857",
            },
            {
              name: "Pengeluaran",
              nameCell: `$C$${monthlyHeaderRow}`,
              valueRange: `$C$${monthlyDataStart}:$C$${monthlyDataEnd}`,
              values: effectiveMonthly.map((m) => m.expense),
              colorHex: "DC2626",
            },
          ],
          anchor: {
            fromCol: 6, // Column G (0-based)
            fromRow: 7, // Row 8 (0-based)
            toCol: 13,  // End of Column M
            toRow: 23,  // Row 24
          },
        }
      : undefined;

  const doughnutChart: DoughnutChartSpec | undefined =
    categoriesSorted.length > 0
      ? {
          title: "Distribusi Pengeluaran per Kategori",
          sheetName: summarySheetName,
          categories: categoriesSorted.map((c) => c.name),
          categoryRange: `$A$${catDataStart}:$A$${catDataEnd}`,
          valueRange: `$C$${catDataStart}:$C$${catDataEnd}`,
          values: categoriesSorted.map((c) => c.total),
          colorsHex: CHART_PALETTE_HEX,
          anchor: {
            fromCol: 6,  // Column G
            fromRow: 24, // Row 25
            toCol: 13,   // End of Column M
            toRow: 40,   // Row 41
          },
        }
      : undefined;

  return await injectNativeChartsIntoXlsx(rawBuffer, {
    columnChart,
    doughnutChart,
  });
}
