import fs from "node:fs";
import path from "node:path";
import { LOCAL_SESSION_COOKIE } from "./config";
import {
  localSignInDemo,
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

interface LocalServerClientOptions {
  forceDemo?: boolean;
  namespace?: string;
}

/**
 * Server-side Supabase-compatible client backed by `.local-data/myflow-db.json`
 * (in Local Mode) or `/tmp/myflow-demo-data/<namespace>/` (in Production Demo Mode).
 */
export function createLocalServerClient(
  cookieReader: CookieReader,
  options?: LocalServerClientOptions
) {
  const forceDemo = options?.forceDemo === true;
  const namespace = options?.namespace;
  const getCookieVal = () => cookieReader.get(LOCAL_SESSION_COOKIE)?.value;

  const resolveUser = () => {
    if (forceDemo) {
      return localSignInDemo(namespace).user;
    }
    return resolveLocalUserFromCookie(getCookieVal(), namespace).user;
  };

  return {
    from(table: string) {
      return new LocalQueryBuilder(table as LocalTableName, async (query: SerializedQuery) => {
        const user = resolveUser();
        return executeLocalQuery(query, user?.id ?? null, namespace);
      });
    },

    auth: {
      async getUser() {
        const user = resolveUser();
        return { data: { user }, error: null };
      },

      async getSession() {
        const user = resolveUser();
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
        options: signUpOptions,
      }: {
        email: string;
        password: string;
        options?: { data?: { full_name?: string } };
      }) {
        const res = localSignUp(email, password, signUpOptions?.data?.full_name);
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
        const user = resolveUser();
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
            const safeTarget = resolveSafeReceiptPath(filePath, namespace);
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
            const safeTarget = resolveSafeReceiptPath(filePath, namespace);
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
              const safeTarget = resolveSafeReceiptPath(p, namespace);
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
