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

export type LocalTableName =
  | "profiles"
  | "accounts"
  | "categories"
  | "recurring_schedules"
  | "transactions"
  | "budget_items"
  | "budget_cycles"
  | "savings_goals"
  | "goal_contributions";

export interface LocalAuthUser {
  id: string;
  email: string;
  password_hash: string;
  full_name: string | null;
  created_at: string;
}

export interface LocalDatabaseSchema {
  version: number;
  seeded_at: string;
  auth_users: LocalAuthUser[];
  profiles: Profile[];
  accounts: Account[];
  categories: Category[];
  recurring_schedules: RecurringSchedule[];
  transactions: Transaction[];
  budget_items: BudgetItem[];
  budget_cycles: BudgetCycle[];
  savings_goals: SavingsGoal[];
  goal_contributions: GoalContribution[];
}

export type QueryFilter =
  | { op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "is" | "ilike" | "like"; column: string; value: unknown }
  | { op: "in"; column: string; values: unknown[] }
  | { op: "not"; column: string; operator: string; value: unknown }
  | { op: "or"; expression: string };

export interface QueryOrder {
  column: string;
  ascending: boolean;
  nullsFirst?: boolean;
}

export interface SerializedQuery {
  table: LocalTableName;
  action: "select" | "insert" | "update" | "delete" | "upsert";
  select?: string | null;
  payload?: Record<string, unknown> | Record<string, unknown>[] | null;
  filters: QueryFilter[];
  orders: QueryOrder[];
  limit?: number | null;
  range?: [number, number] | null;
  single?: "single" | "maybeSingle" | null;
}

export interface LocalQueryError {
  message: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

export interface LocalQueryResult<T = unknown> {
  data: T | null;
  error: LocalQueryError | null;
  count?: number | null;
}

export interface SupabaseLikeUser {
  id: string;
  email: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  aud: string;
  created_at: string;
}
