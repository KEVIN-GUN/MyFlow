export type ThemeMode = "light" | "dark" | "system";

export type AccountType =
  | "cash"
  | "bank"
  | "ewallet"
  | "credit_card"
  | "savings"
  | "investment";

export type TransactionType =
  | "expense"
  | "income"
  | "transfer"
  | "balance_adjustment";

export type CategoryFlowType = "expense" | "income";

export type RecurringFrequency = "daily" | "weekly" | "monthly" | "yearly";

export type GoalStatus = "active" | "achieved" | "archived";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  is_approved: boolean;
  theme: ThemeMode;
  budget_start_day: number;
  hide_balance: boolean;
  created_at: string;
  updated_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  initial_balance: number;
  current_balance: number;
  is_archived: boolean;
  include_in_net_worth: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  flow_type: CategoryFlowType;
  icon: string;
  color: string;
  is_default: boolean;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  transaction_date: string;
  amount: number;
  account_id: string;
  destination_account_id: string | null;
  category_id: string | null;
  merchant: string | null;
  notes: string | null;
  receipt_path: string | null;
  source: "manual" | "import" | "recurring";
  recurring_schedule_id: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  account?: Account | null;
  destination_account?: Account | null;
  category?: Category | null;
}

export interface RecurringSchedule {
  id: string;
  user_id: string;
  name: string;
  transaction_type: "expense" | "income" | "transfer";
  amount: number;
  account_id: string;
  destination_account_id: string | null;
  category_id: string | null;
  frequency: RecurringFrequency;
  interval_count: number;
  start_date: string;
  end_date: string | null;
  next_due_date: string;
  auto_create: boolean;
  is_active: boolean;
  merchant: string | null;
  notes: string | null;
  last_generated_at: string | null;
  created_at: string;
  updated_at: string;
  account?: Account | null;
  destination_account?: Account | null;
  category?: Category | null;
}

export interface BudgetItem {
  id: string;
  user_id: string;
  category_id: string;
  cycle_month: string;
  limit_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  category?: Category | null;
}

export interface BudgetCycle {
  id: string;
  user_id: string;
  category_id: string;
  start_date: string;
  end_date: string;
  limit_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  category?: Category | null;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  linked_account_id: string | null;
  icon: string;
  status: GoalStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  linked_account?: Account | null;
}

export interface GoalContribution {
  id: string;
  user_id: string;
  goal_id: string;
  amount: number;
  contributed_at: string;
  notes: string | null;
  created_at: string;
}
