import { cookies } from "next/headers";
import type { UserSession } from "./types";

export const AUTH_TOKEN_COOKIE = "ltc_token";
export const AUTH_EMAIL_COOKIE = "ltc_email";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  };
}

export async function getAuthToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_TOKEN_COOKIE)?.value ?? null;
}

export async function getAuthEmail(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_EMAIL_COOKIE)?.value ?? null;
}

export async function setAuthCookies(token: string, email: string): Promise<void> {
  const cookieStore = await cookies();
  const opts = cookieOptions();
  cookieStore.set(AUTH_TOKEN_COOKIE, token, opts);
  cookieStore.set(AUTH_EMAIL_COOKIE, email.trim().toLowerCase(), opts);
}

export async function clearAuthCookies(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_TOKEN_COOKIE);
  cookieStore.delete(AUTH_EMAIL_COOKIE);
}

function capitalize(value: string): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export function buildUserSessionFromEmail(email: string | null): UserSession {
  const cleanEmail = (email || "").trim();
  const localPart = cleanEmail.split("@")[0] || "Użytkownik";
  const segments = localPart.split(/[._-]+/).filter(Boolean);

  return {
    id: 0,
    first_name: capitalize(segments[0] || "Użytkownik"),
    last_name: segments.slice(1).map(capitalize).join(" "),
    email: cleanEmail,
  };
}