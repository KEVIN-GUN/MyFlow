import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { buildInitialSeedDatabase } from "./seed";
import type { LocalDatabaseSchema } from "./types";

const memoryDbCache = new Map<string, LocalDatabaseSchema>();

export function getLocalDataDir(namespace?: string): string {
  const custom = process.env.MYFLOW_LOCAL_DATA_DIR?.trim();
  const useTempDir = Boolean(process.env.VERCEL) || Boolean(namespace);

  let baseDir: string;
  if (custom && !namespace) {
    baseDir = path.resolve(custom);
  } else if (useTempDir) {
    baseDir = path.join(os.tmpdir(), "myflow-demo-data");
  } else {
    baseDir = path.join(process.cwd(), ".local-data");
  }

  if (namespace) {
    const safeNs = namespace.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "demo";
    return path.join(baseDir, safeNs);
  }
  return baseDir;
}

export function getLocalDbPath(namespace?: string): string {
  return path.join(getLocalDataDir(namespace), "myflow-db.json");
}

export function getLocalReceiptsDir(namespace?: string): string {
  return path.join(getLocalDataDir(namespace), "receipts");
}

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(plain, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derived = scryptSync(plain, salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function ensureDirectories(namespace?: string): boolean {
  try {
    const dir = getLocalDataDir(namespace);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const receiptsDir = getLocalReceiptsDir(namespace);
    if (!fs.existsSync(receiptsDir)) {
      fs.mkdirSync(receiptsDir, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes the JSON database safely using temp-file + atomic rename (with Windows & serverless fallback).
 */
export function writeLocalDb(db: LocalDatabaseSchema, namespace?: string): void {
  const cacheKey = getLocalDbPath(namespace);
  memoryDbCache.set(cacheKey, db);

  if (!ensureDirectories(namespace)) {
    return;
  }

  try {
    const dbPath = getLocalDbPath(namespace);
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    const serialized = JSON.stringify(db, null, 2);

    fs.writeFileSync(tmpPath, serialized, "utf8");
    try {
      fs.renameSync(tmpPath, dbPath);
    } catch {
      // Fallback on Windows if destination is briefly locked by another reader
      fs.writeFileSync(dbPath, serialized, "utf8");
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
    }
  } catch {
    // Ephemeral / read-only FS fallback: state remains in memoryDbCache
  }
}

/**
 * Reads the local JSON database from disk (or /tmp in serverless Demo Mode),
 * automatically initializing & seeding realistic Indonesian data on first run.
 */
export function readLocalDb(namespace?: string): LocalDatabaseSchema {
  const dbPath = getLocalDbPath(namespace);
  const writable = ensureDirectories(namespace);

  if (!writable || !fs.existsSync(dbPath)) {
    const cached = memoryDbCache.get(dbPath);
    if (cached && !fs.existsSync(dbPath)) {
      return cached;
    }
    const seeded = buildInitialSeedDatabase(hashPassword);
    writeLocalDb(seeded, namespace);
    return seeded;
  }

  try {
    const raw = fs.readFileSync(dbPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseSchema>;
    if (!parsed || !Array.isArray(parsed.profiles) || !Array.isArray(parsed.accounts)) {
      const seeded = buildInitialSeedDatabase(hashPassword);
      writeLocalDb(seeded, namespace);
      return seeded;
    }
    const normalized: LocalDatabaseSchema = {
      version: parsed.version ?? 1,
      seeded_at: parsed.seeded_at ?? new Date().toISOString(),
      auth_users: parsed.auth_users ?? [],
      profiles: parsed.profiles ?? [],
      accounts: parsed.accounts ?? [],
      categories: parsed.categories ?? [],
      recurring_schedules: parsed.recurring_schedules ?? [],
      transactions: parsed.transactions ?? [],
      budget_items: parsed.budget_items ?? [],
      budget_cycles: parsed.budget_cycles ?? [],
      savings_goals: parsed.savings_goals ?? [],
      goal_contributions: parsed.goal_contributions ?? [],
    };
    memoryDbCache.set(dbPath, normalized);
    return normalized;
  } catch {
    const seeded = buildInitialSeedDatabase(hashPassword);
    writeLocalDb(seeded, namespace);
    return seeded;
  }
}

/**
 * Resolves a receipt storage path safely inside the receipts directory.
 * Prevents path traversal attacks.
 */
export function resolveSafeReceiptPath(relativePath: string, namespace?: string): string | null {
  const cleaned = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) return null;
  const root = path.resolve(getLocalReceiptsDir(namespace));
  const target = path.resolve(root, cleaned);
  if (!target.startsWith(root + path.sep) && target !== root) {
    return null;
  }
  return target;
}
