import fs from "node:fs";
import path from "node:path";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { buildInitialSeedDatabase } from "./seed";
import type { LocalDatabaseSchema } from "./types";

export function getLocalDataDir(): string {
  const custom = process.env.MYFLOW_LOCAL_DATA_DIR?.trim();
  return custom ? path.resolve(custom) : path.join(process.cwd(), ".local-data");
}

export function getLocalDbPath(): string {
  return path.join(getLocalDataDir(), "myflow-db.json");
}

export function getLocalReceiptsDir(): string {
  return path.join(getLocalDataDir(), "receipts");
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

function ensureDirectories() {
  const dir = getLocalDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const receiptsDir = getLocalReceiptsDir();
  if (!fs.existsSync(receiptsDir)) {
    fs.mkdirSync(receiptsDir, { recursive: true });
  }
}

/**
 * Writes the JSON database safely using temp-file + atomic rename (with Windows fallback).
 */
export function writeLocalDb(db: LocalDatabaseSchema): void {
  ensureDirectories();
  const dbPath = getLocalDbPath();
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
}

/**
 * Reads the local JSON database from disk, automatically initializing & seeding
 * realistic Indonesian data on first run.
 */
export function readLocalDb(): LocalDatabaseSchema {
  ensureDirectories();
  const dbPath = getLocalDbPath();

  if (!fs.existsSync(dbPath)) {
    const seeded = buildInitialSeedDatabase(hashPassword);
    writeLocalDb(seeded);
    return seeded;
  }

  try {
    const raw = fs.readFileSync(dbPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseSchema>;
    if (!parsed || !Array.isArray(parsed.profiles) || !Array.isArray(parsed.accounts)) {
      const seeded = buildInitialSeedDatabase(hashPassword);
      writeLocalDb(seeded);
      return seeded;
    }
    return {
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
  } catch {
    const seeded = buildInitialSeedDatabase(hashPassword);
    writeLocalDb(seeded);
    return seeded;
  }
}

/**
 * Resolves a receipt storage path safely inside `.local-data/receipts/`.
 * Prevents path traversal attacks.
 */
export function resolveSafeReceiptPath(relativePath: string): string | null {
  const cleaned = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) return null;
  const root = path.resolve(getLocalReceiptsDir());
  const target = path.resolve(root, cleaned);
  if (!target.startsWith(root + path.sep) && target !== root) {
    return null;
  }
  return target;
}
