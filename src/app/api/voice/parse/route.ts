import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEMO_MODE_COOKIE, isLocalMode } from "@/lib/local/config";
import { createClient } from "@/lib/supabase/server";
import {
  parseIndonesianVoiceTransaction,
  type ParsedVoiceTransaction,
  type VoiceAccountOption,
  type VoiceCategoryOption,
} from "@/lib/voice/parser";

const MAX_TRANSCRIPT_LENGTH = 500;

interface VoiceParseRequestBody {
  transcript?: string;
  accounts?: VoiceAccountOption[];
  categories?: VoiceCategoryOption[];
  todayYMD?: string;
}

async function parseWithGemini(
  apiKey: string,
  transcript: string,
  accounts: VoiceAccountOption[],
  categories: VoiceCategoryOption[],
  todayYMD: string
): Promise<ParsedVoiceTransaction | null> {
  const prompt = [
    "Ekstrak transaksi keuangan pribadi dari kalimat Bahasa Indonesia berikut menjadi JSON valid.",
    `Tanggal hari ini (referensi untuk kemarin/hari ini/tanggal): ${todayYMD}`,
    `Daftar rekening pengguna: ${JSON.stringify(accounts.map((a) => ({ id: a.id, name: a.name, type: a.type })))}`,
    `Daftar kategori pengguna: ${JSON.stringify(categories.map((c) => ({ id: c.id, name: c.name, flow_type: c.flow_type })))}`,
    `Kalimat: "${transcript}"`,
    "Kembalikan HANYA objek JSON dengan kunci opsional:",
    '{"type":"expense"|"income"|"transfer","amount":number,"date":"YYYY-MM-DD","accountId":"id rekening","destinationAccountId":"id rekening tujuan (khusus transfer)","categoryId":"id kategori (null jika transfer)","merchant":"nama toko/merchant singkat","notes":"catatan ringkas"}',
    "Gunakan hanya id rekening dan id kategori yang ada di daftar. Kosongkan (null) field yang tidak disebutkan.",
  ].join("\n");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(6000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) return null;

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;

  const parsedJson = JSON.parse(rawText) as Record<string, unknown>;
  const accountIds = new Set(accounts.map((a) => a.id));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const type =
    parsedJson.type === "expense" || parsedJson.type === "income" || parsedJson.type === "transfer"
      ? parsedJson.type
      : "expense";

  const amount =
    typeof parsedJson.amount === "number" && Number.isFinite(parsedJson.amount) && parsedJson.amount > 0
      ? Math.round(parsedJson.amount)
      : undefined;

  const date =
    typeof parsedJson.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsedJson.date)
      ? parsedJson.date
      : undefined;

  const accountId =
    typeof parsedJson.accountId === "string" && accountIds.has(parsedJson.accountId)
      ? parsedJson.accountId
      : undefined;

  const destinationAccountId =
    type === "transfer" &&
    typeof parsedJson.destinationAccountId === "string" &&
    accountIds.has(parsedJson.destinationAccountId) &&
    parsedJson.destinationAccountId !== accountId
      ? parsedJson.destinationAccountId
      : undefined;

  let categoryId: string | undefined;
  if (type !== "transfer" && typeof parsedJson.categoryId === "string") {
    const cat = categoryMap.get(parsedJson.categoryId);
    if (cat && cat.flow_type === type) {
      categoryId = cat.id;
    }
  }

  const merchant =
    typeof parsedJson.merchant === "string" && parsedJson.merchant.trim()
      ? parsedJson.merchant.trim()
      : undefined;

  const notes =
    typeof parsedJson.notes === "string" && parsedJson.notes.trim()
      ? parsedJson.notes.trim()
      : transcript.trim();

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

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const localMode = isLocalMode();
    const isDemo = cookieStore.get(DEMO_MODE_COOKIE)?.value === "1";

    let allowGemini = true;

    if (!localMode) {
      if (isDemo) {
        // Never spend Gemini API quota in public Production Demo Mode
        allowGemini = false;
      } else {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("is_approved")
          .eq("id", user.id)
          .maybeSingle();

        if (!profile?.is_approved) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      }
    }

    const body = (await request.json()) as VoiceParseRequestBody;
    const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";

    if (!transcript) {
      return NextResponse.json(
        { error: "Transkrip suara tidak boleh kosong." },
        { status: 400 }
      );
    }

    if (transcript.length > MAX_TRANSCRIPT_LENGTH) {
      return NextResponse.json(
        { error: `Transkrip suara maksimal ${MAX_TRANSCRIPT_LENGTH} karakter.` },
        { status: 400 }
      );
    }

    const accounts = Array.isArray(body.accounts) ? body.accounts : [];
    const categories = Array.isArray(body.categories) ? body.categories : [];
    const todayYMD =
      typeof body.todayYMD === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.todayYMD)
        ? body.todayYMD
        : new Date().toISOString().slice(0, 10);

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (allowGemini && geminiKey) {
      try {
        const geminiResult = await parseWithGemini(
          geminiKey,
          transcript,
          accounts,
          categories,
          todayYMD
        );
        if (geminiResult) {
          return NextResponse.json({
            parsed: geminiResult,
            engine: "gemini" as const,
          });
        }
      } catch {
        // Fallback seamlessly to free local parser if Gemini fails or times out
      }
    }

    const parsed = parseIndonesianVoiceTransaction(transcript, {
      accounts,
      categories,
      todayYMD,
    });

    return NextResponse.json({
      parsed,
      engine: "local" as const,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses input suara." },
      { status: 500 }
    );
  }
}
