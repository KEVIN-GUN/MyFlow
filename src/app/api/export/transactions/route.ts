import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/server";
import { toISODate } from "@/lib/utils";
import type { Transaction } from "@/types/database";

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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const accountId = searchParams.get("account");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let query = supabase
    .from("transactions")
    .select(
      "*, account:accounts!transactions_account_id_fkey(name), destination_account:accounts!transactions_destination_account_id_fkey(name), category:categories(name)"
    )
    .is("deleted_at", null)
    .order("transaction_date", { ascending: false });

  if (from) query = query.gte("transaction_date", from);
  if (to) query = query.lte("transaction_date", to);
  if (accountId) {
    query = query.or(`account_id.eq.${accountId},destination_account_id.eq.${accountId}`);
  }

  const { data: rows, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const txs = (rows as Transaction[]) ?? [];

  // Sheet 1: Transaksi
  const txSheetData = txs.map((tx) => ({
    Tanggal: tx.transaction_date,
    "Jenis transaksi": TYPE_LABEL_ID[tx.type] ?? tx.type,
    "Nominal (Rp)": Number(tx.amount),
    Kategori: tx.category?.name ?? "",
    Rekening: tx.account?.name ?? "",
    "Rekening tujuan": tx.destination_account?.name ?? "",
    Catatan: tx.notes ?? "",
    Merchant: tx.merchant ?? "",
    Sumber: SOURCE_LABEL_ID[tx.source] ?? tx.source,
    "Lampiran Struk": tx.receipt_path ? "Ada" : "Tidak",
  }));

  // Sheet 2: Ringkasan Laporan
  let totalIncome = 0;
  let totalExpense = 0;
  const byCat = new Map<string, { type: string; total: number; count: number }>();

  for (const tx of txs) {
    if (tx.type === "income") {
      totalIncome += Number(tx.amount);
      const key = tx.category?.name ?? "Pemasukan Lainnya";
      const cur = byCat.get(key) ?? { type: "Pemasukan", total: 0, count: 0 };
      cur.total += Number(tx.amount);
      cur.count += 1;
      byCat.set(key, cur);
    } else if (tx.type === "expense") {
      totalExpense += Number(tx.amount);
      const key = tx.category?.name ?? "Pengeluaran Lainnya";
      const cur = byCat.get(key) ?? { type: "Pengeluaran", total: 0, count: 0 };
      cur.total += Number(tx.amount);
      cur.count += 1;
      byCat.set(key, cur);
    }
  }

  const summaryRows = [
    { Metrik: "Periode Dari", Nilai: from || "Semua" },
    { Metrik: "Periode Sampai", Nilai: to || "Semua" },
    { Metrik: "Total Pemasukan (Rp)", Nilai: totalIncome },
    { Metrik: "Total Pengeluaran (Rp)", Nilai: totalExpense },
    { Metrik: "Arus Kas Bersih (Rp)", Nilai: totalIncome - totalExpense },
    { Metrik: "", Nilai: "" },
    { Metrik: "--- Rincian per Kategori ---", Nilai: "" },
    ...Array.from(byCat.entries()).map(([cat, info]) => ({
      Metrik: `[${info.type}] ${cat} (${info.count}x)`,
      Nilai: info.total,
    })),
  ];

  const wb = XLSX.utils.book_new();
  const wsTx = XLSX.utils.json_to_sheet(
    txSheetData.length > 0
      ? txSheetData
      : [
          {
            Tanggal: "",
            "Jenis transaksi": "",
            "Nominal (Rp)": 0,
            Kategori: "",
            Rekening: "",
            "Rekening tujuan": "",
            Catatan: "",
            Merchant: "",
            Sumber: "",
            "Lampiran Struk": "",
          },
        ]
  );
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);

  XLSX.utils.book_append_sheet(wb, wsTx, "Transaksi");
  XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan Laporan");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const filename = `myflow-laporan-${toISODate(new Date())}.xlsx`;

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
