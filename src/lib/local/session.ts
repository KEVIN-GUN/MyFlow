import {
  DEMO_USER_EMAIL,
  DEMO_USER_ID,
  LOCAL_SIGNED_OUT_VALUE,
} from "./config";

/**
 * Edge-safe session cookie encoding/decoding for Local Mode.
 * Uses UTF-8 safe base64url without Node-only Buffer dependency.
 */
export interface LocalSessionCookie {
  userId: string;
  email: string;
  isApproved: boolean;
}

export type ParsedLocalSession =
  | { state: "implicit_demo"; session: LocalSessionCookie }
  | { state: "signed_out"; session: null }
  | { state: "authenticated"; session: LocalSessionCookie };

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeLocalSessionCookie(session: LocalSessionCookie): string {
  return toBase64Url(JSON.stringify(session));
}

export function parseLocalSessionCookie(rawValue: string | undefined | null): ParsedLocalSession {
  if (!rawValue) {
    return {
      state: "implicit_demo",
      session: {
        userId: DEMO_USER_ID,
        email: DEMO_USER_EMAIL,
        isApproved: true,
      },
    };
  }

  if (rawValue === LOCAL_SIGNED_OUT_VALUE) {
    return { state: "signed_out", session: null };
  }

  try {
    const parsed = JSON.parse(fromBase64Url(rawValue)) as Partial<LocalSessionCookie>;
    if (typeof parsed.userId === "string" && typeof parsed.email === "string") {
      return {
        state: "authenticated",
        session: {
          userId: parsed.userId,
          email: parsed.email,
          isApproved: Boolean(parsed.isApproved),
        },
      };
    }
  } catch {
    // Corrupted cookie falls back to implicit demo in local mode
  }

  return {
    state: "implicit_demo",
    session: {
      userId: DEMO_USER_ID,
      email: DEMO_USER_EMAIL,
      isApproved: true,
    },
  };
}
