"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { applyTransactionBalanceDelta } from "@/lib/recurring/engine";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { SelectField } from "@/components/ui/SelectField";
import { VoiceInputBar } from "@/components/transactions/VoiceInputBar";
import type { ParsedVoiceTransaction } from "@/lib/voice/parser";
import { formatDateID, formatIDR, toISODate } from "@/lib/utils";
import type {
  Account,
  Category,
  RecurringFrequency,
  Transaction,
} from "@/types/database";

interface TransactionFormProps {
  mode: "create" | "edit";
  accounts: Account[];
  categories: Category[];
  recentTransactions?: Transaction[];
  initialTransaction?: Transaction;
}

function formatAmountInput(raw: string | number): string {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return "";
    const [intPart, decPart] = String(raw).split(".");
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return decPart ? `${formattedInt},${decPart}` : formattedInt;
  }
  const cleaned = raw.replace(/[^\d,]/g, "");
  if (!cleaned) return "";
  const [rawInt = "", ...rest] = cleaned.split(",");
  const strippedInt = rawInt.replace(/^0+(?=\d)/, "");
  const formattedInt = strippedInt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (rest.length > 0) {
    const dec = rest.join("").slice(0, 2);
    return `${formattedInt || "0"},${dec}`;
  }
  return formattedInt;
}

function parseAmountInput(formatted: string): number {
  const normalized = formatted.replace(/\./g, "").replace(",", ".");
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

export function TransactionForm({
  mode,
  accounts,
  categories: initialCategories,
  recentTransactions = [],
  initialTransaction,
}: TransactionFormProps) {
  const router = useRouter();
  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const [categories, setCategories] = useState<Category[]>(initialCategories);

  const [type, setType] = useState<"expense" | "income" | "transfer">(
    initialTransaction?.type === "income" || initialTransaction?.type === "transfer"
      ? initialTransaction.type
      : "expense"
  );
  const [date, setDate] = useState(
    initialTransaction?.transaction_date ?? toISODate(new Date())
  );
  const [amount, setAmount] = useState(
    initialTransaction ? formatAmountInput(Number(initialTransaction.amount)) : ""
  );
  const [accountId, setAccountId] = useState(
    initialTransaction?.account_id ?? activeAccounts[0]?.id ?? ""
  );
  const [destinationAccountId, setDestinationAccountId] = useState(
    initialTransaction?.destination_account_id ?? activeAccounts[1]?.id ?? ""
  );
  const [categoryId, setCategoryId] = useState(initialTransaction?.category_id ?? "");
  const [merchant, setMerchant] = useState(initialTransaction?.merchant ?? "");
  const [notes, setNotes] = useState(initialTransaction?.notes ?? "");

  // Receipt upload
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [existingReceiptPath, setExistingReceiptPath] = useState<string | null>(
    initialTransaction?.receipt_path ?? null
  );

  // Recurring options (create mode)
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [isIndefinite, setIsIndefinite] = useState(true);
  const [endDate, setEndDate] = useState("");

  // Modals
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const [dupModalOpen, setDupModalOpen] = useState(false);
  const [dupSearch, setDupSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredCategories = categories.filter(
    (c) =>
      c.flow_type === (type === "income" ? "income" : "expense") &&
      c.name.toLowerCase().includes(catSearch.toLowerCase())
  );
  const selectedCategory = categories.find((c) => c.id === categoryId);

  function shiftDate(deltaDays: number) {
    const [y, m, d] = date.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    setDate(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
        dt.getUTCDate()
      ).padStart(2, "0")}`
    );
  }

  function addQuickAmount(delta: number) {
    const cur = parseAmountInput(amount);
    setAmount(formatAmountInput(cur + delta));
  }

  async function handleCreateInlineCategory() {
    if (!newCatName.trim()) return;
    setCreatingCat(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const flowType = type === "income" ? "income" : "expense";
      const { data, error } = await supabase
        .from("categories")
        .insert({
          user_id: user.id,
          name: newCatName.trim(),
          flow_type: flowType,
          icon: "tag",
          color: flowType === "income" ? "#047857" : "#065F46",
          is_default: false,
        })
        .select()
        .single();

      if (error) {
        toast.error(error.message);
        return;
      }

      const created = data as Category;
      setCategories((prev) => [...prev, created]);
      setCategoryId(created.id);
      setNewCatName("");
      setCategoryModalOpen(false);
      toast.success(`Kategori "${created.name}" ditambahkan.`);
    } finally {
      setCreatingCat(false);
    }
  }

  function handleApplyVoiceParsed(parsed: ParsedVoiceTransaction) {
    const nextType = parsed.type ?? type;
    if (parsed.type) {
      setType(parsed.type);
    }

    if (typeof parsed.amount === "number" && parsed.amount > 0) {
      setAmount(formatAmountInput(parsed.amount));
    }

    if (parsed.date) {
      setDate(parsed.date);
    }

    const nextAccountId = parsed.accountId ?? accountId;
    if (parsed.accountId) {
      setAccountId(parsed.accountId);
    }

    if (nextType === "transfer") {
      if (parsed.destinationAccountId) {
        setDestinationAccountId(parsed.destinationAccountId);
      } else if (destinationAccountId === nextAccountId) {
        const fallbackDest = activeAccounts.find((a) => a.id !== nextAccountId);
        if (fallbackDest) setDestinationAccountId(fallbackDest.id);
      }
      setCategoryId("");
    } else if (parsed.categoryId) {
      setCategoryId(parsed.categoryId);
    } else if (parsed.type && parsed.type !== type) {
      setCategoryId("");
    }

    if (parsed.merchant) {
      setMerchant(parsed.merchant);
    }

    if (parsed.notes) {
      setNotes(parsed.notes);
    }

    const summaryParts: string[] = [];
    summaryParts.push(
      nextType === "income"
        ? "Pemasukan"
        : nextType === "transfer"
          ? "Transfer"
          : "Pengeluaran"
    );

    if (typeof parsed.amount === "number" && parsed.amount > 0) {
      summaryParts.push(formatIDR(parsed.amount));
    }

    if (nextType !== "transfer" && parsed.categoryId) {
      const matchedCat = categories.find((c) => c.id === parsed.categoryId);
      if (matchedCat) summaryParts.push(matchedCat.name);
    }

    if (nextType === "transfer") {
      const fromAcc = accounts.find((a) => a.id === nextAccountId);
      const destId = parsed.destinationAccountId ?? destinationAccountId;
      const toAcc = accounts.find((a) => a.id === destId);
      if (fromAcc && toAcc) {
        summaryParts.push(`${fromAcc.name} ke ${toAcc.name}`);
      }
    } else if (parsed.accountId) {
      const matchedAcc = accounts.find((a) => a.id === parsed.accountId);
      if (matchedAcc) summaryParts.push(matchedAcc.name);
    }

    if (parsed.date && parsed.date !== toISODate(new Date())) {
      summaryParts.push(formatDateID(parsed.date));
    }

    toast.success(`Terisi otomatis: ${summaryParts.join(", ")}`);
  }

  function handleSelectDuplicate(tx: Transaction) {
    if (tx.type === "expense" || tx.type === "income" || tx.type === "transfer") {
      setType(tx.type);
    }
    setAmount(formatAmountInput(Number(tx.amount)));
    setAccountId(tx.account_id);
    if (tx.destination_account_id) setDestinationAccountId(tx.destination_account_id);
    if (tx.category_id) setCategoryId(tx.category_id);
    setMerchant(tx.merchant ?? "");
    setNotes(tx.notes ?? "");
    setDupModalOpen(false);
    toast.info("Data transaksi disalin ke formulir.");
  }

  function handleReceiptChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ukuran foto struk maksimal 5 MB.");
      return;
    }
    setReceiptFile(file);
    setReceiptPreview(URL.createObjectURL(file));
  }

  async function saveTransaction(stayOnPage: boolean) {
    const numericAmount = parseAmountInput(amount);
    if (!numericAmount || numericAmount <= 0) {
      toast.error("Masukkan nominal transaksi yang valid.");
      return;
    }
    if (!accountId) {
      toast.error("Pilih rekening terlebih dahulu.");
      return;
    }
    if (type === "transfer" && (!destinationAccountId || destinationAccountId === accountId)) {
      toast.error("Pilih rekening tujuan yang berbeda dari rekening asal.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      let uploadedPath = existingReceiptPath;
      if (receiptFile) {
        const ext = receiptFile.name.split(".").pop() || "jpg";
        const filePath = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("receipts")
          .upload(filePath, receiptFile, { upsert: false });
        if (upErr) {
          toast.error(`Gagal upload struk: ${upErr.message}`);
          return;
        }
        uploadedPath = filePath;
      }

      if (mode === "create") {
        let recurringId: string | null = null;
        if (isRecurring) {
          const { data: sched, error: schedErr } = await supabase
            .from("recurring_schedules")
            .insert({
              user_id: user.id,
              name: merchant.trim() || notes.trim() || "Transaksi Berulang",
              transaction_type: type,
              amount: numericAmount,
              account_id: accountId,
              destination_account_id: type === "transfer" ? destinationAccountId : null,
              category_id: type !== "transfer" ? categoryId || null : null,
              frequency,
              interval_count: 1,
              start_date: date,
              end_date: isIndefinite ? null : endDate || null,
              next_due_date: date,
              auto_create: true,
              is_active: true,
              merchant: merchant.trim() || null,
              notes: notes.trim() || null,
            })
            .select("id")
            .single();

          if (schedErr) {
            toast.error(schedErr.message);
            return;
          }
          recurringId = sched.id;
        }

        const { error: txErr } = await supabase.from("transactions").insert({
          user_id: user.id,
          type,
          transaction_date: date,
          amount: numericAmount,
          account_id: accountId,
          destination_account_id: type === "transfer" ? destinationAccountId : null,
          category_id: type !== "transfer" ? categoryId || null : null,
          merchant: merchant.trim() || null,
          notes: notes.trim() || null,
          receipt_path: uploadedPath,
          source: "manual",
          recurring_schedule_id: recurringId,
        });

        if (txErr) {
          toast.error(txErr.message);
          return;
        }

        await applyTransactionBalanceDelta(
          supabase,
          type,
          numericAmount,
          accountId,
          type === "transfer" ? destinationAccountId : null
        );

        toast.success("Transaksi berhasil dicatat.");

        if (stayOnPage) {
          setAmount("");
          setMerchant("");
          setNotes("");
          setReceiptFile(null);
          setReceiptPreview(null);
          setIsRecurring(false);
          router.refresh();
        } else {
          router.push("/transactions");
          router.refresh();
        }
      } else if (initialTransaction) {
        // Reverse old balance delta first
        if (
          initialTransaction.type === "expense" ||
          initialTransaction.type === "income" ||
          initialTransaction.type === "transfer"
        ) {
          await applyTransactionBalanceDelta(
            supabase,
            initialTransaction.type,
            Number(initialTransaction.amount),
            initialTransaction.account_id,
            initialTransaction.destination_account_id,
            true
          );
        }

        const { error: updErr } = await supabase
          .from("transactions")
          .update({
            type,
            transaction_date: date,
            amount: numericAmount,
            account_id: accountId,
            destination_account_id: type === "transfer" ? destinationAccountId : null,
            category_id: type !== "transfer" ? categoryId || null : null,
            merchant: merchant.trim() || null,
            notes: notes.trim() || null,
            receipt_path: uploadedPath,
          })
          .eq("id", initialTransaction.id);

        if (updErr) {
          toast.error(updErr.message);
          return;
        }

        await applyTransactionBalanceDelta(
          supabase,
          type,
          numericAmount,
          accountId,
          type === "transfer" ? destinationAccountId : null
        );

        toast.success("Perubahan transaksi disimpan.");
        router.push("/transactions");
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/transactions"
            aria-label="Kembali"
            className="mf-card flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </Link>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            {mode === "create" ? "Tambah Transaksi" : "Ubah Transaksi"}
          </h1>
        </div>

        {mode === "create" && recentTransactions.length > 0 && (
          <button
            type="button"
            onClick={() => setDupModalOpen(true)}
            className="mf-card inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3 text-xs font-medium text-[var(--foreground-muted)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
          >
            <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
            Duplikat Sebelumnya
          </button>
        )}
      </div>

      {activeAccounts.length === 0 ? (
        <div className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 text-center">
          <p className="font-medium">Belum ada rekening aktif</p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Buat minimal 1 rekening terlebih dahulu sebelum mencatat transaksi.
          </p>
          <Link
            href="/accounts/new"
            className="mt-4 inline-flex h-10 items-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
          >
            Tambah rekening
          </Link>
        </div>
      ) : (
        <>
          {mode === "create" && (
            <VoiceInputBar
              accounts={activeAccounts}
              categories={categories}
              onApplyParsed={handleApplyVoiceParsed}
            />
          )}

          <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Primary Transaction Fields */}
          <div className="mf-card space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 sm:p-6 lg:col-span-7">
          {/* 3 Transaction Type Tabs */}
          <div
            role="group"
            aria-label="Jenis transaksi"
            className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--surface-subtle)] p-1"
          >
            {(
              [
                { id: "expense", label: "Pengeluaran" },
                { id: "income", label: "Pemasukan" },
                { id: "transfer", label: "Transfer" },
              ] as const
            ).map((tab) => {
              const active = type === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setType(tab.id);
                    if (tab.id !== type) setCategoryId("");
                  }}
                  className={`h-9 rounded-lg text-sm font-semibold transition-colors ${
                    active
                      ? tab.id === "expense"
                        ? "bg-[var(--surface-card)] text-[var(--expense)] shadow-xs"
                        : tab.id === "income"
                          ? "bg-[var(--surface-card)] text-[var(--income)] shadow-xs"
                          : "bg-[var(--surface-card)] text-[var(--foreground)] shadow-xs"
                      : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Date Stepper */}
          <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
            <button
              type="button"
              onClick={() => shiftDate(-1)}
              aria-label="Hari sebelumnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface-subtle)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Tanggal transaksi"
                className="bg-transparent text-sm font-semibold text-[var(--foreground)]"
              />
              <span className="hidden text-xs text-[var(--foreground-subtle)] sm:inline">
                ({formatDateID(date)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => shiftDate(1)}
              aria-label="Hari berikutnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface-subtle)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Amount Input + Quick Pills */}
          <div>
            <label htmlFor="tx-amount" className="mb-1.5 block text-sm font-medium">
              Nominal
            </label>
            <div className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5">
              <span className="text-lg font-bold text-[var(--foreground-subtle)]">Rp</span>
              <input
                id="tx-amount"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={amount}
                onChange={(e) => setAmount(formatAmountInput(e.target.value))}
                placeholder="0"
                className="h-14 w-full bg-transparent px-2.5 font-display text-2xl font-bold tabular-nums focus:outline-none"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {[20_000, 50_000, 100_000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => addQuickAmount(val)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--foreground-muted)] hover:bg-[var(--border)]/60"
                >
                  +{val / 1000}rb
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAmount("")}
                className="rounded-lg border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--foreground-subtle)] hover:bg-[var(--surface-subtle)]"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Account Selector */}
          <div>
            <p className="mb-2 text-sm font-medium">
              {type === "transfer" ? "Dari Rekening" : "Rekening"}
            </p>
            <div className="flex flex-wrap gap-2">
              {activeAccounts.map((acc) => {
                const selected = accountId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountId(acc.id)}
                    className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
                      selected
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    {acc.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Destination Account (Transfer) */}
          {type === "transfer" && (
            <div>
              <p className="mb-2 text-sm font-medium">Rekening Tujuan</p>
              {activeAccounts.length < 2 ? (
                <p className="text-xs text-[var(--warning)]">
                  Tambahkan minimal 1 rekening lain untuk melakukan transfer.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activeAccounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => {
                      const selected = destinationAccountId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setDestinationAccountId(acc.id)}
                          className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
                            selected
                              ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold"
                              : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
                          }`}
                        >
                          {acc.name}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Category Picker Button (Expense / Income) */}
          {type !== "transfer" && (
            <div>
              <p className="mb-1.5 text-sm font-medium">Kategori</p>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(true)}
                className="flex h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
              >
                {selectedCategory ? (
                  <span className="flex items-center gap-2 font-medium">
                    <CategoryIcon name={selectedCategory.icon} className="h-4 w-4 text-[var(--primary)]" />
                    {selectedCategory.name}
                  </span>
                ) : (
                  <span className="text-[var(--foreground-subtle)]">Pilih Kategori</span>
                )}
                <ChevronRight className="h-4 w-4 text-[var(--foreground-subtle)]" />
              </button>
            </div>
          )}
          </div>

          {/* Right Column: Notes, Receipt, Recurring & Submit */}
          <div className="mf-card space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 sm:p-6 lg:col-span-5">
          {/* Merchant & Notes */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <div>
              <label htmlFor="tx-merchant" className="mb-1.5 block text-sm font-medium">
                Toko / Merchant (Opsional)
              </label>
              <input
                id="tx-merchant"
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Misal: Kopi Kenangan, PLN"
                className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="tx-notes" className="mb-1.5 block text-sm font-medium">
                Catatan (Opsional)
              </label>
              <input
                id="tx-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Keterangan singkat"
                className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
              />
            </div>
          </div>

          {/* Receipt Photo Upload */}
          <div>
            <p className="mb-1.5 text-sm font-medium">Foto Struk (Opsional)</p>
            {receiptPreview || existingReceiptPath ? (
              <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="flex items-center gap-3">
                  {receiptPreview ? (
                    <img
                      src={receiptPreview}
                      alt="Pratinjau struk"
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-xs font-medium">
                      Struk
                    </div>
                  )}
                  <span className="text-xs font-medium text-[var(--foreground-muted)]">
                    {receiptFile?.name || "Foto struk tersimpan"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReceiptFile(null);
                    setReceiptPreview(null);
                    setExistingReceiptPath(null);
                  }}
                  aria-label="Hapus foto struk"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--expense)] hover:bg-[var(--expense-soft)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] text-sm font-medium text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]">
                <ImagePlus className="h-4 w-4" />
                <span>Unggah foto struk (maks 5 MB)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReceiptChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Recurring Option (Create mode) */}
          {mode === "create" && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <span>Jadikan transaksi berulang otomatis</span>
              </label>

              {isRecurring && (
                <div className="mt-4 grid gap-3.5 border-t border-[var(--border)] pt-4 sm:grid-cols-2 sm:items-end lg:grid-cols-1">
                  <div>
                    <label
                      htmlFor="rec-freq"
                      className="mb-1.5 block text-xs font-medium text-[var(--foreground-muted)]"
                    >
                      Frekuensi
                    </label>
                    <SelectField
                      id="rec-freq"
                      value={frequency}
                      onValueChange={(v) => setFrequency(v as RecurringFrequency)}
                      options={[
                        { value: "daily", label: "Setiap Hari" },
                        { value: "weekly", label: "Setiap Minggu" },
                        { value: "monthly", label: "Setiap Bulan" },
                        { value: "yearly", label: "Setiap Tahun" },
                      ]}
                      className="w-full bg-[var(--surface-card)]"
                    />
                  </div>

                  <div className="flex h-10 items-center lg:h-auto lg:pt-1">
                    <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--foreground)]">
                      <input
                        type="checkbox"
                        checked={isIndefinite}
                        onChange={(e) => setIsIndefinite(e.target.checked)}
                        className="h-4 w-4 shrink-0 rounded accent-[var(--primary)]"
                      />
                      <span>Sampai waktu tidak ditentukan</span>
                    </label>
                  </div>

                  {!isIndefinite && (
                    <div className="sm:col-span-2 lg:col-span-1">
                      <label
                        htmlFor="rec-end-date"
                        className="mb-1.5 block text-xs font-medium text-[var(--foreground-muted)]"
                      >
                        Tanggal Berakhir
                      </label>
                      <input
                        id="rec-end-date"
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3.5 text-sm text-[var(--foreground)]"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Submit Buttons */}
          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            {mode === "create" && (
              <button
                type="button"
                disabled={saving}
                onClick={() => saveTransaction(true)}
                className="h-11 flex-1 rounded-xl border border-[var(--primary)] bg-[var(--surface-card)] px-4 text-sm font-semibold text-[var(--primary)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-soft)] active:scale-[0.98] disabled:opacity-50"
              >
                Simpan & Catat Lagi
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => saveTransaction(false)}
              className="h-11 flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-50"
            >
              {saving
                ? "Menyimpan..."
                : mode === "create"
                  ? "Simpan & Selesai"
                  : "Simpan Perubahan"}
            </button>
          </div>
          </div>
          </div>
        </>
      )}

      {/* Category Picker Modal */}
      <Dialog.Root open={categoryModalOpen} onOpenChange={setCategoryModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay
            className="fixed inset-0 z-50 backdrop-blur-[1px]"
            style={{ backgroundColor: "var(--backdrop)" }}
          />
          <Dialog.Content className="mf-float fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
            <div className="flex items-center justify-between pb-3">
              <Dialog.Title className="font-display text-lg font-semibold">
                Pilih Kategori
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Tutup"
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--foreground-subtle)]" />
              <input
                type="text"
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="Cari kategori..."
                className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-sm"
              />
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(cat.id);
                    setCategoryModalOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                    categoryId === cat.id
                      ? "bg-[var(--primary-soft)] font-semibold text-[var(--primary)]"
                      : "hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--primary-foreground)]"
                    style={{ backgroundColor: cat.color || "var(--primary)" }}
                  >
                    <CategoryIcon name={cat.icon} className="h-4 w-4" />
                  </span>
                  <span>{cat.name}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 border-t border-[var(--border)] pt-3">
              <p className="mb-2 text-xs font-medium text-[var(--foreground-muted)]">
                Buat Kategori Baru
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Nama kategori..."
                  className="h-9 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                />
                <button
                  type="button"
                  disabled={creatingCat || !newCatName.trim()}
                  onClick={handleCreateInlineCategory}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-foreground)] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Simpan
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Duplicate Modal */}
      <Dialog.Root open={dupModalOpen} onOpenChange={setDupModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay
            className="fixed inset-0 z-50 backdrop-blur-[1px]"
            style={{ backgroundColor: "var(--backdrop)" }}
          />
          <Dialog.Content className="mf-float fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
            <div className="flex items-center justify-between pb-3">
              <Dialog.Title className="font-display text-lg font-semibold">
                Duplikat Transaksi
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Tutup"
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--foreground-subtle)]" />
              <input
                type="text"
                value={dupSearch}
                onChange={(e) => setDupSearch(e.target.value)}
                placeholder="Cari transaksi..."
                className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-sm"
              />
            </div>

            <div className="flex-1 divide-y divide-[var(--border)] overflow-y-auto">
              {recentTransactions
                .filter((tx) => {
                  const q = dupSearch.toLowerCase();
                  return (
                    (tx.merchant ?? "").toLowerCase().includes(q) ||
                    (tx.notes ?? "").toLowerCase().includes(q)
                  );
                })
                .map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => handleSelectDuplicate(tx)}
                    className="flex w-full items-center justify-between py-3 text-left hover:bg-[var(--surface-subtle)] px-2 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {tx.merchant || tx.notes || tx.type}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--foreground-subtle)]">
                        <span>{tx.transaction_date}</span>
                        {tx.account?.name && (
                          <>
                            <span
                              aria-hidden="true"
                              className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                            />
                            <span>{tx.account.name}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatIDR(Number(tx.amount))}
                    </span>
                  </button>
                ))}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
