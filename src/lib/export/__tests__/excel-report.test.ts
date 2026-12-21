import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { buildMyFlowExcelReport } from "../excel-report";
import type { Account, Transaction } from "@/types/database";

const MOCK_ACCOUNTS: Account[] = [
  {
    id: "acc-1",
    user_id: "u-1",
    name: "BCA Tabungan",
    type: "bank",
    initial_balance: 10_000_000,
    current_balance: 18_450_000,
    is_archived: false,
    include_in_net_worth: true,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-12-20T00:00:00Z",
  },
  {
    id: "acc-2",
    user_id: "u-1",
    name: "GoPay E-wallet",
    type: "ewallet",
    initial_balance: 500_000,
    current_balance: 1_850_000,
    is_archived: false,
    include_in_net_worth: true,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-12-20T00:00:00Z",
  },
];

const MOCK_TXS: Transaction[] = [
  {
    id: "tx-1",
    user_id: "u-1",
    type: "income",
    transaction_date: "2026-11-01",
    amount: 12_500_000,
    account_id: "acc-1",
    destination_account_id: null,
    category_id: "cat-gaji",
    merchant: "PT Teknologi Nusantara",
    notes: "Gaji November",
    receipt_path: null,
    source: "manual",
    recurring_schedule_id: null,
    deleted_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    account: MOCK_ACCOUNTS[0],
    category: {
      id: "cat-gaji",
      user_id: "u-1",
      name: "Gaji",
      flow_type: "income",
      icon: "briefcase",
      color: "#047857",
      is_default: true,
      created_at: "2026-09-01T00:00:00Z",
    },
  },
  {
    id: "tx-2",
    user_id: "u-1",
    type: "expense",
    transaction_date: "2026-11-12",
    amount: 1_750_000,
    account_id: "acc-2",
    destination_account_id: null,
    category_id: "cat-makan",
    merchant: "Sushi Tei & Kopi Kenangan",
    notes: "Makan bulanan",
    receipt_path: "u-1/struk.jpg",
    source: "manual",
    recurring_schedule_id: null,
    deleted_at: null,
    created_at: "2026-11-12T00:00:00Z",
    updated_at: "2026-11-12T00:00:00Z",
    account: MOCK_ACCOUNTS[1],
    category: {
      id: "cat-makan",
      user_id: "u-1",
      name: "Makanan & Minuman",
      flow_type: "expense",
      icon: "utensils",
      color: "#EA580C",
      is_default: true,
      created_at: "2026-09-01T00:00:00Z",
    },
  },
  {
    id: "tx-3",
    user_id: "u-1",
    type: "income",
    transaction_date: "2026-12-01",
    amount: 14_750_000,
    account_id: "acc-1",
    destination_account_id: null,
    category_id: "cat-gaji",
    merchant: "PT Teknologi Nusantara",
    notes: "Gaji Desember",
    receipt_path: null,
    source: "recurring",
    recurring_schedule_id: null,
    deleted_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    account: MOCK_ACCOUNTS[0],
    category: {
      id: "cat-gaji",
      user_id: "u-1",
      name: "Gaji",
      flow_type: "income",
      icon: "briefcase",
      color: "#047857",
      is_default: true,
      created_at: "2026-09-01T00:00:00Z",
    },
  },
  {
    id: "tx-4",
    user_id: "u-1",
    type: "expense",
    transaction_date: "2026-12-10",
    amount: 930_000,
    account_id: "acc-1",
    destination_account_id: null,
    category_id: "cat-tagihan",
    merchant: "PLN & Biznet",
    notes: "Listrik & Internet",
    receipt_path: null,
    source: "import",
    recurring_schedule_id: null,
    deleted_at: null,
    created_at: "2026-12-10T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
    account: MOCK_ACCOUNTS[0],
    category: {
      id: "cat-tagihan",
      user_id: "u-1",
      name: "Tagihan & Utilitas",
      flow_type: "expense",
      icon: "receipt",
      color: "#D97706",
      is_default: true,
      created_at: "2026-09-01T00:00:00Z",
    },
  },
];

describe("Styled MyFlow Excel Export + Native OOXML Charts", () => {
  it("generates a valid styled workbook with 2 sheets and 2 embedded native OOXML charts", async () => {
    const buffer = await buildMyFlowExcelReport({
      transactions: MOCK_TXS,
      accounts: MOCK_ACCOUNTS,
      from: "2026-11-01",
      to: "2026-12-31",
      userName: "Raka Pratama",
    });

    expect(buffer.length).toBeGreaterThan(5000);

    // 1. Verify ZIP & OOXML chart structure
    const zip = await JSZip.loadAsync(buffer);
    const contentTypes = await zip.file("[Content_Types].xml")?.async("string");
    const sheet1Xml = await zip.file("xl/worksheets/sheet1.xml")?.async("string");
    const sheet1Rels = await zip.file("xl/worksheets/_rels/sheet1.xml.rels")?.async("string");
    const drawingXml = await zip.file("xl/drawings/drawing1.xml")?.async("string");
    const drawingRels = await zip.file("xl/drawings/_rels/drawing1.xml.rels")?.async("string");
    const chart1Xml = await zip.file("xl/charts/chart1.xml")?.async("string");
    const chart2Xml = await zip.file("xl/charts/chart2.xml")?.async("string");

    expect(contentTypes).toContain("/xl/drawings/drawing1.xml");
    expect(contentTypes).toContain("/xl/charts/chart1.xml");
    expect(contentTypes).toContain("/xl/charts/chart2.xml");

    expect(sheet1Xml).toMatch(/<drawing r:id="rId\d+"\/>/);
    const relIdMatch = sheet1Xml?.match(/<drawing r:id="(rId\d+)"\/>/);
    expect(relIdMatch?.[1]).toBeTruthy();
    expect(sheet1Rels).toContain(`Id="${relIdMatch?.[1]}"`);
    expect(sheet1Rels).toContain(`Target="../drawings/drawing1.xml"`);

    expect(drawingXml).toContain('r:id="rId1"');
    expect(drawingXml).toContain('r:id="rId2"');
    expect(drawingRels).toContain('Target="../charts/chart1.xml"');
    expect(drawingRels).toContain('Target="../charts/chart2.xml"');

    // Verify chart 1 (Clustered Column) and chart 2 (Doughnut) bind to sheet1 with XML-escaped sheet name
    expect(chart1Xml).toContain("<c:barChart>");
    expect(chart1Xml).toContain("Ringkasan &amp; Grafik");
    expect(chart1Xml).toContain("Nov 26");
    expect(chart1Xml).toContain("Des 26");

    expect(chart2Xml).toContain("<c:doughnutChart>");
    expect(chart2Xml).toContain("Makanan &amp; Minuman");
    expect(chart2Xml).toContain("Tagihan &amp; Utilitas");

    // 2. Verify ExcelJS can cleanly parse the generated workbook back
    const parsed = new ExcelJS.Workbook();
    await parsed.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(parsed.worksheets.map((w) => w.name)).toEqual([
      "Ringkasan & Grafik",
      "Transaksi",
    ]);

    const wsSummary = parsed.getWorksheet("Ringkasan & Grafik")!;
    expect(wsSummary.getCell("A1").value).toBe("MYFLOW — LAPORAN KEUANGAN PRIBADI");
    expect(wsSummary.getCell("A5").value).toBe(27_250_000); // Total Pemasukan
    expect(wsSummary.getCell("C5").value).toBe(2_680_000); // Total Pengeluaran

    const wsTx = parsed.getWorksheet("Transaksi")!;
    expect(wsTx.getCell("B5").value).toBe("Pemasukan");
    expect(wsTx.getCell("C5").value).toBe(12_500_000);
    expect(wsTx.getCell("J6").value).toBe("Ada");
  });

  it("handles empty transactions gracefully without crashing", async () => {
    const buffer = await buildMyFlowExcelReport({
      transactions: [],
      accounts: [],
      from: null,
      to: null,
    });
    expect(buffer.length).toBeGreaterThan(2000);
    const parsed = new ExcelJS.Workbook();
    await parsed.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(parsed.worksheets).toHaveLength(2);
  });
});
