import type {
  LocalQueryResult,
  LocalTableName,
  QueryFilter,
  QueryOrder,
  SerializedQuery,
} from "./types";

export type QueryExecutor = (query: SerializedQuery) => Promise<LocalQueryResult>;

/**
 * Fluent Supabase PostgREST-compatible query builder usable in both
 * Server Components and Browser Client Components.
 */
export class LocalQueryBuilder implements PromiseLike<LocalQueryResult> {
  private query: SerializedQuery;
  private executor: QueryExecutor;

  constructor(table: LocalTableName, executor: QueryExecutor) {
    this.executor = executor;
    this.query = {
      table,
      action: "select",
      select: "*",
      payload: null,
      filters: [],
      orders: [],
      limit: null,
      range: null,
      single: null,
    };
  }

  select(columns = "*"): this {
    if (this.query.action === "select") {
      this.query.select = columns;
    } else {
      // Returning clause after insert/update/delete/upsert
      this.query.select = columns;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]): this {
    this.query.action = "insert";
    this.query.payload = values;
    this.query.select = null;
    return this;
  }

  upsert(values: Record<string, unknown> | Record<string, unknown>[]): this {
    this.query.action = "upsert";
    this.query.payload = values;
    this.query.select = null;
    return this;
  }

  update(values: Record<string, unknown>): this {
    this.query.action = "update";
    this.query.payload = values;
    this.query.select = null;
    return this;
  }

  delete(): this {
    this.query.action = "delete";
    this.query.select = null;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.query.filters.push({ op: "eq", column, value });
    return this;
  }

  neq(column: string, value: unknown): this {
    this.query.filters.push({ op: "neq", column, value });
    return this;
  }

  gt(column: string, value: unknown): this {
    this.query.filters.push({ op: "gt", column, value });
    return this;
  }

  gte(column: string, value: unknown): this {
    this.query.filters.push({ op: "gte", column, value });
    return this;
  }

  lt(column: string, value: unknown): this {
    this.query.filters.push({ op: "lt", column, value });
    return this;
  }

  lte(column: string, value: unknown): this {
    this.query.filters.push({ op: "lte", column, value });
    return this;
  }

  is(column: string, value: unknown): this {
    this.query.filters.push({ op: "is", column, value });
    return this;
  }

  ilike(column: string, pattern: string): this {
    this.query.filters.push({ op: "ilike", column, value: pattern });
    return this;
  }

  like(column: string, pattern: string): this {
    this.query.filters.push({ op: "like", column, value: pattern });
    return this;
  }

  in(column: string, values: unknown[]): this {
    this.query.filters.push({ op: "in", column, values });
    return this;
  }

  not(column: string, operator: string, value: unknown): this {
    const filter: QueryFilter = { op: "not", column, operator, value };
    this.query.filters.push(filter);
    return this;
  }

  or(expression: string): this {
    this.query.filters.push({ op: "or", expression });
    return this;
  }

  order(
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean }
  ): this {
    const ord: QueryOrder = {
      column,
      ascending: options?.ascending ?? true,
      nullsFirst: options?.nullsFirst,
    };
    this.query.orders.push(ord);
    return this;
  }

  limit(count: number): this {
    this.query.limit = count;
    return this;
  }

  range(from: number, to: number): this {
    this.query.range = [from, to];
    return this;
  }

  single(): this {
    this.query.single = "single";
    return this;
  }

  maybeSingle(): this {
    this.query.single = "maybeSingle";
    return this;
  }

  private execute(): Promise<LocalQueryResult> {
    return this.executor(this.query);
  }

  then<TResult1 = LocalQueryResult, TResult2 = never>(
    onfulfilled?: ((value: LocalQueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}
