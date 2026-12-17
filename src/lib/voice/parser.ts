export interface VoiceAccountOption {
  id: string;
  name: string;
  type?: string;
}

export interface VoiceCategoryOption {
  id: string;
  name: string;
  flow_type: "expense" | "income";
}

export interface VoiceParseContext {
  accounts: VoiceAccountOption[];
  categories: VoiceCategoryOption[];
  todayYMD?: string;
}

export interface ParsedVoiceTransaction {
  type?: "expense" | "income" | "transfer";
  amount?: number;
  date?: string;
  accountId?: string;
  destinationAccountId?: string;
  categoryId?: string;
  merchant?: string;
  notes?: string;
  matchedFields: string[];
}

// ============================================================================
// Date Helpers
// ============================================================================

const INDONESIAN_MONTHS: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  pebruari: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  nopember: 11,
  desember: 12,
  des: 12,
};

const SMALL_WORD_NUMS: Record<string, number> = {
  se: 1,
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
  sebelas: 11,
  dua_belas: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getLocalTodayYMD(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function shiftYMD(baseYMD: string, deltaDays: number): string {
  const [y, m, d] = baseYMD.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function daysInMonthUTC(y: number, m1: number): number {
  return new Date(Date.UTC(y, m1, 0)).getUTCDate();
}

function extractDate(
  text: string,
  todayYMD: string
): { date?: string; residual: string } {
  const [baseY, baseM] = todayYMD.split("-").map(Number);
  let residual = text;

  // 1. "kemarin lusa" / "lusa lalu"
  const lusaMatch = residual.match(/\b(?:kemarin\s+lusa|lusa\s+lalu)\b/i);
  if (lusaMatch) {
    return {
      date: shiftYMD(todayYMD, -2),
      residual: residual.replace(lusaMatch[0], " "),
    };
  }

  // 2. "<N> hari (yang) lalu" (numeric or word)
  const daysAgoMatch = residual.match(
    /\b(sehari|(\d{1,2}|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\s+hari(?:\s+yang)?)\s+lalu\b/i
  );
  if (daysAgoMatch) {
    let n = 1;
    if (daysAgoMatch[1].toLowerCase() !== "sehari" && daysAgoMatch[2]) {
      const raw = daysAgoMatch[2].toLowerCase();
      n = /^\d+$/.test(raw) ? Number(raw) : (SMALL_WORD_NUMS[raw] ?? 1);
    }
    return {
      date: shiftYMD(todayYMD, -n),
      residual: residual.replace(daysAgoMatch[0], " "),
    };
  }

  // 3. "seminggu lalu" / "minggu lalu"
  const weekAgoMatch = residual.match(/\b(?:seminggu|1\s+minggu|satu\s+minggu|minggu)\s+(?:yang\s+)?lalu\b/i);
  if (weekAgoMatch) {
    return {
      date: shiftYMD(todayYMD, -7),
      residual: residual.replace(weekAgoMatch[0], " "),
    };
  }

  // 4. "kemarin" / "semalam" / "tadi malam"
  const yesterdayMatch = residual.match(/\b(?:kemarin|semalam|tadi\s+malam)\b/i);
  if (yesterdayMatch) {
    return {
      date: shiftYMD(todayYMD, -1),
      residual: residual.replace(yesterdayMatch[0], " "),
    };
  }

  // 5. "besok"
  const tomorrowMatch = residual.match(/\bbesok\b/i);
  if (tomorrowMatch) {
    return {
      date: shiftYMD(todayYMD, 1),
      residual: residual.replace(tomorrowMatch[0], " "),
    };
  }

  // 6. "hari ini" / "barusan" / "baru saja" / "tadi"
  const todayMatch = residual.match(/\b(?:hari\s+ini|barusan|baru\s+saja|tadi\s+(?:pagi|siang|sore)|tadi)\b/i);
  if (todayMatch) {
    return {
      date: todayYMD,
      residual: residual.replace(todayMatch[0], " "),
    };
  }

  // 7. Explicit "tanggal <D> <bulan> (<YYYY>)?" or "<D> <bulan> (<YYYY>)?"
  const monthNamesPattern = Object.keys(INDONESIAN_MONTHS).join("|");
  const fullDateRe = new RegExp(
    `\\b(?:(?:tanggal|tgl\\.?)\\s+)?(\\d{1,2})\\s+(${monthNamesPattern})(?:\\s+(\\d{4}))?\\b`,
    "i"
  );
  const fullDateMatch = residual.match(fullDateRe);
  if (fullDateMatch) {
    const day = Number(fullDateMatch[1]);
    const month = INDONESIAN_MONTHS[fullDateMatch[2].toLowerCase()];
    const year = fullDateMatch[3] ? Number(fullDateMatch[3]) : baseY;
    if (month && day >= 1 && day <= 31) {
      const clamped = Math.min(day, daysInMonthUTC(year, month));
      return {
        date: `${year}-${pad2(month)}-${pad2(clamped)}`,
        residual: residual.replace(fullDateMatch[0], " "),
      };
    }
  }

  // 8. "tanggal <D>" / "tgl <D>" (day in current month)
  const dayOnlyMatch = residual.match(/\b(?:tanggal|tgl\.?)\s+(\d{1,2})\b/i);
  if (dayOnlyMatch) {
    const day = Number(dayOnlyMatch[1]);
    if (day >= 1 && day <= 31) {
      const clamped = Math.min(day, daysInMonthUTC(baseY, baseM));
      return {
        date: `${baseY}-${pad2(baseM)}-${pad2(clamped)}`,
        residual: residual.replace(dayOnlyMatch[0], " "),
      };
    }
  }

  return { date: undefined, residual };
}

// ============================================================================
// Indonesian Spoken & Numeric Amount Parser
// ============================================================================

const UNIT_WORDS: Record<string, number> = {
  nol: 0,
  kosong: 0,
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
  sebelas: 11,
};

const SLANG_AMOUNTS: Record<string, number> = {
  seceng: 1_000,
  noceng: 2_000,
  goceng: 5_000,
  ceban: 10_000,
  noban: 20_000,
  jigo: 25_000,
  goban: 50_000,
  gopek: 500,
  gope: 500,
};

const NUMBER_TOKEN_SET = new Set([
  ...Object.keys(UNIT_WORDS),
  ...Object.keys(SLANG_AMOUNTS),
  "belas",
  "puluh",
  "ratus",
  "seratus",
  "ribu",
  "rb",
  "seribu",
  "juta",
  "jt",
  "sejuta",
  "miliar",
  "milyar",
  "semiliar",
  "setengah",
  "koma",
  "rupiah",
  "rp",
]);

function parseDecimalStr(raw: string): number {
  const cleaned = raw.trim();
  // Indonesian thousands format: "45.000", "1.250.000", "45,000"
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, "").replace(",", "."));
  }
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(cleaned)) {
    return Number(cleaned.replace(/,/g, ""));
  }
  // Decimal with comma or dot: "1,5" or "1.5"
  return Number(cleaned.replace(",", "."));
}

function parseSpokenTokens(tokens: string[]): { value: number; hasScaleOrCurrency: boolean } | null {
  let total = 0;
  let groupTotal = 0;
  let unit = 0;
  let lastScale = 0;
  let hasScaleOrCurrency = false;
  let consumedAny = false;

  const flushGroup = (): number => {
    const val = groupTotal + unit;
    groupTotal = 0;
    unit = 0;
    return val;
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === "rp" || t === "rupiah") {
      hasScaleOrCurrency = true;
      continue;
    }

    // Slang words like "ceban", "goceng", "dua ceban"
    if (t in SLANG_AMOUNTS) {
      const pending = flushGroup();
      const mult = pending > 0 ? pending : 1;
      total += mult * SLANG_AMOUNTS[t];
      lastScale = SLANG_AMOUNTS[t];
      hasScaleOrCurrency = true;
      consumedAny = true;
      continue;
    }

    // Numeric token inside a mixed phrase (e.g., "2 juta 500 ribu", "1,5 juta", "45rb", "1.250.000")
    const numSuffix = t.match(/^(\d+(?:[.,]\d+)*)(rb|ribu|k|jt|juta|m|miliar|milyar)?$/i);
    if (numSuffix) {
      const base = parseDecimalStr(numSuffix[1]);
      const suf = numSuffix[2]?.toLowerCase();
      if (!Number.isFinite(base)) continue;
      consumedAny = true;
      if (suf === "rb" || suf === "ribu" || suf === "k") {
        total += (flushGroup() + base) * 1_000;
        lastScale = 1_000;
        hasScaleOrCurrency = true;
      } else if (suf === "jt" || suf === "juta") {
        total += (flushGroup() + base) * 1_000_000;
        lastScale = 1_000_000;
        hasScaleOrCurrency = true;
      } else if (suf === "m" || suf === "miliar" || suf === "milyar") {
        total += (flushGroup() + base) * 1_000_000_000;
        lastScale = 1_000_000_000;
        hasScaleOrCurrency = true;
      } else {
        groupTotal += unit;
        unit = base;
      }
      continue;
    }

    if (t in UNIT_WORDS) {
      const val = UNIT_WORDS[t];
      if (val >= 10) {
        groupTotal += unit + val;
        unit = 0;
      } else {
        if (unit > 0) {
          groupTotal += unit;
        }
        unit = val;
      }
      consumedAny = true;
      continue;
    }

    if (t === "belas") {
      groupTotal += (unit === 0 ? 1 : unit) + 10;
      unit = 0;
      consumedAny = true;
      continue;
    }

    if (t === "puluh") {
      groupTotal += (unit === 0 ? 1 : unit) * 10;
      unit = 0;
      consumedAny = true;
      continue;
    }

    if (t === "seratus") {
      groupTotal += unit + 100;
      unit = 0;
      consumedAny = true;
      continue;
    }

    if (t === "ratus") {
      groupTotal += (unit === 0 ? 1 : unit) * 100;
      unit = 0;
      consumedAny = true;
      continue;
    }

    if (t === "setengah") {
      consumedAny = true;
      const next = tokens[i + 1];
      // Case 1: "dua setengah juta" / "setengah juta" (before a scale word)
      if (next && ["ribu", "rb", "juta", "jt", "miliar", "milyar"].includes(next)) {
        unit += 0.5;
      } else if (lastScale >= 1_000) {
        // Case 2: "sejuta setengah" / "dua juta setengah" / "seribu setengah"
        total += lastScale * 0.5;
        lastScale = 0;
      } else {
        unit += 0.5;
      }
      continue;
    }

    if (t === "koma") {
      const next = tokens[i + 1];
      if (next && (next in UNIT_WORDS || /^\d+$/.test(next))) {
        const fracVal = next in UNIT_WORDS ? UNIT_WORDS[next] : Number(next);
        const div = Math.pow(10, String(fracVal).length);
        unit += fracVal / div;
        i++;
        consumedAny = true;
      }
      continue;
    }

    if (t === "seribu") {
      total += flushGroup() + 1_000;
      lastScale = 1_000;
      hasScaleOrCurrency = true;
      consumedAny = true;
      continue;
    }

    if (t === "ribu" || t === "rb") {
      const pending = flushGroup();
      const mult = pending > 0 ? pending : 1;
      total += mult * 1_000;
      lastScale = 1_000;
      hasScaleOrCurrency = true;
      consumedAny = true;
      continue;
    }

    if (t === "sejuta") {
      total += flushGroup() + 1_000_000;
      lastScale = 1_000_000;
      hasScaleOrCurrency = true;
      consumedAny = true;
      continue;
    }

    if (t === "juta" || t === "jt") {
      const pending = flushGroup();
      const mult = pending > 0 ? pending : 1;
      total += mult * 1_000_000;
      lastScale = 1_000_000;
      hasScaleOrCurrency = true;
      consumedAny = true;
      continue;
    }

    if (t === "semiliar") {
      total += flushGroup() + 1_000_000_000;
      lastScale = 1_000_000_000;
      hasScaleOrCurrency = true;
      consumedAny = true;
      continue;
    }

    if (t === "miliar" || t === "milyar") {
      const pending = flushGroup();
      const mult = pending > 0 ? pending : 1;
      total += mult * 1_000_000_000;
      lastScale = 1_000_000_000;
      hasScaleOrCurrency = true;
      consumedAny = true;
      continue;
    }
  }

  if (!consumedAny) return null;
  const finalValue = Math.round(total + flushGroup());
  if (!Number.isFinite(finalValue) || finalValue <= 0) return null;
  return { value: finalValue, hasScaleOrCurrency };
}

function isAmountToken(raw: string): boolean {
  const t = raw.toLowerCase().replace(/^rp\.?/, "");
  if (raw.toLowerCase() === "rp" || raw.toLowerCase() === "rp.") return true;
  if (NUMBER_TOKEN_SET.has(t)) return true;
  if (/^\d+(?:[.,]\d+)*(?:rb|ribu|k|jt|juta|m|miliar|milyar)?$/i.test(t)) return true;
  return false;
}

function extractAmount(text: string): { amount?: number; residual: string } {
  // Normalize "Rp45.000" -> "rp 45.000", "45.000," -> "45.000"
  const prepared = text
    .replace(/\brp\.?\s*(\d)/gi, "rp $1")
    .replace(/\b(idr)\s*(\d)/gi, "rp $2");

  // Tokenize with start/end spans so we can cleanly remove the winning amount phrase
  const tokenMatches: { raw: string; norm: string; start: number; end: number }[] = [];
  const tokenRe = /[^\s]+/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(prepared)) !== null) {
    const clean = m[0].replace(/^[,;:!?()]+|[,;:!?()]+$/g, "");
    if (!clean) continue;
    tokenMatches.push({
      raw: m[0],
      norm: clean.toLowerCase().replace(/^rp\.$/, "rp"),
      start: m.index,
      end: m.index + m[0].length,
    });
  }

  interface Candidate {
    value: number;
    score: number;
    start: number;
    end: number;
  }

  const candidates: Candidate[] = [];
  let idx = 0;

  while (idx < tokenMatches.length) {
    if (!isAmountToken(tokenMatches[idx].norm)) {
      idx++;
      continue;
    }

    const runStart = idx;
    while (idx < tokenMatches.length && isAmountToken(tokenMatches[idx].norm)) {
      idx++;
    }
    const run = tokenMatches.slice(runStart, idx);
    const norms = run.map((r) => r.norm);

    // Skip lone "rp" or "koma" or "setengah" without numeric value
    const parsed = parseSpokenTokens(norms);
    if (!parsed) continue;

    const hasExplicitRp = norms.includes("rp") || norms.includes("rupiah");
    const hasThousandFormatted = run.some((r) => /^\d{1,3}(?:\.\d{3})+$/.test(r.norm));

    // Reject tiny bare quantities like "2" in "kopi 2 gelas" unless explicit Rp or scale word
    if (!parsed.hasScaleOrCurrency && !hasExplicitRp && !hasThousandFormatted && parsed.value < 500) {
      continue;
    }

    let score = 1;
    if (parsed.hasScaleOrCurrency) score += 4;
    if (hasExplicitRp) score += 3;
    if (hasThousandFormatted) score += 3;
    if (parsed.value >= 1_000) score += 2;

    candidates.push({
      value: parsed.value,
      score,
      start: run[0].start,
      end: run[run.length - 1].end,
    });
  }

  if (candidates.length === 0) {
    return { amount: undefined, residual: text };
  }

  // Pick highest score; tie-break by largest amount
  candidates.sort((a, b) => b.score - a.score || b.value - a.value);
  const best = candidates[0];
  const residual = `${prepared.slice(0, best.start)} ${prepared.slice(best.end)}`;
  return { amount: best.value, residual };
}

// ============================================================================
// Account Matching (including Transfer Source vs Destination)
// ============================================================================

const GENERIC_ACCOUNT_WORDS = new Set([
  "tabungan",
  "rekening",
  "akun",
  "bank",
  "e-wallet",
  "ewallet",
  "wallet",
  "kartu",
  "kredit",
  "investasi",
  "lama",
  "baru",
  "utama",
  "pribadi",
]);

function buildAccountAliases(account: VoiceAccountOption): string[] {
  const aliases = new Set<string>();
  const lower = account.name.toLowerCase().trim();
  if (lower) aliases.add(lower);

  const words = lower.split(/[\s\-_/]+/).filter((w) => w.length >= 2);
  for (const w of words) {
    if (w.length >= 3 && !GENERIC_ACCOUNT_WORDS.has(w)) {
      aliases.add(w);
    }
  }

  // Common Indonesian account type & brand aliases
  if (account.type === "cash" || /\b(tunai|cash)\b/.test(lower)) {
    aliases.add("tunai");
    aliases.add("cash");
    aliases.add("uang tunai");
    aliases.add("dompet tunai");
    aliases.add("dompet");
    aliases.add("kas");
  }
  if (lower.includes("gopay")) {
    aliases.add("gopay");
    aliases.add("go pay");
    aliases.add("go-pay");
  }
  if (lower.includes("shopeepay")) {
    aliases.add("shopeepay");
    aliases.add("spay");
    aliases.add("shopee pay");
  }
  if (lower.includes("ovo")) aliases.add("ovo");
  if (lower.includes("dana")) aliases.add("dana");
  if (lower.includes("bca")) aliases.add("bca");
  if (lower.includes("mandiri")) aliases.add("mandiri");
  if (lower.includes("bri")) aliases.add("bri");
  if (lower.includes("bni")) aliases.add("bni");
  if (lower.includes("bsi")) aliases.add("bsi");
  if (lower.includes("jago")) aliases.add("jago");
  if (lower.includes("jenius")) aliases.add("jenius");
  if (lower.includes("seabank")) {
    aliases.add("seabank");
    aliases.add("sea bank");
  }
  if (lower.includes("bibit")) aliases.add("bibit");

  return Array.from(aliases).sort((a, b) => b.length - a.length);
}

interface AccountMatch {
  accountId: string;
  alias: string;
  index: number;
  end: number;
  precedingPrep: string | null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findAccountMatches(text: string, accounts: VoiceAccountOption[]): AccountMatch[] {
  const lower = text.toLowerCase();
  const matches: AccountMatch[] = [];

  for (const acc of accounts) {
    const aliases = buildAccountAliases(acc);
    for (const alias of aliases) {
      const re = new RegExp(`\\b${escapeRegExp(alias)}\\b`, "gi");
      let m: RegExpExecArray | null;
      while ((m = re.exec(lower)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        // Skip overlaps with already-matched longer spans
        if (matches.some((ex) => start < ex.end && end > ex.index)) {
          continue;
        }
        const before = lower.slice(Math.max(0, start - 22), start).trim();
        const prepMatch = before.match(
          /\b(dari|ke|menuju|pakai|pake|via|lewat|masuk(?:\s+ke)?|top\s*up|isi\s+saldo|dengan|menggunakan)$/i
        );
        matches.push({
          accountId: acc.id,
          alias: m[0],
          index: start,
          end,
          precedingPrep: prepMatch ? prepMatch[1].toLowerCase() : null,
        });
      }
    }
  }

  return matches.sort((a, b) => a.index - b.index);
}

// ============================================================================
// Type Detection
// ============================================================================

const TRANSFER_STRONG_RE =
  /\b(transfer|tf|trf|pindah\s*saldo|pindahkan\s*saldo|pindahin|mindahin|kirim\s*saldo|tarik\s*tunai|setor\s*tunai)\b/i;

const TOPUP_RE = /\b(top\s*up|topup|isi\s+saldo)\b/i;

const NON_ACCOUNT_TOPUP_RE = /\b(pulsa|token|listrik|paket\s+data|kuota|game|diamond|voucher|etoll|e-toll|flazz)\b/i;

const INCOME_STRONG_RE =
  /\b(gaji|gajian|salary|pemasukan|pendapatan|income|bonus|thr|freelance|honor|dividen|kupon|cashback|refund|reimburse|hasil\s+investasi|terima\s+(?:transfer|uang|gaji|bonus|bayaran|dana|freelance)|uang\s+masuk|dana\s+masuk|transfer\s+masuk|masuk\s+(?:rekening|saldo|gaji|bonus|bca|mandiri|bri|bni|gopay|dana|ovo|bibit)|dapat\s+(?:uang|gaji|bonus|thr|hadiah|freelance|proyek|bayaran)|dibayar|bayaran\s+klien)\b/i;

const INCOME_SOFT_RE = /\b(terima|dapat|dapet|pemasukan|masuk)\b/i;

function detectTransactionType(
  lower: string,
  accountMatches: AccountMatch[]
): "expense" | "income" | "transfer" {
  // Income phrases like "terima transfer gaji" take precedence over generic "transfer"
  if (
    /\b(terima\s+transfer|transfer\s+masuk|transfer\s+gaji|dapat\s+transfer)\b/i.test(lower)
  ) {
    return "income";
  }

  // Strong transfer verbs
  if (TRANSFER_STRONG_RE.test(lower)) {
    return "transfer";
  }

  // "top up gopay dari bca" / "isi saldo gopay" -> transfer (unless pulsa/token/game)
  if (TOPUP_RE.test(lower) && !NON_ACCOUNT_TOPUP_RE.test(lower)) {
    const distinctAccounts = new Set(accountMatches.map((m) => m.accountId));
    if (distinctAccounts.size >= 1 || /\bsaldo\b/i.test(lower)) {
      return "transfer";
    }
  }

  // Explicit "dari <accA> ke <accB>" with 2 distinct accounts
  const hasFrom = accountMatches.some((m) => m.precedingPrep === "dari");
  const hasTo = accountMatches.some(
    (m) => m.precedingPrep === "ke" || m.precedingPrep === "menuju"
  );
  if (hasFrom && hasTo) {
    const distinct = new Set(accountMatches.map((m) => m.accountId));
    if (distinct.size >= 2) return "transfer";
  }

  // Strong income keywords
  if (INCOME_STRONG_RE.test(lower)) {
    return "income";
  }

  // Soft income verbs without explicit purchase verb
  if (INCOME_SOFT_RE.test(lower) && !/\b(beli|bayar|makan|minum|jajan|belanja|pesan)\b/i.test(lower)) {
    return "income";
  }

  return "expense";
}

function resolveAccounts(
  type: "expense" | "income" | "transfer",
  lower: string,
  accountMatches: AccountMatch[],
  accounts: VoiceAccountOption[]
): { accountId?: string; destinationAccountId?: string; matchedSpans: AccountMatch[] } {
  if (accountMatches.length === 0) {
    return { matchedSpans: [] };
  }

  if (type === "transfer") {
    let src: AccountMatch | undefined;
    let dst: AccountMatch | undefined;

    for (const m of accountMatches) {
      if (m.precedingPrep === "dari" && !src) {
        src = m;
      } else if (
        (m.precedingPrep === "ke" ||
          m.precedingPrep === "menuju" ||
          m.precedingPrep === "top up" ||
          m.precedingPrep === "topup" ||
          m.precedingPrep === "isi saldo") &&
        !dst
      ) {
        dst = m;
      }
    }

    // Handle "tarik tunai dari BCA" -> destination = cash account
    if (/\btarik\s+tunai\b/i.test(lower) && src && !dst) {
      const cashAcc = accounts.find(
        (a) => a.id !== src!.accountId && (a.type === "cash" || /tunai|cash/i.test(a.name))
      );
      if (cashAcc) {
        return {
          accountId: src.accountId,
          destinationAccountId: cashAcc.id,
          matchedSpans: [src],
        };
      }
    }

    // Handle "setor tunai ke BCA" -> source = cash account
    if (/\bsetor\s+tunai\b/i.test(lower) && dst && !src) {
      const cashAcc = accounts.find(
        (a) => a.id !== dst!.accountId && (a.type === "cash" || /tunai|cash/i.test(a.name))
      );
      if (cashAcc) {
        return {
          accountId: cashAcc.id,
          destinationAccountId: dst.accountId,
          matchedSpans: [dst],
        };
      }
    }

    // Fill missing source/destination from remaining distinct matches
    for (const m of accountMatches) {
      if (!src && m.accountId !== dst?.accountId) {
        src = m;
      } else if (!dst && m.accountId !== src?.accountId) {
        dst = m;
      }
    }

    const spans = [src, dst].filter((x): x is AccountMatch => Boolean(x));
    return {
      accountId: src?.accountId,
      destinationAccountId: dst && dst.accountId !== src?.accountId ? dst.accountId : undefined,
      matchedSpans: spans,
    };
  }

  // Expense / Income: prefer matches preceded by a payment/destination preposition
  const preferred = accountMatches.find((m) => Boolean(m.precedingPrep)) ?? accountMatches[0];
  return {
    accountId: preferred.accountId,
    matchedSpans: [preferred],
  };
}

// ============================================================================
// Category Matching (All 17 Bahasa Indonesia Categories + Custom Names)
// ============================================================================

const CATEGORY_KEYWORDS: { canonical: string; flowType: "expense" | "income"; keywords: string[] }[] = [
  {
    canonical: "Makanan & Minuman",
    flowType: "expense",
    keywords: [
      "makanan", "minuman", "makan", "minum", "kopi", "ngopi", "coffee", "cafe", "kafe",
      "starbucks", "kopi kenangan", "kenangan", "janji jiwa", "tuku", "fore", "teh", "boba",
      "mixue", "warteg", "warung", "padang", "bakso", "mie", "soto", "nasi", "ayam", "sate",
      "sushi", "ramen", "burger", "pizza", "mcd", "kfc", "hokben", "gofood", "grabfood",
      "shopeefood", "sarapan", "lunch", "dinner", "jajan", "cemilan", "snack", "roti",
      "bakery", "superindo", "indomaret", "alfamart", "alfamidi", "groceries", "sayur",
      "buah", "pasar", "resto", "restoran", "kantin", "katering", "es krim", "gelato",
    ],
  },
  {
    canonical: "Transportasi",
    flowType: "expense",
    keywords: [
      "transportasi", "transport", "ojek", "ojol", "gojek", "goride", "gocar", "grab",
      "grabbike", "grabcar", "maxim", "indrive", "bluebird", "taksi", "taxi", "mrt", "lrt",
      "krl", "commuter", "transjakarta", "busway", "bus", "angkot", "bensin", "bbm",
      "pertamina", "pertamax", "pertalite", "shell", "parkir", "tol", "etoll", "e-toll",
      "flazz", "jaklingko", "servis motor", "servis mobil", "cuci motor", "cuci mobil",
      "bengkel", "oli", "ban", "tambal ban",
    ],
  },
  {
    canonical: "Belanja",
    flowType: "expense",
    keywords: [
      "belanja", "shopping", "baju", "kaos", "kaus", "kemeja", "celana", "sepatu", "sandal",
      "tas", "jaket", "uniqlo", "zara", "tokopedia", "tokped", "shopee", "blibli", "lazada",
      "zalora", "ikea", "ace hardware", "mr diy", "skincare", "kosmetik", "parfum", "sabun",
      "shampo", "elektronik", "gadget", "hp", "laptop", "aksesoris", "perabot", "perlengkapan",
    ],
  },
  {
    canonical: "Tagihan & Utilitas",
    flowType: "expense",
    keywords: [
      "tagihan", "utilitas", "listrik", "pln", "token", "pdam", "air", "internet", "wifi",
      "indihome", "biznet", "firstmedia", "myrepublic", "pulsa", "paket data", "kuota",
      "telkomsel", "indosat", "xl", "smartfren", "bpjs", "cicilan", "kos", "kost",
      "kontrakan", "sewa rumah", "ipl", "iuran", "pajak", "pbb", "stnk", "gas", "lpg",
      "asuransi",
    ],
  },
  {
    canonical: "Hiburan",
    flowType: "expense",
    keywords: [
      "hiburan", "nonton", "bioskop", "xxi", "cgv", "cinepolis", "film", "netflix",
      "spotify", "youtube", "disney", "vidio", "konser", "game", "steam", "playstation",
      "nintendo", "karaoke", "billiard", "bowling", "rekreasi", "wisata", "hobi", "komik",
    ],
  },
  {
    canonical: "Kesehatan & Olahraga",
    flowType: "expense",
    keywords: [
      "kesehatan", "olahraga", "dokter", "rumah sakit", "klinik", "puskesmas", "apotek",
      "obat", "vitamin", "suplemen", "cek lab", "gigi", "dentist", "kacamata", "optik",
      "gym", "fitness", "fithub", "pilates", "yoga", "renang", "futsal", "badminton",
      "bulutangkis", "padel", "tenis", "lari", "pijat", "terapi",
    ],
  },
  {
    canonical: "Pendidikan",
    flowType: "expense",
    keywords: [
      "pendidikan", "sekolah", "kuliah", "ukt", "spp", "kursus", "les", "bootcamp",
      "udemy", "coursera", "buku", "gramedia", "alat tulis", "atk", "fotokopi", "seminar",
      "workshop", "sertifikasi", "ujian",
    ],
  },
  {
    canonical: "Donasi & Hadiah",
    flowType: "expense",
    keywords: [
      "donasi", "sedekah", "infak", "infaq", "zakat", "amal", "sumbangan", "kitabisa",
      "baznas", "kado", "hadiah", "kondangan", "amplop", "traktir", "orang tua",
    ],
  },
  {
    canonical: "Perjalanan",
    flowType: "expense",
    keywords: [
      "perjalanan", "travel", "traveloka", "tiket pesawat", "pesawat", "garuda", "citilink",
      "lion air", "airasia", "batik air", "hotel", "penginapan", "airbnb", "villa",
      "resort", "liburan", "staycation", "kereta api", "kai", "whoosh", "bandara", "koper",
      "oleh-oleh",
    ],
  },
  {
    canonical: "Biaya Keuangan Lainnya",
    flowType: "expense",
    keywords: [
      "biaya admin", "admin bank", "biaya transfer", "materai", "denda", "bunga cicilan",
      "provisi", "annual fee",
    ],
  },
  {
    canonical: "Pengeluaran Lainnya",
    flowType: "expense",
    keywords: ["pengeluaran lain", "lain-lain", "lainnya"],
  },
  // Income categories
  {
    canonical: "Gaji",
    flowType: "income",
    keywords: ["gaji", "gajian", "salary", "upah", "thr"],
  },
  {
    canonical: "Freelance",
    flowType: "income",
    keywords: ["freelance", "proyek", "project", "klien", "client", "konsultasi", "jasa", "honor", "sampingan"],
  },
  {
    canonical: "Bonus",
    flowType: "income",
    keywords: ["bonus", "insentif", "komisi", "reward", "tunjangan"],
  },
  {
    canonical: "Hasil Investasi",
    flowType: "income",
    keywords: ["investasi", "dividen", "kupon", "obligasi", "reksa dana", "reksadana", "saham", "deposito", "bunga", "profit", "cuan"],
  },
  {
    canonical: "Hadiah Diterima",
    flowType: "income",
    keywords: ["hadiah", "angpao", "giveaway", "doorprize", "menang", "dikasih", "kiriman"],
  },
  {
    canonical: "Pemasukan Lainnya",
    flowType: "income",
    keywords: ["refund", "reimburse", "cashback", "jual", "penjualan", "pemasukan lain"],
  },
];

function matchCategory(
  lower: string,
  type: "expense" | "income" | "transfer",
  categories: VoiceCategoryOption[]
): string | undefined {
  if (type === "transfer") return undefined;

  const flowCats = categories.filter((c) => c.flow_type === type);
  if (flowCats.length === 0) return undefined;

  let bestId: string | undefined;
  let bestScore = 0;

  const defaultCanonicalNames = new Set(
    CATEGORY_KEYWORDS.map((k) => k.canonical.toLowerCase())
  );

  // 1. Direct match against user's own category names (supports custom categories!)
  for (const cat of flowCats) {
    const catLower = cat.name.toLowerCase();
    const isCustomCategory = !defaultCanonicalNames.has(catLower);
    const customBonus = isCustomCategory ? 12 : 0;

    const fullRe = new RegExp(`\\b${escapeRegExp(catLower)}\\b`, "i");
    if (fullRe.test(lower)) {
      const score = catLower.length + 20 + customBonus;
      if (score > bestScore) {
        bestScore = score;
        bestId = cat.id;
      }
      continue;
    }

    const parts = catLower
      .split(/[\s&/,-]+/)
      .filter((w) => w.length >= 4 && !["lainnya", "biaya", "hasil", "diterima", "keuangan"].includes(w));
    for (const part of parts) {
      const partRe = new RegExp(`\\b${escapeRegExp(part)}\\b`, "i");
      if (partRe.test(lower)) {
        const score = part.length + 10 + customBonus;
        if (score > bestScore) {
          bestScore = score;
          bestId = cat.id;
        }
      }
    }
  }

  // 2. Keyword dictionary matched against user's categories
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.flowType !== type) continue;
    const targetCat = flowCats.find(
      (c) => c.name.toLowerCase() === entry.canonical.toLowerCase()
    );
    if (!targetCat) continue;

    for (const kw of entry.keywords) {
      const kwRe = new RegExp(`\\b${escapeRegExp(kw)}\\b`, "i");
      if (kwRe.test(lower)) {
        const score = kw.length + 8;
        if (score > bestScore) {
          bestScore = score;
          bestId = targetCat.id;
        }
      }
    }
  }

  return bestId;
}

// ============================================================================
// Merchant & Notes Extraction
// ============================================================================

function toTitleCase(str: string): string {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word.length <= 3 && /^(bca|bri|bni|bsi|pln|mrt|lrt|krl|xxi|cgv|kfc|mcd|pt|cv|bpjs|pdam|wifi|bbm|thr|atk|ukt|spp|ovo)$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function extractMerchant(
  residualAfterDateAndAmount: string,
  accountMatches: AccountMatch[],
  type: "expense" | "income" | "transfer"
): string | undefined {
  let cleaned = residualAfterDateAndAmount;

  // Strip matched account phrases along with their payment/transfer prepositions
  for (const m of accountMatches) {
    const pattern = new RegExp(
      `\\b(?:(?:pakai|pake|via|lewat|dari|ke|menuju|masuk(?:\\s+ke)?|dengan|menggunakan|di)\\s+)?${escapeRegExp(m.alias)}\\b`,
      "gi"
    );
    cleaned = cleaned.replace(pattern, " ");
  }

  // If explicit "di <place>" remains for expense, prefer that merchant cleanly
  const atPlaceMatch = cleaned.match(/\bdi\s+([a-z0-9&'.-]+(?:\s+[a-z0-9&'.-]+){0,3})/i);
  if (atPlaceMatch && type === "expense") {
    const place = atPlaceMatch[1]
      .replace(/\b(pakai|pake|via|lewat|untuk|buat|seharga|sebesar|nominal)\b.*$/i, "")
      .trim();
    if (place.length >= 2) {
      return toTitleCase(place);
    }
  }

  // Remove common Indonesian leading/filler transaction words
  cleaned = cleaned
    .replace(
      /\b(beli|bayar|belanja|buat|untuk|seharga|sebesar|nominal|total|uang|dana|saldo|transaksi|catat|pengeluaran|pemasukan|transfer|tf|trf|pindah|pindahkan|pindahin|mindahin|top\s*up|topup|isi|terima|dapat|dapet|masuk|pakai|pake|via|lewat|dengan|menggunakan|dari|ke|menuju|yang|di)\b/gi,
      " "
    )
    .replace(/[.,;:!?()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || cleaned.length < 2) {
    return undefined;
  }

  // Keep concise merchant phrase (up to 4 words)
  const words = cleaned.split(" ").slice(0, 4);
  return toTitleCase(words.join(" "));
}

// ============================================================================
// Main Public Parser
// ============================================================================

export function parseIndonesianVoiceTransaction(
  transcript: string,
  context: VoiceParseContext
): ParsedVoiceTransaction {
  const raw = transcript.trim().replace(/\s+/g, " ");
  if (!raw) {
    return { matchedFields: [] };
  }

  const todayYMD = context.todayYMD || getLocalTodayYMD();
  const accounts = context.accounts ?? [];
  const categories = context.categories ?? [];

  // 1. Extract date first so numbers inside dates ("tanggal 12", "2 hari lalu") don't collide with amount
  const { date, residual: afterDate } = extractDate(raw, todayYMD);

  // 2. Extract amount (spoken Indonesian words, slang, and formatted numbers)
  const { amount, residual: afterAmount } = extractAmount(afterDate);

  // 3. Find account mentions on the date-stripped text (preserves "dari X ke Y" context)
  const lower = afterDate.toLowerCase();
  const accountMatches = findAccountMatches(afterDate, accounts);

  // 4. Detect transaction type
  const type = detectTransactionType(lower, accountMatches);

  // 5. Resolve primary & destination accounts
  const { accountId, destinationAccountId, matchedSpans } = resolveAccounts(
    type,
    lower,
    accountMatches,
    accounts
  );

  // 6. Match category (skipped for transfer)
  const categoryId = matchCategory(lower, type, categories);

  // 7. Extract concise merchant & keep clean capitalized notes
  const merchant = extractMerchant(afterAmount, matchedSpans, type);
  const notes = raw.charAt(0).toUpperCase() + raw.slice(1);

  const matchedFields: string[] = [];
  if (type) matchedFields.push("type");
  if (amount !== undefined) matchedFields.push("amount");
  if (date) matchedFields.push("date");
  if (accountId) matchedFields.push("accountId");
  if (destinationAccountId) matchedFields.push("destinationAccountId");
  if (categoryId) matchedFields.push("categoryId");
  if (merchant) matchedFields.push("merchant");
  if (notes) matchedFields.push("notes");

  return {
    type,
    amount,
    date,
    accountId,
    destinationAccountId,
    categoryId,
    merchant,
    notes,
    matchedFields,
  };
}
