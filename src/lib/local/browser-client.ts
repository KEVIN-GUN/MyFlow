import { clearBrowserDemoCookies } from "./config";
import { LocalQueryBuilder } from "./query-builder";
import type { LocalQueryError, LocalQueryResult, LocalTableName, SerializedQuery, SupabaseLikeUser } from "./types";

async function postLocalDb<T = unknown>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/local/db", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return json as T;
}

/**
 * Browser-side Supabase-compatible client that persists all queries, auth state,
 * and receipt images via `/api/local/db` and `/api/local/receipts`.
 */
export function createLocalBrowserClient() {
  return {
    from(table: string) {
      return new LocalQueryBuilder(table as LocalTableName, async (query: SerializedQuery) => {
        try {
          return await postLocalDb<LocalQueryResult>({ kind: "query", query });
        } catch (err) {
          return {
            data: null,
            error: {
              message: err instanceof Error ? err.message : "Gagal menghubungi database lokal.",
            },
          };
        }
      });
    },

    auth: {
      async getUser(): Promise<{ data: { user: SupabaseLikeUser | null }; error: LocalQueryError | null }> {
        const res = await postLocalDb<{ user: SupabaseLikeUser | null; error?: LocalQueryError | null }>({
          kind: "auth",
          action: "getUser",
        });
        return { data: { user: res.user ?? null }, error: res.error ?? null };
      },

      async getSession() {
        const { data, error } = await this.getUser();
        return {
          data: {
            session: data.user
              ? { access_token: "local-session-token", token_type: "bearer", user: data.user }
              : null,
          },
          error,
        };
      },

      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const res = await postLocalDb<{
          user: SupabaseLikeUser | null;
          error: LocalQueryError | null;
        }>({
          kind: "auth",
          action: "signInWithPassword",
          email,
          password,
        });
        return {
          data: {
            user: res.user ?? null,
            session: res.user ? { access_token: "local-session-token", user: res.user } : null,
          },
          error: res.error ?? null,
        };
      },

      async signUp({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: { full_name?: string } };
      }) {
        const res = await postLocalDb<{
          user: SupabaseLikeUser | null;
          error: LocalQueryError | null;
        }>({
          kind: "auth",
          action: "signUp",
          email,
          password,
          fullName: options?.data?.full_name,
        });
        return {
          data: {
            user: res.user ?? null,
            session: res.user ? { access_token: "local-session-token", user: res.user } : null,
          },
          error: res.error ?? null,
        };
      },

      async signInWithOAuth(_params: { provider: string; options?: Record<string, unknown> }) {
        return {
          data: { provider: _params.provider, url: null },
          error: {
            message:
              "Login Google memerlukan koneksi Supabase. Di Mode Lokal, gunakan tombol 'Masuk Akun Demo Lokal' atau email & kata sandi.",
          },
        };
      },

      async signOut() {
        await postLocalDb({ kind: "auth", action: "signOut" });
        clearBrowserDemoCookies();
        return { error: null };
      },
    },

    storage: {
      from(_bucket: string) {
        return {
          async upload(filePath: string, file: File | Blob, _options?: { upsert?: boolean }) {
            try {
              const fd = new FormData();
              fd.append("path", filePath);
              fd.append("file", file);
              const res = await fetch("/api/local/receipts", {
                method: "POST",
                credentials: "same-origin",
                body: fd,
              });
              const json = await res.json();
              if (!res.ok) {
                return { data: null, error: { message: json.error || "Gagal unggah struk." } };
              }
              return { data: { path: json.path as string }, error: null };
            } catch (err) {
              return {
                data: null,
                error: { message: err instanceof Error ? err.message : "Gagal unggah struk." },
              };
            }
          },

          async createSignedUrl(filePath: string, _expiresIn: number) {
            const url = `/api/local/receipts?path=${encodeURIComponent(filePath)}`;
            return { data: { signedUrl: url }, error: null };
          },

          async remove(paths: string[]) {
            try {
              const res = await fetch("/api/local/receipts", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ paths }),
              });
              if (!res.ok) {
                const json = await res.json().catch(() => ({}));
                return { data: null, error: { message: json.error || "Gagal hapus struk." } };
              }
              return { data: paths.map((name) => ({ name })), error: null };
            } catch (err) {
              return {
                data: null,
                error: { message: err instanceof Error ? err.message : "Gagal hapus struk." },
              };
            }
          },
        };
      },
    },
  };
}

/**
 * Local-Mode-only helper: signs directly into the seeded approved demo user.
 */
export async function signInLocalDemoAccount(): Promise<{
  user: SupabaseLikeUser | null;
  error: LocalQueryError | null;
}> {
  return await postLocalDb<{ user: SupabaseLikeUser | null; error: LocalQueryError | null }>({
    kind: "auth",
    action: "signInDemo",
  });
}

/**
 * Local-Mode-only helper: approves the currently pending local user immediately.
 */
export async function approveCurrentLocalAccount(): Promise<{
  approved: boolean;
  error: LocalQueryError | null;
}> {
  return await postLocalDb<{ approved: boolean; error: LocalQueryError | null }>({
    kind: "auth",
    action: "approveCurrentUser",
  });
}
