import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/server";
import { parsePdfStatementText, parseSpreadsheetRows } from "@/lib/import/parser";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "File tidak ditemukan." }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const buffer = Buffer.from(await file.arrayBuffer());

    let parsedRows = [];
    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: "",
      });
      parsedRows = parseSpreadsheetRows(jsonRows);
    } else if (ext === "pdf") {
      const pdfParse = (await import("pdf-parse")).default;
      const pdfData = await pdfParse(buffer);
      parsedRows = parsePdfStatementText(pdfData.text || "");
    } else {
      return NextResponse.json(
        { error: "Format file tidak didukung. Gunakan .xlsx, .xls, .csv, atau .pdf." },
        { status: 400 }
      );
    }

    // Check potential duplicates against existing non-deleted transactions
    const { data: existingTx } = await supabase
      .from("transactions")
      .select("transaction_date, amount, type")
      .is("deleted_at", null)
      .order("transaction_date", { ascending: false })
      .limit(500);

    const existingSet = new Set(
      (existingTx ?? []).map(
        (t) => `${t.transaction_date}|${Number(t.amount)}|${t.type}`
      )
    );

    const enriched = parsedRows.map((row) => ({
      ...row,
      isDuplicate: existingSet.has(`${row.date}|${row.amount}|${row.type}`),
    }));

    return NextResponse.json({
      fileName: file.name,
      totalParsed: enriched.length,
      rows: enriched,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses file mutasi." },
      { status: 500 }
    );
  }
}
