"use client";

import { useEffect, useRef, useState } from "react";
import { Keyboard, Loader2, Mic, Square, X } from "lucide-react";
import { toast } from "sonner";
import {
  parseIndonesianVoiceTransaction,
  type ParsedVoiceTransaction,
} from "@/lib/voice/parser";
import { toISODate } from "@/lib/utils";
import type { Account, Category } from "@/types/database";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const EXAMPLE_PHRASES = [
  "Beli kopi 45rb pakai GoPay",
  "Gaji 12 juta masuk BCA",
  "Transfer 500rb dari BCA ke GoPay",
] as const;

interface VoiceInputBarProps {
  accounts: Account[];
  categories: Category[];
  onApplyParsed: (
    parsed: ParsedVoiceTransaction,
    transcript: string,
    engine: "gemini" | "local"
  ) => void;
}

export function VoiceInputBar({
  accounts,
  categories,
  onApplyParsed,
}: VoiceInputBarProps) {
  const [isSecureCtx, setIsSecureCtx] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [showQuickInput, setShowQuickInput] = useState(false);
  const [quickText, setQuickText] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<"info" | "warn">("info");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef("");
  const submittedForSessionRef = useRef(false);

  useEffect(() => {
    const secure =
      typeof window !== "undefined" ? Boolean(window.isSecureContext) : true;
    const supported = Boolean(getSpeechRecognitionCtor());
    setIsSecureCtx(secure);
    setSpeechSupported(supported);

    if (!secure) {
      setShowQuickInput(true);
      setStatusTone("warn");
      setStatusMessage(
        "Mikrofon hanya aktif di http://localhost:3000 atau HTTPS. Gunakan Ketik Kalimat Cepat di bawah."
      );
    } else if (!supported) {
      setShowQuickInput(true);
      setStatusTone("warn");
      setStatusMessage(
        "Browser ini (mis. Firefox) belum mendukung mikrofon bawaan. Gunakan Chrome/Edge di http://localhost:3000, atau pakai Ketik Kalimat Cepat di bawah."
      );
    }

    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null;
    };
  }, []);

  const micAvailable = isSecureCtx && speechSupported;

  async function parseAndApply(rawText: string) {
    const clean = rawText.trim();
    if (!clean) {
      toast.error("Ucapkan atau ketik kalimat transaksi terlebih dahulu.");
      return;
    }

    setIsParsing(true);
    setStatusMessage(null);
    setStatusTone("info");

    const todayYMD = toISODate(new Date());
    const accountOptions = accounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
    }));
    const categoryOptions = categories.map((c) => ({
      id: c.id,
      name: c.name,
      flow_type: c.flow_type,
    }));

    try {
      let parsed: ParsedVoiceTransaction;
      let engine: "gemini" | "local" = "local";

      try {
        const res = await fetch("/api/voice/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: clean,
            accounts: accountOptions,
            categories: categoryOptions,
            todayYMD,
          }),
        });
        if (!res.ok) {
          throw new Error("Parse request failed");
        }
        const data = (await res.json()) as {
          parsed: ParsedVoiceTransaction;
          engine?: "gemini" | "local";
        };
        parsed = data.parsed;
        engine = data.engine ?? "local";
      } catch {
        parsed = parseIndonesianVoiceTransaction(clean, {
          accounts: accountOptions,
          categories: categoryOptions,
          todayYMD,
        });
        engine = "local";
      }

      if (
        parsed.matchedFields.length === 0 &&
        !parsed.amount &&
        !parsed.merchant &&
        !parsed.categoryId &&
        !parsed.accountId
      ) {
        setStatusTone("warn");
        setStatusMessage(
          "Kalimat belum dikenali. Coba sebutkan nominal dan tujuan transaksi."
        );
        toast.error("Kalimat belum bisa dipahami. Coba sertakan nominalnya.");
        return;
      }

      setTranscript(clean);
      setStatusTone("info");
      setStatusMessage(
        engine === "gemini"
          ? "Formulir terisi otomatis (AI), silakan periksa sebelum menyimpan."
          : "Formulir terisi otomatis, silakan periksa sebelum menyimpan."
      );
      onApplyParsed(parsed, clean, engine);
    } finally {
      setIsParsing(false);
    }
  }

  function startListening() {
    if (!isSecureCtx) {
      setShowQuickInput(true);
      setStatusTone("warn");
      setStatusMessage(
        "Mikrofon hanya aktif di http://localhost:3000 atau HTTPS. Gunakan Ketik Kalimat Cepat di bawah."
      );
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechSupported(false);
      setShowQuickInput(true);
      setStatusTone("warn");
      setStatusMessage(
        "Browser ini (mis. Firefox) belum mendukung mikrofon bawaan. Gunakan Chrome/Edge di http://localhost:3000, atau pakai Ketik Kalimat Cepat di bawah."
      );
      return;
    }

    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore previous session abort errors
    }

    const recognition = new Ctor();
    recognition.lang = "id-ID";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    latestTranscriptRef.current = "";
    submittedForSessionRef.current = false;
    setTranscript("");
    setStatusMessage(null);
    setStatusTone("info");

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let combined = "";
      let hasFinal = false;
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        const part = res?.[0]?.transcript ?? "";
        combined += part;
        if (res?.isFinal) hasFinal = true;
      }
      const trimmed = combined.trim();
      latestTranscriptRef.current = trimmed;
      setTranscript(trimmed);

      if (hasFinal && trimmed && !submittedForSessionRef.current) {
        submittedForSessionRef.current = true;
        void parseAndApply(trimmed);
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setShowQuickInput(true);
        setStatusTone("warn");
        setStatusMessage(
          "Izin mikrofon ditolak. Aktifkan izin mikrofon browser atau gunakan Ketik Kalimat Cepat di bawah."
        );
        toast.error("Izin mikrofon tidak tersedia. Gunakan Ketik Kalimat Cepat.");
      } else if (event.error === "network") {
        setShowQuickInput(true);
        setStatusTone("warn");
        setStatusMessage(
          "Layanan pengenalan suara browser terputus (biasa terjadi di Brave/offline). Gunakan Chrome/Edge atau Ketik Kalimat Cepat."
        );
      } else if (event.error === "no-speech") {
        setStatusTone("warn");
        setStatusMessage("Suara tidak terdeteksi. Coba ucapkan lagi.");
      } else if (event.error !== "aborted") {
        setShowQuickInput(true);
        setStatusTone("warn");
        setStatusMessage(
          "Pengenalan suara terganggu. Gunakan Chrome/Edge atau Ketik Kalimat Cepat."
        );
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      const finalText = latestTranscriptRef.current.trim();
      if (finalText && !submittedForSessionRef.current) {
        submittedForSessionRef.current = true;
        void parseAndApply(finalText);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setShowQuickInput(true);
      setStatusTone("warn");
      setStatusMessage(
        "Gagal memulai mikrofon. Gunakan Ketik Kalimat Cepat di bawah."
      );
    }
  }

  function stopListening() {
    try {
      recognitionRef.current?.stop();
    } catch {
      setIsListening(false);
    }
  }

  function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    void parseAndApply(quickText);
  }

  return (
    <section
      aria-label="Isi transaksi dengan suara atau kalimat cepat"
      className="mf-card mf-enter relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 sm:p-5 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--primary)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-[var(--foreground)]">
              Isi Dengan Suara
            </h2>
            {isListening && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--expense-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--expense)]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--expense)] motion-reduce:animate-none"
                />
                Mendengarkan
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--foreground-subtle)]">
            Ucapkan atau ketik kalimat transaksi Bahasa Indonesia untuk mengisi
            formulir otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            disabled={isParsing}
            aria-pressed={isListening}
            title={
              !micAvailable
                ? "Mikrofon tidak aktif di browser/koneksi ini — klik untuk info"
                : undefined
            }
            className={`inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-[background-color,color,border-color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] active:scale-[0.98] disabled:opacity-50 ${
              isListening
                ? "border border-[var(--expense)] bg-[var(--expense-soft)] text-[var(--expense)]"
                : micAvailable
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
                  : "border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
            }`}
          >
            {isListening ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} />
                <span>Berhenti</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" strokeWidth={1.75} />
                <span>Mulai Bicara</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowQuickInput((v) => !v)}
            aria-expanded={showQuickInput}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-[background-color,border-color,color,transform] duration-[var(--dur-micro)] active:scale-[0.98] ${
              showQuickInput
                ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Ketik Kalimat Cepat</span>
          </button>
        </div>
      </div>

      {/* Live transcript preview chip */}
      {(transcript || isListening) && (
        <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[var(--foreground-subtle)]">
              {isListening ? "Transkrip Langsung" : "Kalimat Terbaca"}
            </p>
            <p className="mt-0.5 text-sm text-[var(--foreground)]">
              {transcript || "Silakan bicara, contoh: Beli kopi 45rb pakai GoPay"}
            </p>
          </div>
          {!isListening && transcript && (
            <button
              type="button"
              onClick={() => {
                setTranscript("");
                setStatusMessage(null);
              }}
              aria-label="Hapus transkrip"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--foreground-subtle)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      )}

      {/* Expandable quick-sentence text fallback */}
      {showQuickInput && (
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <form
            onSubmit={handleQuickSubmit}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              id="voice-quick-input"
              type="text"
              aria-label="Ketik kalimat transaksi cepat"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="Contoh: beli kopi 45rb pakai gopay kemarin"
              className="h-10 w-full shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--foreground)] placeholder:text-[var(--foreground-subtle)] sm:w-auto sm:flex-1"
            />
            <button
              type="submit"
              disabled={isParsing || !quickText.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-50"
            >
              {isParsing && (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              )}
              <span>{isParsing ? "Memproses" : "Isi Otomatis"}</span>
            </button>
          </form>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--foreground-subtle)]">
              Coba:
            </span>
            {EXAMPLE_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                disabled={isParsing}
                onClick={() => {
                  setQuickText(phrase);
                  void parseAndApply(phrase);
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground-muted)] transition-[background-color,color,border-color] duration-[var(--dur-micro)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary)]"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      )}

      {statusMessage && (
        <p
          className={`mt-2.5 text-xs font-medium ${
            statusTone === "warn"
              ? "text-[var(--warning)]"
              : "text-[var(--primary)]"
          }`}
        >
          {statusMessage}
        </p>
      )}
    </section>
  );
}
