import { describe, expect, it } from "vitest";
import { getPaydayPeriodForDate, prorate14DayBudget } from "@/lib/finance/cycles";
import { advanceDueDate } from "@/lib/recurring/engine";
import { parsePdfStatementText, parseSpreadsheetRows } from "@/lib/import/parser";
import {
  appendZerosToAmount,
  canAppendZeros,
  formatAmountInput,
  parseAmountInput,
} from "@/lib/utils";

describe("Payday cycle & 14-day prorated budgets", () => {
  it("computes standard calendar month for payday=1", () => {
    const p = getPaydayPeriodForDate("2026-12-16", 1);
    expect(p).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      cycleMonth: "2026-12",
      totalDays: 31,
    });
  });

  it("computes cross-month payday cycle for payday=25", () => {
    const p = getPaydayPeriodForDate("2026-12-16", 25);
    expect(p.startDate).toBe("2026-11-25");
    expect(p.endDate).toBe("2026-12-24");
    expect(p.cycleMonth).toBe("2026-11");
  });

  it("clamps payday=31 to Feb 28 on non-leap years", () => {
    const p = getPaydayPeriodForDate("2026-03-10", 31);
    expect(p.startDate).toBe("2026-02-28");
    expect(p.endDate).toBe("2026-03-30");
  });

  it("prorates a 14-day budget across 22 active days in December", () => {
    const result = prorate14DayBudget(
      20_000,
      "2026-12-10",
      "2026-12-23",
      "2026-12-01",
      "2026-12-31"
    );
    expect(result).toBe(20_000);

    const partial = prorate14DayBudget(
      20_000,
      "2026-12-10",
      "2026-12-31",
      "2026-12-01",
      "2026-12-31"
    );
    expect(partial).toBe(31_428.57);
  });
});

describe("Recurring schedule date advancement", () => {
  it("clamps monthly recurrence from Jan 31 to Feb 28", () => {
    expect(advanceDueDate("2026-01-31", "monthly", 1)).toBe("2026-02-28");
  });

  it("advances weekly recurrence by 7 days", () => {
    expect(advanceDueDate("2026-12-16", "weekly", 1)).toBe("2026-12-23");
  });
});

describe("Bank statement parsers (Excel/CSV & PDF)", () => {
  it("parses Indonesian formatted Excel/CSV rows", () => {
    const rows = parseSpreadsheetRows([
      {
        Tanggal: "16/12/2026",
        Keterangan: "QRIS KOPI KENANGAN",
        Debet: "45.000,00",
        Kredit: "",
      },
      {
        Tanggal: "15/12/2026",
        Keterangan: "TRANSFER GAJI",
        Debet: "",
        Kredit: "5.000.000,00",
      },
    ]);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: "2026-12-16",
      amount: 45_000,
      type: "expense",
    });
    expect(rows[1]).toMatchObject({
      date: "2026-12-15",
      amount: 5_000_000,
      type: "income",
    });
  });

  it("parses bank mutasi PDF lines with DB/CR markers", () => {
    const text = `
      16/12/2026 PEMBAYARAN PLN 120.000,00 DB
      15/12/2026 GAJI BULANAN 5.000.000,00 CR
    `;
    const rows = parsePdfStatementText(text);
    expect(rows).toHaveLength(2);
    expect(rows[0].type).toBe("expense");
    expect(rows[0].amount).toBe(120_000);
    expect(rows[1].type).toBe("income");
    expect(rows[1].amount).toBe(5_000_000);
  });
});

describe("Amount input formatting & +000 helper", () => {
  it("formats integers, decimals, zeros, and negative balances", () => {
    expect(formatAmountInput("1500000")).toBe("1.500.000");
    expect(formatAmountInput("005000")).toBe("5.000");
    expect(formatAmountInput("12500,75")).toBe("12.500,75");
    expect(formatAmountInput(0)).toBe("");
    expect(formatAmountInput(0, { allowZero: true })).toBe("0");
    expect(formatAmountInput(-1500000)).toBe("");
    expect(formatAmountInput(-1500000, { allowNegative: true })).toBe("-1.500.000");
    expect(formatAmountInput("-", { allowNegative: true })).toBe("-");
    expect(formatAmountInput("-50000", { allowNegative: true })).toBe("-50.000");
  });

  it("parses formatted Indonesian amounts safely", () => {
    expect(parseAmountInput("1.500.000")).toBe(1_500_000);
    expect(parseAmountInput("12.500,75")).toBe(12_500.75);
    expect(parseAmountInput("-1.500.000")).toBe(-1_500_000);
    expect(parseAmountInput("-")).toBe(0);
    expect(parseAmountInput("")).toBe(0);
  });

  it("appends triple zeros safely without creating leading zeros or decimals", () => {
    expect(canAppendZeros("")).toBe(false);
    expect(canAppendZeros("0")).toBe(false);
    expect(canAppendZeros("-")).toBe(false);
    expect(canAppendZeros("12,5")).toBe(false);
    expect(canAppendZeros("15")).toBe(true);
    expect(appendZerosToAmount("15")).toBe("15.000");
    expect(appendZerosToAmount("15.000")).toBe("15.000.000");
    expect(appendZerosToAmount("-5", "000", { allowNegative: true })).toBe("-5.000");
    expect(appendZerosToAmount("")).toBe("");
  });
});
