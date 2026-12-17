import { describe, expect, it } from "vitest";
import {
  parseIndonesianVoiceTransaction,
  type VoiceAccountOption,
  type VoiceCategoryOption,
} from "../parser";
import { POST as voiceParsePost } from "@/app/api/voice/parse/route";

const ACCOUNTS: VoiceAccountOption[] = [
  { id: "acc-bca", name: "BCA Tabungan", type: "bank" },
  { id: "acc-gopay", name: "GoPay E-wallet", type: "ewallet" },
  { id: "acc-cash", name: "Dompet Tunai", type: "cash" },
  { id: "acc-bibit", name: "Bibit Investasi", type: "investment" },
];

const CATEGORIES: VoiceCategoryOption[] = [
  { id: "cat-food", name: "Makanan & Minuman", flow_type: "expense" },
  { id: "cat-transport", name: "Transportasi", flow_type: "expense" },
  { id: "cat-shopping", name: "Belanja", flow_type: "expense" },
  { id: "cat-bills", name: "Tagihan & Utilitas", flow_type: "expense" },
  { id: "cat-entertainment", name: "Hiburan", flow_type: "expense" },
  { id: "cat-health", name: "Kesehatan & Olahraga", flow_type: "expense" },
  { id: "cat-education", name: "Pendidikan", flow_type: "expense" },
  { id: "cat-donation", name: "Donasi & Hadiah", flow_type: "expense" },
  { id: "cat-travel", name: "Perjalanan", flow_type: "expense" },
  { id: "cat-finance", name: "Biaya Keuangan Lainnya", flow_type: "expense" },
  { id: "cat-other-exp", name: "Pengeluaran Lainnya", flow_type: "expense" },
  { id: "cat-salary", name: "Gaji", flow_type: "income" },
  { id: "cat-freelance", name: "Freelance", flow_type: "income" },
  { id: "cat-bonus", name: "Bonus", flow_type: "income" },
  { id: "cat-invest", name: "Hasil Investasi", flow_type: "income" },
  { id: "cat-gift-in", name: "Hadiah Diterima", flow_type: "income" },
  { id: "cat-other-inc", name: "Pemasukan Lainnya", flow_type: "income" },
  { id: "cat-custom-pet", name: "Kucing Peliharaan", flow_type: "expense" },
];

const CTX = {
  accounts: ACCOUNTS,
  categories: CATEGORIES,
  todayYMD: "2026-12-17",
};

describe("Indonesian spoken & numeric amount parsing", () => {
  it("parses compact & formatted IDR amounts", () => {
    expect(parseIndonesianVoiceTransaction("beli kopi 45rb pakai gopay", CTX).amount).toBe(45_000);
    expect(parseIndonesianVoiceTransaction("makan siang 45.000", CTX).amount).toBe(45_000);
    expect(parseIndonesianVoiceTransaction("belanja uniqlo 1.250.000", CTX).amount).toBe(1_250_000);
    expect(parseIndonesianVoiceTransaction("transfer 1,5jt dari bca ke bibit", CTX).amount).toBe(1_500_000);
    expect(parseIndonesianVoiceTransaction("bonus 1.5 juta masuk bca", CTX).amount).toBe(1_500_000);
    expect(parseIndonesianVoiceTransaction("ojek online 35k pakai gopay", CTX).amount).toBe(35_000);
  });

  it("parses full Indonesian spoken number words & slang", () => {
    expect(parseIndonesianVoiceTransaction("beli makan lima puluh ribu", CTX).amount).toBe(50_000);
    expect(
      parseIndonesianVoiceTransaction("beli sepatu dua ratus lima puluh ribu pakai bca", CTX).amount
    ).toBe(250_000);
    expect(
      parseIndonesianVoiceTransaction("transfer dua setengah juta dari bca ke bibit", CTX).amount
    ).toBe(2_500_000);
    expect(parseIndonesianVoiceTransaction("bayar internet seratus ribu", CTX).amount).toBe(100_000);
    expect(parseIndonesianVoiceTransaction("parkir ceban tunai", CTX).amount).toBe(10_000);
    expect(parseIndonesianVoiceTransaction("beli es teh goceng tunai", CTX).amount).toBe(5_000);
    expect(
      parseIndonesianVoiceTransaction("terima freelance sejuta setengah masuk bca", CTX).amount
    ).toBe(1_500_000);
  });
});

describe("Relative & explicit Indonesian date parsing", () => {
  it("resolves hari ini, kemarin, lusa lalu, N hari lalu, and tanggal D", () => {
    expect(parseIndonesianVoiceTransaction("beli kopi 30rb hari ini", CTX).date).toBe("2026-12-17");
    expect(parseIndonesianVoiceTransaction("makan warteg 25rb kemarin", CTX).date).toBe("2026-12-16");
    expect(parseIndonesianVoiceTransaction("beli bensin 100rb lusa lalu", CTX).date).toBe("2026-12-15");
    expect(parseIndonesianVoiceTransaction("nonton bioskop 75rb 2 hari lalu", CTX).date).toBe("2026-12-15");
    expect(parseIndonesianVoiceTransaction("bayar pln 450rb tanggal 12", CTX).date).toBe("2026-12-12");

    // Ensure "tanggal 12" is stripped so amount is 450_000 and NOT 12
    const res = parseIndonesianVoiceTransaction("bayar pln 450rb tanggal 12 pakai bca", CTX);
    expect(res.amount).toBe(450_000);
    expect(res.date).toBe("2026-12-12");
  });
});

describe("Transaction types, accounts, categories, and merchant extraction", () => {
  it("parses a typical expense sentence completely", () => {
    const res = parseIndonesianVoiceTransaction(
      "beli kopi kenangan 45rb pakai gopay kemarin",
      CTX
    );
    expect(res.type).toBe("expense");
    expect(res.amount).toBe(45_000);
    expect(res.date).toBe("2026-12-16");
    expect(res.accountId).toBe("acc-gopay");
    expect(res.categoryId).toBe("cat-food");
    expect(res.merchant).toBe("Kopi Kenangan");
    expect(res.matchedFields).toEqual(
      expect.arrayContaining(["type", "amount", "date", "accountId", "categoryId", "merchant"])
    );
  });

  it("parses transfers with source and destination accounts (dari X ke Y & top up)", () => {
    const tf = parseIndonesianVoiceTransaction(
      "transfer dua setengah juta dari bca ke bibit",
      CTX
    );
    expect(tf.type).toBe("transfer");
    expect(tf.amount).toBe(2_500_000);
    expect(tf.accountId).toBe("acc-bca");
    expect(tf.destinationAccountId).toBe("acc-bibit");
    expect(tf.categoryId).toBeUndefined();

    const topup = parseIndonesianVoiceTransaction(
      "top up gopay 500rb dari bca",
      CTX
    );
    expect(topup.type).toBe("transfer");
    expect(topup.amount).toBe(500_000);
    expect(topup.accountId).toBe("acc-bca");
    expect(topup.destinationAccountId).toBe("acc-gopay");
  });

  it("parses income sentences accurately", () => {
    const salary = parseIndonesianVoiceTransaction(
      "terima gaji 12,5 juta masuk bca hari ini",
      CTX
    );
    expect(salary.type).toBe("income");
    expect(salary.amount).toBe(12_500_000);
    expect(salary.accountId).toBe("acc-bca");
    expect(salary.categoryId).toBe("cat-salary");
    expect(salary.date).toBe("2026-12-17");

    const freelance = parseIndonesianVoiceTransaction(
      "dapat bayaran freelance 2 juta ke bca",
      CTX
    );
    expect(freelance.type).toBe("income");
    expect(freelance.amount).toBe(2_000_000);
    expect(freelance.categoryId).toBe("cat-freelance");
    expect(freelance.accountId).toBe("acc-bca");
  });

  it("matches diverse Indonesian categories and custom user categories", () => {
    expect(
      parseIndonesianVoiceTransaction("isi bensin pertamax 150rb pakai cash", CTX)
    ).toMatchObject({
      type: "expense",
      amount: 150_000,
      accountId: "acc-cash",
      categoryId: "cat-transport",
    });

    expect(
      parseIndonesianVoiceTransaction("bayar listrik pln 480rb via bca", CTX)
    ).toMatchObject({
      type: "expense",
      amount: 480_000,
      accountId: "acc-bca",
      categoryId: "cat-bills",
    });

    expect(
      parseIndonesianVoiceTransaction("beli obat di apotek 85rb pakai tunai", CTX)
    ).toMatchObject({
      type: "expense",
      amount: 85_000,
      accountId: "acc-cash",
      categoryId: "cat-health",
      merchant: "Apotek",
    });

    expect(
      parseIndonesianVoiceTransaction("beli makanan kucing 120rb pakai gopay", CTX)
    ).toMatchObject({
      type: "expense",
      amount: 120_000,
      accountId: "acc-gopay",
      categoryId: "cat-custom-pet",
    });
  });
});

describe("POST /api/voice/parse hybrid endpoint", () => {
  it("falls back seamlessly to local engine when GEMINI_API_KEY is unset", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const req = new Request("http://localhost:3000/api/voice/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: "beli kopi kenangan 45rb pakai gopay kemarin",
          accounts: ACCOUNTS,
          categories: CATEGORIES,
          todayYMD: "2026-12-17",
        }),
      });
      const res = await voiceParsePost(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.engine).toBe("local");
      expect(json.parsed).toMatchObject({
        type: "expense",
        amount: 45_000,
        date: "2026-12-16",
        accountId: "acc-gopay",
        categoryId: "cat-food",
        merchant: "Kopi Kenangan",
      });
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it("returns 400 when transcript is empty", async () => {
    const req = new Request("http://localhost:3000/api/voice/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript: "   " }),
    });
    const res = await voiceParsePost(req);
    expect(res.status).toBe(400);
  });
});
