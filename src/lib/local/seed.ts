import { randomUUID } from "node:crypto";
import { DEMO_USER_EMAIL, DEMO_USER_ID, DEMO_USER_NAME } from "./config";
import type { LocalDatabaseSchema } from "./types";
import type {
  Account,
  BudgetCycle,
  BudgetItem,
  Category,
  GoalContribution,
  Profile,
  RecurringSchedule,
  SavingsGoal,
  Transaction,
} from "@/types/database";

export interface DefaultCategoryTemplate {
  key: string;
  name: string;
  flow_type: "expense" | "income";
  icon: string;
  color: string;
}

/**
 * Exact 17 Bahasa Indonesia default categories matching supabase/migrations/001_initial_schema.sql
 */
export const DEFAULT_INDONESIAN_CATEGORIES: DefaultCategoryTemplate[] = [
  // Expense (11)
  { key: "food", name: "Makanan & Minuman", flow_type: "expense", icon: "utensils", color: "#EA580C" },
  { key: "transport", name: "Transportasi", flow_type: "expense", icon: "car", color: "#2563EB" },
  { key: "shopping", name: "Belanja", flow_type: "expense", icon: "shopping-bag", color: "#DB2777" },
  { key: "bills", name: "Tagihan & Utilitas", flow_type: "expense", icon: "receipt", color: "#D97706" },
  { key: "entertainment", name: "Hiburan", flow_type: "expense", icon: "film", color: "#7C3AED" },
  { key: "health", name: "Kesehatan & Olahraga", flow_type: "expense", icon: "heart-pulse", color: "#DC2626" },
  { key: "education", name: "Pendidikan", flow_type: "expense", icon: "graduation-cap", color: "#0284C7" },
  { key: "donation", name: "Donasi & Hadiah", flow_type: "expense", icon: "gift", color: "#059669" },
  { key: "travel", name: "Perjalanan", flow_type: "expense", icon: "plane", color: "#0D9488" },
  { key: "finance", name: "Biaya Keuangan Lainnya", flow_type: "expense", icon: "landmark", color: "#475569" },
  { key: "other_exp", name: "Pengeluaran Lainnya", flow_type: "expense", icon: "ellipsis", color: "#64748B" },
  // Income (6)
  { key: "salary", name: "Gaji", flow_type: "income", icon: "briefcase", color: "#047857" },
  { key: "freelance", name: "Freelance", flow_type: "income", icon: "laptop", color: "#0D9488" },
  { key: "bonus", name: "Bonus", flow_type: "income", icon: "sparkles", color: "#16A34A" },
  { key: "investment", name: "Hasil Investasi", flow_type: "income", icon: "trending-up", color: "#0284C7" },
  { key: "gift_in", name: "Hadiah Diterima", flow_type: "income", icon: "gift", color: "#10B981" },
  { key: "other_inc", name: "Pemasukan Lainnya", flow_type: "income", icon: "plus-circle", color: "#64748B" },
];

export function createDefaultCategoriesForUser(userId: string, createdAt: string): Category[] {
  return DEFAULT_INDONESIAN_CATEGORIES.map((tpl) => ({
    id: randomUUID(),
    user_id: userId,
    name: tpl.name,
    flow_type: tpl.flow_type,
    icon: tpl.icon,
    color: tpl.color,
    is_default: true,
    created_at: createdAt,
  }));
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatYMD(y: number, m1: number, d: number): string {
  return `${y}-${pad2(m1)}-${pad2(d)}`;
}

function daysInMonthUTC(y: number, m1: number): number {
  return new Date(Date.UTC(y, m1, 0)).getUTCDate();
}

function addDaysYMD(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Generates a rich, consistent Indonesian personal finance seed database
 * anchored dynamically to the current date so Dashboard, Budget, Goals,
 * Recurring, and 4-month Reports work immediately out of the box.
 */
export function buildInitialSeedDatabase(
  hashPassword: (plain: string) => string,
  now: Date = new Date()
): LocalDatabaseSchema {
  const nowISO = now.toISOString();
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth() + 1; // 1..12
  const todayDay = now.getDate();
  const todayYMD = formatYMD(baseYear, baseMonth, todayDay);
  const currentCycleMonth = `${baseYear}-${pad2(baseMonth)}`;

  // Helper to compute a valid YYYY-MM-DD in month shifted by offset (0, -1, -2, -3, +N)
  const monthDate = (offsetMonths: number, preferredDay: number): string => {
    const dt = new Date(Date.UTC(baseYear, baseMonth - 1 + offsetMonths, 1));
    const y = dt.getUTCFullYear();
    const m1 = dt.getUTCMonth() + 1;
    const maxD = offsetMonths === 0 ? Math.max(1, todayDay) : daysInMonthUTC(y, m1);
    const clampedDay = Math.min(Math.max(1, preferredDay), maxD);
    return formatYMD(y, m1, clampedDay);
  };

  // Current month day spreader: distributes days cleanly within [1..todayDay]
  const curMonthDay = (fraction: number): string => {
    const d = Math.max(1, Math.min(todayDay, Math.round(1 + (todayDay - 1) * fraction)));
    return formatYMD(baseYear, baseMonth, d);
  };

  // 14-day cycle anchored inside current month around today
  const transportCycleStartDay = todayDay >= 7 ? todayDay - 6 : 1;
  const transportCycleStart = formatYMD(baseYear, baseMonth, transportCycleStartDay);
  const transportCycleEnd = addDaysYMD(transportCycleStart, 13);

  const profile: Profile = {
    id: DEMO_USER_ID,
    email: DEMO_USER_EMAIL,
    full_name: DEMO_USER_NAME,
    is_approved: true,
    theme: "system",
    budget_start_day: 1,
    hide_balance: false,
    created_at: nowISO,
    updated_at: nowISO,
  };

  // 5 Accounts (4 active + 1 archived excluded from net worth)
  const accBCAId = "10000000-0000-4000-8000-000000000001";
  const accGoPayId = "10000000-0000-4000-8000-000000000002";
  const accCashId = "10000000-0000-4000-8000-000000000003";
  const accBibitId = "10000000-0000-4000-8000-000000000004";
  const accOvoId = "10000000-0000-4000-8000-000000000005";

  const accounts: Account[] = [
    {
      id: accBCAId,
      user_id: DEMO_USER_ID,
      name: "BCA Tabungan",
      type: "bank",
      initial_balance: 12_000_000,
      current_balance: 18_450_000,
      is_archived: false,
      include_in_net_worth: true,
      created_at: "2026-01-01T08:00:00.000Z",
      updated_at: nowISO,
    },
    {
      id: accGoPayId,
      user_id: DEMO_USER_ID,
      name: "GoPay E-wallet",
      type: "ewallet",
      initial_balance: 1_200_000,
      current_balance: 1_850_000,
      is_archived: false,
      include_in_net_worth: true,
      created_at: "2026-01-01T08:01:00.000Z",
      updated_at: nowISO,
    },
    {
      id: accCashId,
      user_id: DEMO_USER_ID,
      name: "Dompet Tunai",
      type: "cash",
      initial_balance: 500_000,
      current_balance: 650_000,
      is_archived: false,
      include_in_net_worth: true,
      created_at: "2026-01-01T08:02:00.000Z",
      updated_at: nowISO,
    },
    {
      id: accBibitId,
      user_id: DEMO_USER_ID,
      name: "Bibit Investasi",
      type: "investment",
      initial_balance: 8_000_000,
      current_balance: 14_200_000,
      is_archived: false,
      include_in_net_worth: true,
      created_at: "2026-01-01T08:03:00.000Z",
      updated_at: nowISO,
    },
    {
      id: accOvoId,
      user_id: DEMO_USER_ID,
      name: "OVO Lama",
      type: "ewallet",
      initial_balance: 125_000,
      current_balance: 125_000,
      is_archived: true,
      include_in_net_worth: false,
      created_at: "2026-01-01T08:04:00.000Z",
      updated_at: nowISO,
    },
  ];

  // Deterministic IDs for all 17 categories
  const categories: Category[] = DEFAULT_INDONESIAN_CATEGORIES.map((tpl, idx) => ({
    id: `20000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
    user_id: DEMO_USER_ID,
    name: tpl.name,
    flow_type: tpl.flow_type,
    icon: tpl.icon,
    color: tpl.color,
    is_default: true,
    created_at: "2026-01-01T08:00:00.000Z",
  }));

  const catId = (key: string): string => {
    const idx = DEFAULT_INDONESIAN_CATEGORIES.findIndex((c) => c.key === key);
    return categories[idx].id;
  };

  // Recurring schedules (1 active, 1 paused; next_due_date in future so auto-engine doesn't mutate on boot)
  const recBiznetId = "30000000-0000-4000-8000-000000000001";
  const recGymId = "30000000-0000-4000-8000-000000000002";

  const recurring_schedules: RecurringSchedule[] = [
    {
      id: recBiznetId,
      user_id: DEMO_USER_ID,
      name: "Internet Biznet Home",
      transaction_type: "expense",
      amount: 445_000,
      account_id: accBCAId,
      destination_account_id: null,
      category_id: catId("bills"),
      frequency: "monthly",
      interval_count: 1,
      start_date: monthDate(-3, 5),
      end_date: null,
      next_due_date: addDaysYMD(todayYMD, 12),
      auto_create: true,
      is_active: true,
      merchant: "Biznet Home",
      notes: "Tagihan internet fiber bulanan",
      last_generated_at: `${curMonthDay(0.25)}T09:00:00.000Z`,
      created_at: "2026-01-05T09:00:00.000Z",
      updated_at: nowISO,
    },
    {
      id: recGymId,
      user_id: DEMO_USER_ID,
      name: "Keanggotaan Gym Bulanan",
      transaction_type: "expense",
      amount: 350_000,
      account_id: accGoPayId,
      destination_account_id: null,
      category_id: catId("health"),
      frequency: "monthly",
      interval_count: 1,
      start_date: monthDate(-3, 10),
      end_date: null,
      next_due_date: addDaysYMD(todayYMD, 18),
      auto_create: true,
      is_active: false,
      merchant: "FitHub Indonesia",
      notes: "Dijeda sementara bulan depan",
      last_generated_at: `${curMonthDay(0.45)}T09:00:00.000Z`,
      created_at: "2026-01-10T09:00:00.000Z",
      updated_at: nowISO,
    },
  ];

  // Transactions spanning last 4 months (30+ realistic Indonesian records)
  let txSeq = 1;
  const makeTx = (spec: {
    type: Transaction["type"];
    date: string;
    amount: number;
    account_id: string;
    destination_account_id?: string | null;
    category_id?: string | null;
    merchant?: string | null;
    notes?: string | null;
    source?: Transaction["source"];
    recurring_schedule_id?: string | null;
  }): Transaction => {
    const seq = txSeq++;
    const ts = `${spec.date}T${pad2(8 + (seq % 12))}:${pad2((seq * 7) % 60)}:00.000Z`;
    return {
      id: `40000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
      user_id: DEMO_USER_ID,
      type: spec.type,
      transaction_date: spec.date,
      amount: spec.amount,
      account_id: spec.account_id,
      destination_account_id: spec.destination_account_id ?? null,
      category_id: spec.category_id ?? null,
      merchant: spec.merchant ?? null,
      notes: spec.notes ?? null,
      receipt_path: null,
      source: spec.source ?? "manual",
      recurring_schedule_id: spec.recurring_schedule_id ?? null,
      deleted_at: null,
      created_at: ts,
      updated_at: ts,
    };
  };

  const transactions: Transaction[] = [
    // ================= CURRENT MONTH (m = 0) =================
    // Income: Rp 14.750.000
    makeTx({
      type: "income",
      date: curMonthDay(0.05),
      amount: 12_500_000,
      account_id: accBCAId,
      category_id: catId("salary"),
      merchant: "PT Nusantara Teknologi",
      notes: "Gaji bulanan",
    }),
    makeTx({
      type: "income",
      date: curMonthDay(0.55),
      amount: 2_250_000,
      account_id: accBCAId,
      category_id: catId("freelance"),
      merchant: "Klien Studio Digital",
      notes: "Proyek audit UI/UX aplikasi",
    }),

    // Makanan & Minuman: Total Rp 1.720.000 vs Monthly Budget Rp 2.000.000 -> 86% (Mendekati batas)
    makeTx({
      type: "expense",
      date: curMonthDay(0.15),
      amount: 420_000,
      account_id: accBCAId,
      category_id: catId("food"),
      merchant: "Superindo",
      notes: "Belanja bahan masak & buah mingguan",
    }),
    makeTx({
      type: "expense",
      date: curMonthDay(0.32),
      amount: 185_000,
      account_id: accGoPayId,
      category_id: catId("food"),
      merchant: "Kopi Kenangan",
      notes: "Kopi susu & roti sarapan kantor",
    }),
    makeTx({
      type: "expense",
      date: curMonthDay(0.52),
      amount: 360_000,
      account_id: accGoPayId,
      category_id: catId("food"),
      merchant: "HokBen & GoFood",
      notes: "Makan siang tim selama seminggu",
    }),
    makeTx({
      type: "expense",
      date: curMonthDay(0.75),
      amount: 485_000,
      account_id: accCashId,
      category_id: catId("food"),
      merchant: "Pasar Modern BSD",
      notes: "Belanja dapur, sayur, dan lauk",
    }),
    makeTx({
      type: "expense",
      date: curMonthDay(0.95),
      amount: 270_000,
      account_id: accGoPayId,
      category_id: catId("food"),
      merchant: "Sushi Tei",
      notes: "Makan malam akhir pekan",
    }),

    // Belanja: Total Rp 1.150.000 vs Monthly Budget Rp 1.000.000 -> 115% (Melebihi batas)
    makeTx({
      type: "expense",
      date: curMonthDay(0.38),
      amount: 680_000,
      account_id: accBCAId,
      category_id: catId("shopping"),
      merchant: "Tokopedia",
      notes: "Blender portable & perlengkapan dapur",
    }),
    makeTx({
      type: "expense",
      date: curMonthDay(0.82),
      amount: 470_000,
      account_id: accBCAId,
      category_id: catId("shopping"),
      merchant: "Uniqlo",
      notes: "Kemeja kerja linen & kaus polos",
    }),

    // Tagihan & Utilitas: Total Rp 930.000 vs Monthly Budget Rp 1.500.000 -> 62% (Normal)
    makeTx({
      type: "expense",
      date: curMonthDay(0.22),
      amount: 485_000,
      account_id: accBCAId,
      category_id: catId("bills"),
      merchant: "PLN Mobile",
      notes: "Token listrik rumah bulanan",
    }),
    makeTx({
      type: "expense",
      date: curMonthDay(0.28),
      amount: 445_000,
      account_id: accBCAId,
      category_id: catId("bills"),
      merchant: "Biznet Home",
      notes: "Tagihan internet fiber bulanan",
      source: "recurring",
      recurring_schedule_id: recBiznetId,
    }),

    // Transportasi (inside 14-day cycle): Total Rp 340.000 vs 14-day Budget Rp 500.000 -> 68% (Normal)
    makeTx({
      type: "expense",
      date: transportCycleStart,
      amount: 195_000,
      account_id: accCashId,
      category_id: catId("transport"),
      merchant: "Pertamina",
      notes: "Isi bensin Pertamax full tank",
    }),
    makeTx({
      type: "expense",
      date: todayYMD,
      amount: 145_000,
      account_id: accGoPayId,
      category_id: catId("transport"),
      merchant: "Gojek & MRT Jakarta",
      notes: "Transportasi harian & kartu JakLingko",
    }),

    // Other current-month expenses
    makeTx({
      type: "expense",
      date: curMonthDay(0.42),
      amount: 186_000,
      account_id: accGoPayId,
      category_id: catId("entertainment"),
      merchant: "Netflix & Spotify",
      notes: "Langganan streaming bulanan",
    }),
    makeTx({
      type: "expense",
      date: curMonthDay(0.48),
      amount: 350_000,
      account_id: accGoPayId,
      category_id: catId("health"),
      merchant: "FitHub Indonesia",
      notes: "Keanggotaan gym bulanan",
      source: "recurring",
      recurring_schedule_id: recGymId,
    }),

    // Transfers this month
    makeTx({
      type: "transfer",
      date: curMonthDay(0.12),
      amount: 2_000_000,
      account_id: accBCAId,
      destination_account_id: accBibitId,
      merchant: "Bibit RDPU",
      notes: "Alokasi investasi rutin bulanan",
    }),
    makeTx({
      type: "transfer",
      date: curMonthDay(0.20),
      amount: 1_000_000,
      account_id: accBCAId,
      destination_account_id: accGoPayId,
      merchant: "Top Up GoPay",
      notes: "Isi saldo e-wallet bulanan",
    }),

    // ================= MONTH -1 =================
    makeTx({
      type: "income",
      date: monthDate(-1, 1),
      amount: 12_500_000,
      account_id: accBCAId,
      category_id: catId("salary"),
      merchant: "PT Nusantara Teknologi",
      notes: "Gaji bulanan",
    }),
    makeTx({
      type: "income",
      date: monthDate(-1, 18),
      amount: 480_000,
      account_id: accBibitId,
      category_id: catId("investment"),
      merchant: "Bibit Obligasi FR",
      notes: "Kupon obligasi & dividen reksa dana",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-1, 5),
      amount: 445_000,
      account_id: accBCAId,
      category_id: catId("bills"),
      merchant: "Biznet Home",
      notes: "Internet bulanan",
      source: "recurring",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-1, 7),
      amount: 515_000,
      account_id: accBCAId,
      category_id: catId("bills"),
      merchant: "PLN & PDAM",
      notes: "Listrik dan air bulanan",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-1, 11),
      amount: 1_120_000,
      account_id: accGoPayId,
      category_id: catId("food"),
      merchant: "Ranch Market & GoFood",
      notes: "Belanja groceries dan makan harian",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-1, 19),
      amount: 770_000,
      account_id: accCashId,
      category_id: catId("food"),
      merchant: "RM Sederhana & Kopi Tuku",
      notes: "Makan bersama keluarga",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-1, 14),
      amount: 620_000,
      account_id: accGoPayId,
      category_id: catId("transport"),
      merchant: "Pertamina & Tol Jasa Marga",
      notes: "Bensin & e-Toll bulanan",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-1, 22),
      amount: 840_000,
      account_id: accBCAId,
      category_id: catId("shopping"),
      merchant: "Shopee",
      notes: "Kebutuhan rumah tangga & skincare",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-1, 25),
      amount: 500_000,
      account_id: accBCAId,
      category_id: catId("donation"),
      merchant: "Kitabisa",
      notes: "Donasi pendidikan anak",
    }),

    // ================= MONTH -2 =================
    makeTx({
      type: "income",
      date: monthDate(-2, 1),
      amount: 12_500_000,
      account_id: accBCAId,
      category_id: catId("salary"),
      merchant: "PT Nusantara Teknologi",
      notes: "Gaji bulanan",
    }),
    makeTx({
      type: "income",
      date: monthDate(-2, 15),
      amount: 3_000_000,
      account_id: accBCAId,
      category_id: catId("bonus"),
      merchant: "PT Nusantara Teknologi",
      notes: "Bonus pencapaian target kuartal",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-2, 6),
      amount: 910_000,
      account_id: accBCAId,
      category_id: catId("bills"),
      merchant: "PLN & Biznet Home",
      notes: "Utilitas bulanan",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-2, 12),
      amount: 1_640_000,
      account_id: accGoPayId,
      category_id: catId("food"),
      merchant: "Superindo & GrabFood",
      notes: "Konsumsi bulanan",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-2, 16),
      amount: 580_000,
      account_id: accCashId,
      category_id: catId("transport"),
      merchant: "Pertamina & Gojek",
      notes: "Mobilitas harian",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-2, 20),
      amount: 2_150_000,
      account_id: accBCAId,
      category_id: catId("travel"),
      merchant: "Traveloka",
      notes: "Tiket kereta & hotel Bandung akhir pekan",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-2, 24),
      amount: 750_000,
      account_id: accBCAId,
      category_id: catId("education"),
      merchant: "Gramedia & Udemy",
      notes: "Buku finansial & kursus TypeScript",
    }),

    // ================= MONTH -3 =================
    makeTx({
      type: "income",
      date: monthDate(-3, 1),
      amount: 12_000_000,
      account_id: accBCAId,
      category_id: catId("salary"),
      merchant: "PT Nusantara Teknologi",
      notes: "Gaji bulanan",
    }),
    makeTx({
      type: "income",
      date: monthDate(-3, 20),
      amount: 1_800_000,
      account_id: accBCAId,
      category_id: catId("freelance"),
      merchant: "Konsultasi Web",
      notes: "Review performa frontend",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-3, 5),
      amount: 890_000,
      account_id: accBCAId,
      category_id: catId("bills"),
      merchant: "PLN & Biznet Home",
      notes: "Listrik & internet bulanan",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-3, 10),
      amount: 1_780_000,
      account_id: accGoPayId,
      category_id: catId("food"),
      merchant: "Grand Lucky & Warung",
      notes: "Belanja makanan & makan siang",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-3, 14),
      amount: 540_000,
      account_id: accCashId,
      category_id: catId("transport"),
      merchant: "Pertamina & Parkir",
      notes: "BBM dan parkir kantor",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-3, 19),
      amount: 1_250_000,
      account_id: accBCAId,
      category_id: catId("shopping"),
      merchant: "Blibli",
      notes: "Sepatu lari & perlengkapan kerja",
    }),
    makeTx({
      type: "expense",
      date: monthDate(-3, 25),
      amount: 420_000,
      account_id: accGoPayId,
      category_id: catId("health"),
      merchant: "Apotek K-24 & FitHub",
      notes: "Vitamin & keanggotaan gym",
    }),
  ];

  // 3 Monthly Budgets (1 Normal 62%, 1 Mendekati batas 86%, 1 Melebihi batas 115%)
  const budget_items: BudgetItem[] = [
    {
      id: "50000000-0000-4000-8000-000000000001",
      user_id: DEMO_USER_ID,
      category_id: catId("food"),
      cycle_month: currentCycleMonth,
      limit_amount: 2_000_000,
      notes: "Makan harian, kopi, dan belanja dapur",
      created_at: nowISO,
      updated_at: nowISO,
    },
    {
      id: "50000000-0000-4000-8000-000000000002",
      user_id: DEMO_USER_ID,
      category_id: catId("shopping"),
      cycle_month: currentCycleMonth,
      limit_amount: 1_000_000,
      notes: "Batas belanja kebutuhan sekunder & pakaian",
      created_at: nowISO,
      updated_at: nowISO,
    },
    {
      id: "50000000-0000-4000-8000-000000000003",
      user_id: DEMO_USER_ID,
      category_id: catId("bills"),
      cycle_month: currentCycleMonth,
      limit_amount: 1_500_000,
      notes: "Listrik PLN, internet, dan air",
      created_at: nowISO,
      updated_at: nowISO,
    },
  ];

  // 1 14-Day Budget Cycle (Transportasi: Rp 340.000 / Rp 500.000 -> 68% Normal)
  const budget_cycles: BudgetCycle[] = [
    {
      id: "60000000-0000-4000-8000-000000000001",
      user_id: DEMO_USER_ID,
      category_id: catId("transport"),
      start_date: transportCycleStart,
      end_date: transportCycleEnd,
      limit_amount: 500_000,
      notes: "Anggaran BBM, ojek online, dan MRT per 2 minggu",
      created_at: nowISO,
      updated_at: nowISO,
    },
  ];

  // 2 Savings Goals with contribution history
  const goalEmergencyId = "70000000-0000-4000-8000-000000000001";
  const goalJapanId = "70000000-0000-4000-8000-000000000002";

  const savings_goals: SavingsGoal[] = [
    {
      id: goalEmergencyId,
      user_id: DEMO_USER_ID,
      name: "Dana Darurat 6 Bulan",
      target_amount: 30_000_000,
      target_date: monthDate(8, 30),
      linked_account_id: accBCAId,
      icon: "piggy-bank",
      status: "active",
      notes: "Cadangan likuid 6x biaya hidup bulanan",
      created_at: "2026-01-05T08:00:00.000Z",
      updated_at: nowISO,
    },
    {
      id: goalJapanId,
      user_id: DEMO_USER_ID,
      name: "Liburan ke Jepang",
      target_amount: 20_000_000,
      target_date: monthDate(10, 15),
      linked_account_id: accBibitId,
      icon: "plane",
      status: "active",
      notes: "Tiket pesawat PP, JR Pass, dan akomodasi Tokyo-Kyoto",
      created_at: "2026-02-01T08:00:00.000Z",
      updated_at: nowISO,
    },
  ];

  const goal_contributions: GoalContribution[] = [
    {
      id: "80000000-0000-4000-8000-000000000001",
      user_id: DEMO_USER_ID,
      goal_id: goalEmergencyId,
      amount: 6_000_000,
      contributed_at: monthDate(-3, 3),
      notes: "Setoran awal dana darurat",
      created_at: `${monthDate(-3, 3)}T09:00:00.000Z`,
    },
    {
      id: "80000000-0000-4000-8000-000000000002",
      user_id: DEMO_USER_ID,
      goal_id: goalEmergencyId,
      amount: 5_500_000,
      contributed_at: monthDate(-2, 4),
      notes: "Sisihan gaji & sebagian bonus",
      created_at: `${monthDate(-2, 4)}T09:00:00.000Z`,
    },
    {
      id: "80000000-0000-4000-8000-000000000003",
      user_id: DEMO_USER_ID,
      goal_id: goalEmergencyId,
      amount: 6_500_000,
      contributed_at: monthDate(-1, 3),
      notes: "Sisihan rutin bulanan",
      created_at: `${monthDate(-1, 3)}T09:00:00.000Z`,
    },
    {
      id: "80000000-0000-4000-8000-000000000004",
      user_id: DEMO_USER_ID,
      goal_id: goalJapanId,
      amount: 3_500_000,
      contributed_at: monthDate(-2, 18),
      notes: "Alokasi bonus kuartal untuk tiket",
      created_at: `${monthDate(-2, 18)}T10:00:00.000Z`,
    },
    {
      id: "80000000-0000-4000-8000-000000000005",
      user_id: DEMO_USER_ID,
      goal_id: goalJapanId,
      amount: 4_000_000,
      contributed_at: curMonthDay(0.35),
      notes: "Tabungan liburan bulan ini",
      created_at: `${curMonthDay(0.35)}T10:00:00.000Z`,
    },
  ];

  return {
    version: 1,
    seeded_at: nowISO,
    auth_users: [
      {
        id: DEMO_USER_ID,
        email: DEMO_USER_EMAIL,
        password_hash: hashPassword("demo1234"),
        full_name: DEMO_USER_NAME,
        created_at: "2026-01-01T08:00:00.000Z",
      },
    ],
    profiles: [profile],
    accounts,
    categories,
    recurring_schedules,
    transactions,
    budget_items,
    budget_cycles,
    savings_goals,
    goal_contributions,
  };
}
