import { randomUUID } from "node:crypto";
import type {
  LocalDatabaseSchema,
  LocalQueryResult,
  LocalTableName,
  QueryFilter,
  QueryOrder,
  SerializedQuery,
} from "./types";
import { readLocalDb, writeLocalDb } from "./store";

type Row = Record<string, unknown>;

const TABLES_WITH_UPDATED_AT = new Set<LocalTableName>([
  "profiles",
  "accounts",
  "recurring_schedules",
  "transactions",
  "budget_items",
  "budget_cycles",
  "savings_goals",
]);

function getTableRows(db: LocalDatabaseSchema, table: LocalTableName): Row[] {
  return db[table] as unknown as Row[];
}

function setTableRows(db: LocalDatabaseSchema, table: LocalTableName, rows: Row[]): void {
  (db as unknown as Record<string, unknown>)[table] = rows;
}

// ============================================================================
// Filter Evaluation
// ============================================================================

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  return String(a).localeCompare(String(b));
}

function matchLike(value: unknown, pattern: string, caseInsensitive: boolean): boolean {
  if (value === null || value === undefined) return false;
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
  const regex = new RegExp(`^${escaped}$`, caseInsensitive ? "i" : "");
  return regex.test(String(value));
}

function coerceOrValue(raw: string): unknown {
  if (raw === "null") return null;
  if (raw === "true") return true;
  if (raw === "false") return false;
  return raw;
}

function evalSimpleOp(rowVal: unknown, op: string, target: unknown): boolean {
  switch (op) {
    case "eq":
      return rowVal === target || (rowVal !== null && rowVal !== undefined && String(rowVal) === String(target));
    case "neq":
      return !(rowVal === target || (rowVal !== null && rowVal !== undefined && String(rowVal) === String(target)));
    case "gt":
      return rowVal !== null && rowVal !== undefined && compareValues(rowVal, target) > 0;
    case "gte":
      return rowVal !== null && rowVal !== undefined && compareValues(rowVal, target) >= 0;
    case "lt":
      return rowVal !== null && rowVal !== undefined && compareValues(rowVal, target) < 0;
    case "lte":
      return rowVal !== null && rowVal !== undefined && compareValues(rowVal, target) <= 0;
    case "is":
      if (target === null) return rowVal === null || rowVal === undefined;
      return rowVal === target;
    case "ilike":
      return matchLike(rowVal, String(target ?? ""), true);
    case "like":
      return matchLike(rowVal, String(target ?? ""), false);
    default:
      return true;
  }
}

function splitOrClauses(expr: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function matchesFilter(row: Row, filter: QueryFilter): boolean {
  if (filter.op === "in") {
    const val = row[filter.column];
    return filter.values.some((v) => evalSimpleOp(val, "eq", v));
  }

  if (filter.op === "not") {
    const val = row[filter.column];
    if (filter.operator === "in" && Array.isArray(filter.value)) {
      return !filter.value.some((v) => evalSimpleOp(val, "eq", v));
    }
    return !evalSimpleOp(val, filter.operator, filter.value);
  }

  if (filter.op === "or") {
    const clauses = splitOrClauses(filter.expression);
    return clauses.some((clause) => {
      const firstDot = clause.indexOf(".");
      if (firstDot === -1) return false;
      const secondDot = clause.indexOf(".", firstDot + 1);
      if (secondDot === -1) return false;
      const col = clause.slice(0, firstDot).trim();
      const op = clause.slice(firstDot + 1, secondDot).trim();
      const valStr = clause.slice(secondDot + 1).trim();
      if (op === "in") {
        const inner = valStr.replace(/^\(/, "").replace(/\)$/, "");
        const items = inner.split(",").map((s) => coerceOrValue(s.trim()));
        return items.some((v) => evalSimpleOp(row[col], "eq", v));
      }
      return evalSimpleOp(row[col], op, coerceOrValue(valStr));
    });
  }

  return evalSimpleOp(row[filter.column], filter.op, filter.value);
}

function applyOrders(rows: Row[], orders: QueryOrder[]): Row[] {
  if (!orders.length) return rows;
  return [...rows].sort((a, b) => {
    for (const ord of orders) {
      const av = a[ord.column];
      const bv = b[ord.column];
      const aNull = av === null || av === undefined;
      const bNull = bv === null || bv === undefined;
      if (aNull && bNull) continue;
      if (aNull) return ord.nullsFirst ? -1 : 1;
      if (bNull) return ord.nullsFirst ? 1 : -1;
      const cmp = compareValues(av, bv);
      if (cmp !== 0) {
        return ord.ascending ? cmp : -cmp;
      }
    }
    return 0;
  });
}

// ============================================================================
// PostgREST Select & Relational Join Projection
// ============================================================================

interface SelectField {
  kind: "wildcard" | "column" | "relation";
  name: string;
  alias?: string;
  targetTable?: LocalTableName;
  fkHint?: string;
  nestedSelect?: string;
}

function splitTopLevelSelect(selectStr: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  for (let i = 0; i < selectStr.length; i++) {
    const ch = selectStr[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseSelectSpec(selectStr: string): SelectField[] {
  const tokens = splitTopLevelSelect(selectStr.trim() || "*");
  const fields: SelectField[] = [];

  for (const token of tokens) {
    if (token === "*") {
      fields.push({ kind: "wildcard", name: "*" });
      continue;
    }

    const parenIdx = token.indexOf("(");
    if (parenIdx !== -1 && token.endsWith(")")) {
      const header = token.slice(0, parenIdx).trim();
      const nestedSelect = token.slice(parenIdx + 1, -1).trim();

      // Header patterns:
      //  - alias:table!fk_hint
      //  - alias:table
      //  - table!fk_hint
      //  - table
      let alias = header;
      let rest = header;
      const colonIdx = header.indexOf(":");
      if (colonIdx !== -1) {
        alias = header.slice(0, colonIdx).trim();
        rest = header.slice(colonIdx + 1).trim();
      }
      let targetTableStr = rest;
      let fkHint: string | undefined;
      const bangIdx = rest.indexOf("!");
      if (bangIdx !== -1) {
        targetTableStr = rest.slice(0, bangIdx).trim();
        fkHint = rest.slice(bangIdx + 1).trim();
      }
      if (colonIdx === -1) {
        alias = targetTableStr;
      }

      fields.push({
        kind: "relation",
        name: alias,
        alias,
        targetTable: targetTableStr as LocalTableName,
        fkHint,
        nestedSelect,
      });
      continue;
    }

    // Regular column (possibly with alias:col)
    const colonIdx = token.indexOf(":");
    if (colonIdx !== -1) {
      fields.push({
        kind: "column",
        alias: token.slice(0, colonIdx).trim(),
        name: token.slice(colonIdx + 1).trim(),
      });
    } else {
      fields.push({ kind: "column", name: token });
    }
  }

  return fields;
}

function resolveForeignKeyColumn(
  _sourceTable: LocalTableName,
  alias: string,
  targetTable: LocalTableName,
  fkHint?: string
): string {
  if (fkHint) {
    if (fkHint.includes("destination_account_id")) return "destination_account_id";
    if (fkHint.includes("linked_account_id")) return "linked_account_id";
    if (fkHint.includes("account_id")) return "account_id";
    if (fkHint.includes("category_id")) return "category_id";
    if (fkHint.includes("goal_id")) return "goal_id";
    if (fkHint.includes("recurring_schedule_id")) return "recurring_schedule_id";
  }

  if (alias === "destination_account") return "destination_account_id";
  if (alias === "linked_account") return "linked_account_id";
  if (alias === "account") return "account_id";
  if (alias === "category" || targetTable === "categories") return "category_id";
  if (alias === "goal" || targetTable === "savings_goals") return "goal_id";
  if (alias === "recurring_schedule" || targetTable === "recurring_schedules") {
    return "recurring_schedule_id";
  }

  return `${alias}_id`;
}

function projectRow(
  db: LocalDatabaseSchema,
  table: LocalTableName,
  row: Row,
  selectStr: string
): Row {
  const fields = parseSelectSpec(selectStr);
  const out: Row = {};

  for (const f of fields) {
    if (f.kind === "wildcard") {
      Object.assign(out, structuredClone(row));
    } else if (f.kind === "column") {
      const outKey = f.alias ?? f.name;
      out[outKey] = row[f.name] !== undefined ? structuredClone(row[f.name]) : null;
    } else if (f.kind === "relation" && f.targetTable) {
      const outKey = f.alias ?? f.name;
      const fkCol = resolveForeignKeyColumn(table, outKey, f.targetTable, f.fkHint);
      const fkVal = row[fkCol];
      if (!fkVal) {
        out[outKey] = null;
      } else {
        const targetRows = getTableRows(db, f.targetTable);
        const found = targetRows?.find((r) => r.id === fkVal);
        out[outKey] = found ? projectRow(db, f.targetTable, found, f.nestedSelect || "*") : null;
      }
    }
  }

  return out;
}

// ============================================================================
// Defaults, Constraints, and Cascades
// ============================================================================

function applyRowDefaults(table: LocalTableName, input: Row, userId: string | null, nowISO: string): Row {
  const row: Row = { ...input };

  if (!row.id) {
    row.id = randomUUID();
  }
  if (table !== "profiles" && !row.user_id && userId) {
    row.user_id = userId;
  }
  if (!row.created_at) {
    row.created_at = nowISO;
  }
  if (TABLES_WITH_UPDATED_AT.has(table) && !row.updated_at) {
    row.updated_at = nowISO;
  }

  switch (table) {
    case "profiles":
      row.is_approved = row.is_approved ?? false;
      row.theme = row.theme ?? "system";
      row.budget_start_day = row.budget_start_day ?? 1;
      row.hide_balance = row.hide_balance ?? false;
      row.full_name = row.full_name ?? null;
      break;
    case "accounts":
      row.initial_balance = Number(row.initial_balance ?? 0);
      row.current_balance = Number(row.current_balance ?? row.initial_balance ?? 0);
      row.is_archived = row.is_archived ?? false;
      row.include_in_net_worth = row.include_in_net_worth ?? true;
      break;
    case "categories":
      row.icon = row.icon ?? "tag";
      row.color = row.color ?? "#065F46";
      row.is_default = row.is_default ?? false;
      break;
    case "recurring_schedules":
      row.amount = Number(row.amount ?? 0);
      row.destination_account_id = row.destination_account_id ?? null;
      row.category_id = row.category_id ?? null;
      row.interval_count = Number(row.interval_count ?? 1);
      row.end_date = row.end_date ?? null;
      row.auto_create = row.auto_create ?? true;
      row.is_active = row.is_active ?? true;
      row.merchant = row.merchant ?? null;
      row.notes = row.notes ?? null;
      row.last_generated_at = row.last_generated_at ?? null;
      break;
    case "transactions":
      row.amount = Number(row.amount ?? 0);
      row.destination_account_id = row.destination_account_id ?? null;
      row.category_id = row.category_id ?? null;
      row.merchant = row.merchant ?? null;
      row.notes = row.notes ?? null;
      row.receipt_path = row.receipt_path ?? null;
      row.source = row.source ?? "manual";
      row.recurring_schedule_id = row.recurring_schedule_id ?? null;
      row.deleted_at = row.deleted_at ?? null;
      break;
    case "budget_items":
      row.limit_amount = Number(row.limit_amount ?? 0);
      row.notes = row.notes ?? null;
      break;
    case "budget_cycles":
      row.limit_amount = Number(row.limit_amount ?? 0);
      row.notes = row.notes ?? null;
      break;
    case "savings_goals":
      row.target_amount = Number(row.target_amount ?? 0);
      row.target_date = row.target_date ?? null;
      row.linked_account_id = row.linked_account_id ?? null;
      row.icon = row.icon ?? "piggy-bank";
      row.status = row.status ?? "active";
      row.notes = row.notes ?? null;
      break;
    case "goal_contributions":
      row.amount = Number(row.amount ?? 0);
      row.notes = row.notes ?? null;
      break;
  }

  return row;
}

function checkUniqueConstraints(
  db: LocalDatabaseSchema,
  table: LocalTableName,
  candidate: Row
): { message: string; code: string } | null {
  if (table === "budget_items") {
    const duplicate = db.budget_items.find(
      (b) =>
        b.id !== candidate.id &&
        b.user_id === candidate.user_id &&
        b.category_id === candidate.category_id &&
        b.cycle_month === candidate.cycle_month
    );
    if (duplicate) {
      return {
        message: "Anggaran bulanan untuk kategori dan periode tersebut sudah ada.",
        code: "23505",
      };
    }
  }

  if (table === "transactions" && candidate.recurring_schedule_id && !candidate.deleted_at) {
    const duplicate = db.transactions.find(
      (t) =>
        t.id !== candidate.id &&
        t.deleted_at === null &&
        t.recurring_schedule_id === candidate.recurring_schedule_id &&
        t.transaction_date === candidate.transaction_date
    );
    if (duplicate) {
      return {
        message: "Transaksi berulang untuk tanggal tersebut sudah tercatat.",
        code: "23505",
      };
    }
  }

  return null;
}

function applyDeleteCascades(db: LocalDatabaseSchema, table: LocalTableName, deletedIds: Set<string>): void {
  if (deletedIds.size === 0) return;

  if (table === "accounts") {
    db.transactions = db.transactions.filter((t) => !deletedIds.has(t.account_id));
    db.transactions.forEach((t) => {
      if (t.destination_account_id && deletedIds.has(t.destination_account_id)) {
        t.destination_account_id = null;
      }
    });
    db.recurring_schedules = db.recurring_schedules.filter((s) => !deletedIds.has(s.account_id));
    db.recurring_schedules.forEach((s) => {
      if (s.destination_account_id && deletedIds.has(s.destination_account_id)) {
        s.destination_account_id = null;
      }
    });
    db.savings_goals.forEach((g) => {
      if (g.linked_account_id && deletedIds.has(g.linked_account_id)) {
        g.linked_account_id = null;
      }
    });
  } else if (table === "savings_goals") {
    db.goal_contributions = db.goal_contributions.filter((c) => !deletedIds.has(c.goal_id));
  } else if (table === "categories") {
    db.budget_items = db.budget_items.filter((b) => !deletedIds.has(b.category_id));
    db.budget_cycles = db.budget_cycles.filter((b) => !deletedIds.has(b.category_id));
    db.transactions.forEach((t) => {
      if (t.category_id && deletedIds.has(t.category_id)) t.category_id = null;
    });
    db.recurring_schedules.forEach((s) => {
      if (s.category_id && deletedIds.has(s.category_id)) s.category_id = null;
    });
  } else if (table === "recurring_schedules") {
    db.transactions.forEach((t) => {
      if (t.recurring_schedule_id && deletedIds.has(t.recurring_schedule_id)) {
        t.recurring_schedule_id = null;
      }
    });
  }
}

// ============================================================================
// Main Query Executor
// ============================================================================

function formatSingleResult(
  rows: Row[],
  mode: "single" | "maybeSingle" | null | undefined
): LocalQueryResult {
  if (mode === "single") {
    if (rows.length === 0) {
      return {
        data: null,
        error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" },
      };
    }
    return { data: rows[0], error: null };
  }
  if (mode === "maybeSingle") {
    return { data: rows[0] ?? null, error: null };
  }
  return { data: rows, error: null };
}

export function executeLocalQuery(
  query: SerializedQuery,
  currentUserId: string | null,
  namespace?: string
): LocalQueryResult {
  const db = readLocalDb(namespace);
  const table = query.table;

  if (!Array.isArray(getTableRows(db, table))) {
    return { data: null, error: { message: `Unknown local table: ${table}`, code: "42P01" } };
  }

  const scopeMatches = (row: Row): boolean => {
    if (!currentUserId) return false;
    if (table === "profiles") return row.id === currentUserId;
    return row.user_id === currentUserId;
  };

  if (query.action === "select") {
    let rows = getTableRows(db, table).filter(scopeMatches);
    for (const f of query.filters) {
      rows = rows.filter((r) => matchesFilter(r, f));
    }
    rows = applyOrders(rows, query.orders);
    if (query.range) {
      const [from, to] = query.range;
      rows = rows.slice(from, to + 1);
    } else if (typeof query.limit === "number") {
      rows = rows.slice(0, query.limit);
    }

    const projected = rows.map((r) => projectRow(db, table, r, query.select || "*"));
    return formatSingleResult(projected, query.single);
  }

  const nowISO = new Date().toISOString();

  if (query.action === "insert" || query.action === "upsert") {
    const items = Array.isArray(query.payload)
      ? query.payload
      : query.payload
        ? [query.payload]
        : [];
    const tableRows = getTableRows(db, table);
    const inserted: Row[] = [];

    for (const item of items) {
      const prepared = applyRowDefaults(table, item, currentUserId, nowISO);

      if (query.action === "upsert") {
        const existingIdx = tableRows.findIndex((r) => r.id === prepared.id);
        if (existingIdx !== -1) {
          const merged = {
            ...tableRows[existingIdx],
            ...prepared,
            ...(TABLES_WITH_UPDATED_AT.has(table) ? { updated_at: nowISO } : {}),
          };
          tableRows[existingIdx] = merged;
          inserted.push(merged);
          continue;
        }
      }

      const violation = checkUniqueConstraints(db, table, prepared);
      if (violation) {
        return { data: null, error: violation };
      }

      tableRows.push(prepared);
      inserted.push(prepared);
    }

    writeLocalDb(db, namespace);

    if (query.select) {
      const projected = inserted.map((r) => projectRow(db, table, r, query.select!));
      return formatSingleResult(projected, query.single);
    }
    return formatSingleResult(inserted, query.single);
  }

  if (query.action === "update") {
    const patch = (query.payload && !Array.isArray(query.payload) ? query.payload : {}) as Row;
    const tableRows = getTableRows(db, table);
    const updated: Row[] = [];

    for (let i = 0; i < tableRows.length; i++) {
      const row = tableRows[i];
      if (!scopeMatches(row)) continue;
      if (!query.filters.every((f) => matchesFilter(row, f))) continue;

      const nextRow: Row = {
        ...row,
        ...patch,
        ...(TABLES_WITH_UPDATED_AT.has(table) ? { updated_at: nowISO } : {}),
      };

      const violation = checkUniqueConstraints(db, table, nextRow);
      if (violation) {
        return { data: null, error: violation };
      }

      tableRows[i] = nextRow;
      updated.push(nextRow);
    }

    writeLocalDb(db, namespace);

    if (query.select) {
      const projected = updated.map((r) => projectRow(db, table, r, query.select!));
      return formatSingleResult(projected, query.single);
    }
    return formatSingleResult(updated, query.single);
  }

  if (query.action === "delete") {
    const tableRows = getTableRows(db, table);
    const kept: Row[] = [];
    const deleted: Row[] = [];
    const deletedIds = new Set<string>();

    for (const row of tableRows) {
      const matches = scopeMatches(row) && query.filters.every((f) => matchesFilter(row, f));
      if (matches) {
        deleted.push(row);
        if (typeof row.id === "string") deletedIds.add(row.id);
      } else {
        kept.push(row);
      }
    }

    setTableRows(db, table, kept);
    applyDeleteCascades(db, table, deletedIds);
    writeLocalDb(db, namespace);

    if (query.select) {
      const projected = deleted.map((r) => projectRow(db, table, r, query.select!));
      return formatSingleResult(projected, query.single);
    }
    return formatSingleResult(deleted, query.single);
  }

  return { data: null, error: { message: `Unsupported action: ${query.action}` } };
}
