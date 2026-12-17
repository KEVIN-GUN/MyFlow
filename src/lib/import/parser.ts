export interface ParsedStatementRow {
  rowIndex: number;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
  type: "expense" | "income";
  merchant: string;
}

/**
 * Normalizes common Indonesian/ISO date strings (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD/MM) to YYYY-MM-DD.
 */
export function normalizeStatementDate(raw: unknown, fallbackYear = new Date().getFullYear()): string | null {
  if (typeof raw === "number" && raw > 25000 && raw < 80000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86_400_000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
      d.getUTCDate()
    ).padStart(2, "0")}`;
  }

  const s = String(raw ?? "").trim();
  if (!s) return null;

  // YYYY-MM-DD
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }

  // DD/MM (common in BCA PDF mutasi)
  const dm = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (dm) {
    return `${fallbackYear}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
  }

  return null;
}

/**
 * Parses Indonesian / English formatted currency numbers like "1.250.000,00" or "1,250,000.00" or "-45000".
 */
export function parseStatementAmount(raw: unknown): number {
  if (typeof raw === "number") return raw;
  const s = String(raw ?? "")
    .replace(/Rp|\s/gi, "")
    .trim();
  if (!s) return 0;

  // Handle DB/CR suffixes
  const isDebit = /DB|DR|DEBIT/i.test(s);
  const cleaned = s.replace(/DB|CR|DR|DEBIT|KREDIT/gi, "");

  // Determine decimal separator (last dot or comma followed by 2 digits)
  let normalized = cleaned;
  if (/,\d{2}$/.test(cleaned) && cleaned.includes(".")) {
    // 1.250.000,00 -> 1250000.00
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/\.\d{2}$/.test(cleaned) && cleaned.includes(",")) {
    // 1,250,000.00 -> 1250000.00
    normalized = cleaned.replace(/,/g, "");
  } else if (/,\d{2}$/.test(cleaned)) {
    normalized = cleaned.replace(",", ".");
  } else {
    normalized = cleaned.replace(/[.,](?=\d{3}(\D|$))/g, "");
  }

  const num = Number(normalized);
  if (Number.isNaN(num)) return 0;
  return isDebit ? -Math.abs(num) : num;
}

/**
 * Extracts rows from an array of spreadsheet objects (Excel/CSV).
 */
export function parseSpreadsheetRows(rows: Record<string, unknown>[]): ParsedStatementRow[] {
  const results: ParsedStatementRow[] = [];

  rows.forEach((row, idx) => {
    const keys = Object.keys(row);
    const findVal = (patterns: RegExp[]) => {
      const k = keys.find((key) => patterns.some((p) => p.test(key)));
      return k ? row[k] : undefined;
    };

    const rawDate = findVal([/tanggal/i, /date/i, /tgl/i, /waktu/i]);
    const date = normalizeStatementDate(rawDate);
    if (!date) return;

    const desc = String(
      findVal([/keterangan/i, /deskripsi/i, /description/i, /uraian/i, /catatan/i, /merchant/i]) ??
        ""
    ).trim();

    const debitRaw = findVal([/debet|debit|keluar|pengeluaran/i]);
    const creditRaw = findVal([/kredit|credit|masuk|pemasukan/i]);
    const amountRaw = findVal([/nominal|jumlah|amount|mutasi/i]);
    const typeRaw = String(findVal([/tipe|jenis|type|db\/cr/i]) ?? "").toLowerCase();

    let amount = 0;
    let type: "expense" | "income" = "expense";

    const debitVal = Math.abs(parseStatementAmount(debitRaw));
    const creditVal = Math.abs(parseStatementAmount(creditRaw));

    if (debitVal > 0 && creditVal === 0) {
      amount = debitVal;
      type = "expense";
    } else if (creditVal > 0 && debitVal === 0) {
      amount = creditVal;
      type = "income";
    } else if (amountRaw !== undefined) {
      const parsed = parseStatementAmount(amountRaw);
      amount = Math.abs(parsed);
      if (parsed > 0 && (typeRaw.includes("cr") || typeRaw.includes("masuk") || typeRaw.includes("pemasukan"))) {
        type = "income";
      } else if (parsed < 0 || typeRaw.includes("db") || typeRaw.includes("keluar") || typeRaw.includes("pengeluaran")) {
        type = "expense";
      } else if (parsed > 0 && !String(amountRaw).includes("-")) {
        type = String(amountRaw).toUpperCase().includes("DB") ? "expense" : "income";
      }
    }

    if (amount <= 0) return;

    results.push({
      rowIndex: idx + 1,
      date,
      description: desc || "Mutasi Rekening",
      amount,
      type,
      merchant: desc.slice(0, 45),
    });
  });

  return results;
}

/**
 * Heuristic parser for Indonesian bank statement PDF text lines (e.g. BCA / Mandiri / generic).
 */
export function parsePdfStatementText(text: string): ParsedStatementRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ParsedStatementRow[] = [];
  const currentYear = new Date().getFullYear();

  lines.forEach((line, idx) => {
    // Match leading date: DD/MM/YYYY, DD/MM, or YYYY-MM-DD
    const dateMatch = line.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+(.+)$/);
    if (!dateMatch) return;

    const date = normalizeStatementDate(dateMatch[1], currentYear);
    if (!date) return;

    const rest = dateMatch[2];
    // Look for amount pattern like 125.000,00 DB or 500,000.00 CR or 45.000
    const amtMatch = rest.match(/([\d.,]+)\s*(DB|CR|DR)?(?:\s+[\d.,]+)?$/i);
    if (!amtMatch) return;

    const amount = Math.abs(parseStatementAmount(amtMatch[1]));
    if (amount <= 0) return;

    const marker = (amtMatch[2] ?? "").toUpperCase();
    const type: "expense" | "income" = marker === "CR" ? "income" : "expense";
    const description = rest.slice(0, amtMatch.index).trim() || "Mutasi PDF";

    results.push({
      rowIndex: idx + 1,
      date,
      description,
      amount,
      type,
      merchant: description.slice(0, 45),
    });
  });

  return results;
}
