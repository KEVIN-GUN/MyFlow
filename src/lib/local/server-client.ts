import fs from "node:fs";
import path from "node:path";
import { LOCAL_SESSION_COOKIE } from "./config";
import {
  localSignInWithPassword,
  localSignUp,
  resolveLocalUserFromCookie,
} from "./auth-engine";
import { LocalQueryBuilder } from "./query-builder";
import { executeLocalQuery } from "./query-engine";
import { resolveSafeReceiptPath } from "./store";
import type { LocalTableName, SerializedQuery } from "./types";

interface CookieReader {
  get(name: string): { value: string } | undefined;
}

/**
 * Server-side Supabase-compatible client backed directly by `.local-data/myflow-db.json`
 * and `.local-data/receipts/`.
 */
export function createLocalServerClient(cookieReader: CookieReader) {
  const getCookieVal = () => cookieReader.get(LOCAL_SESSION_COOKIE)?.value;

  const getCurrentUserId = (): string | null => {
    const { user } = resolveLocalUserFromCookie(getCookieVal());
    return user?.id ?? null;
  };

  return {
    from(table: string) {
      return new LocalQueryBuilder(table as LocalTableName, async (query: SerializedQuery) => {
        return executeLocalQuery(query, getCurrentUserId());
      });
    },

    auth: {
      async getUser() {
        const { user } = resolveLocalUserFromCookie(getCookieVal());
        return { data: { user }, error: null };
      },

      async getSession() {
        const { user } = resolveLocalUserFromCookie(getCookieVal());
        return {
          data: {
            session: user
              ? {
                  access_token: "local-session-token",
                  token_type: "bearer",
                  user,
                }
              : null,
          },
          error: null,
        };
      },

      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const res = localSignInWithPassword(email, password);
        return {
          data: {
            user: res.user,
            session: res.user ? { access_token: "local-session-token", user: res.user } : null,
          },
          error: res.error,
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
        const res = localSignUp(email, password, options?.data?.full_name);
        return {
          data: {
            user: res.user,
            session: res.user ? { access_token: "local-session-token", user: res.user } : null,
          },
          error: res.error,
        };
      },

      async signOut() {
        return { error: null };
      },

      async exchangeCodeForSession(_code: string) {
        const { user } = resolveLocalUserFromCookie(getCookieVal());
        return {
          data: {
            user,
            session: user ? { access_token: "local-session-token", user } : null,
          },
          error: user ? null : { message: "OAuth tidak tersedia pada Mode Lokal." },
        };
      },
    },

    storage: {
      from(_bucket: string) {
        return {
          async upload(filePath: string, fileBody: Blob | ArrayBuffer | Buffer) {
            const safeTarget = resolveSafeReceiptPath(filePath);
            if (!safeTarget) {
              return { data: null, error: { message: "Path file struk tidak valid." } };
            }
            fs.mkdirSync(path.dirname(safeTarget), { recursive: true });
            let buf: Buffer;
            if (Buffer.isBuffer(fileBody)) {
              buf = fileBody;
            } else if (fileBody instanceof ArrayBuffer) {
              buf = Buffer.from(fileBody);
            } else {
              buf = Buffer.from(await fileBody.arrayBuffer());
            }
            fs.writeFileSync(safeTarget, buf);
            return { data: { path: filePath }, error: null };
          },

          async createSignedUrl(filePath: string, _expiresIn: number) {
            const safeTarget = resolveSafeReceiptPath(filePath);
            if (!safeTarget || !fs.existsSync(safeTarget)) {
              return { data: null, error: { message: "Foto struk tidak ditemukan." } };
            }
            return {
              data: {
                signedUrl: `/api/local/receipts?path=${encodeURIComponent(filePath)}`,
              },
              error: null,
            };
          },

          async remove(paths: string[]) {
            for (const p of paths) {
              const safeTarget = resolveSafeReceiptPath(p);
              if (safeTarget && fs.existsSync(safeTarget)) {
                fs.unlinkSync(safeTarget);
              }
            }
            return { data: paths.map((name) => ({ name })), error: null };
          },
        };
      },
    },
  };
}
