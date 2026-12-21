import { randomUUID } from "node:crypto";
import { DEMO_USER_ID } from "./config";
import { parseLocalSessionCookie, type LocalSessionCookie } from "./session";
import { createDefaultCategoriesForUser } from "./seed";
import { hashPassword, readLocalDb, verifyPassword, writeLocalDb } from "./store";
import type { LocalAuthUser, LocalQueryError, SupabaseLikeUser } from "./types";
import type { Profile } from "@/types/database";

function toSupabaseUser(authUser: LocalAuthUser, profile?: Profile): SupabaseLikeUser {
  return {
    id: authUser.id,
    email: authUser.email,
    app_metadata: { provider: "local", providers: ["local"] },
    user_metadata: {
      full_name: profile?.full_name ?? authUser.full_name ?? authUser.email.split("@")[0],
    },
    aud: "authenticated",
    created_at: authUser.created_at,
  };
}

export function resolveLocalUserFromCookie(
  rawCookie: string | undefined | null,
  namespace?: string
): {
  user: SupabaseLikeUser | null;
  profile: Profile | null;
} {
  const parsed = parseLocalSessionCookie(rawCookie);
  if (parsed.state === "signed_out" || !parsed.session) {
    return { user: null, profile: null };
  }

  const db = readLocalDb(namespace);
  const authUser = db.auth_users.find((u) => u.id === parsed.session.userId);
  const profile = db.profiles.find((p) => p.id === parsed.session.userId) ?? null;

  if (!authUser || !profile) {
    if (parsed.state === "implicit_demo") {
      const demoAuth = db.auth_users.find((u) => u.id === DEMO_USER_ID);
      const demoProfile = db.profiles.find((p) => p.id === DEMO_USER_ID) ?? null;
      if (demoAuth && demoProfile) {
        return { user: toSupabaseUser(demoAuth, demoProfile), profile: demoProfile };
      }
    }
    return { user: null, profile: null };
  }

  return { user: toSupabaseUser(authUser, profile), profile };
}

export function localSignInWithPassword(
  email: string,
  password: string
): {
  user: SupabaseLikeUser | null;
  sessionCookie: LocalSessionCookie | null;
  error: LocalQueryError | null;
} {
  const normalized = email.trim().toLowerCase();
  const db = readLocalDb();
  const authUser = db.auth_users.find((u) => u.email.toLowerCase() === normalized);

  if (!authUser || !verifyPassword(password, authUser.password_hash)) {
    return {
      user: null,
      sessionCookie: null,
      error: { message: "Email atau kata sandi salah." },
    };
  }

  const profile = db.profiles.find((p) => p.id === authUser.id);
  const isApproved = profile?.is_approved === true;

  return {
    user: toSupabaseUser(authUser, profile),
    sessionCookie: {
      userId: authUser.id,
      email: authUser.email,
      isApproved,
    },
    error: null,
  };
}

export function localSignInDemo(namespace?: string): {
  user: SupabaseLikeUser | null;
  sessionCookie: LocalSessionCookie | null;
  error: LocalQueryError | null;
} {
  const db = readLocalDb(namespace);
  const demoAuth = db.auth_users.find((u) => u.id === DEMO_USER_ID);
  const demoProfile = db.profiles.find((p) => p.id === DEMO_USER_ID);

  if (!demoAuth || !demoProfile) {
    return {
      user: null,
      sessionCookie: null,
      error: { message: "Akun demo lokal tidak tersedia." },
    };
  }

  return {
    user: toSupabaseUser(demoAuth, demoProfile),
    sessionCookie: {
      userId: demoAuth.id,
      email: demoAuth.email,
      isApproved: demoProfile.is_approved === true,
    },
    error: null,
  };
}

export function localSignUp(
  email: string,
  password: string,
  fullName?: string
): {
  user: SupabaseLikeUser | null;
  sessionCookie: LocalSessionCookie | null;
  error: LocalQueryError | null;
} {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes("@")) {
    return {
      user: null,
      sessionCookie: null,
      error: { message: "Masukkan alamat email yang valid." },
    };
  }
  if (!password || password.length < 6) {
    return {
      user: null,
      sessionCookie: null,
      error: { message: "Kata sandi minimal 6 karakter." },
    };
  }

  const db = readLocalDb();
  const exists = db.auth_users.some((u) => u.email.toLowerCase() === normalized);
  if (exists) {
    return {
      user: null,
      sessionCookie: null,
      error: { message: "Email sudah terdaftar. Silakan masuk dengan akun tersebut." },
    };
  }

  const nowISO = new Date().toISOString();
  const userId = randomUUID();
  const cleanName = fullName?.trim() || normalized.split("@")[0];

  const authUser: LocalAuthUser = {
    id: userId,
    email: normalized,
    password_hash: hashPassword(password),
    full_name: cleanName,
    created_at: nowISO,
  };

  const profile: Profile = {
    id: userId,
    email: normalized,
    full_name: cleanName,
    is_approved: false,
    theme: "system",
    budget_start_day: 1,
    hide_balance: false,
    created_at: nowISO,
    updated_at: nowISO,
  };

  const defaultCats = createDefaultCategoriesForUser(userId, nowISO);

  db.auth_users.push(authUser);
  db.profiles.push(profile);
  db.categories.push(...defaultCats);
  writeLocalDb(db);

  return {
    user: toSupabaseUser(authUser, profile),
    sessionCookie: {
      userId,
      email: normalized,
      isApproved: false,
    },
    error: null,
  };
}

export function localApproveUser(userId: string): {
  profile: Profile | null;
  sessionCookie: LocalSessionCookie | null;
  error: LocalQueryError | null;
} {
  const db = readLocalDb();
  const profile = db.profiles.find((p) => p.id === userId);
  if (!profile) {
    return {
      profile: null,
      sessionCookie: null,
      error: { message: "Profil pengguna lokal tidak ditemukan." },
    };
  }

  profile.is_approved = true;
  profile.updated_at = new Date().toISOString();
  writeLocalDb(db);

  return {
    profile,
    sessionCookie: {
      userId: profile.id,
      email: profile.email,
      isApproved: true,
    },
    error: null,
  };
}
