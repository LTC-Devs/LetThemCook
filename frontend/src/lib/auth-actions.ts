"use server";

import { revalidatePath } from "next/cache";
import { clearAuthCookies, getAuthToken, setAuthCookies } from "./auth";
import { DjangoApiError, fetchDjango } from "./django";

export interface AuthActionResult {
  ok: boolean;
  error?: string;
}

function translateAuthError(err: unknown, fallback: string): string {
  if (!(err instanceof DjangoApiError)) {
    return fallback;
  }

  const data = err.data;
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;

    if (record.error === "invalid_credentials") {
      return "Nieprawidłowy adres e-mail lub hasło.";
    }

    const emailErrors = Array.isArray(record.email) ? record.email.map(String) : [];
    const passwordErrors = Array.isArray(record.password)
      ? record.password.map(String)
      : [];

    const translated: string[] = [];

    for (const msg of emailErrors) {
      const lower = msg.toLowerCase();
      if (lower.includes("already exists")) {
        translated.push("Konto z tym adresem e-mail już istnieje.");
      } else if (lower.includes("valid email")) {
        translated.push("Podaj poprawny adres e-mail.");
      } else {
        translated.push(msg);
      }
    }

    for (const msg of passwordErrors) {
      const lower = msg.toLowerCase();
      if (lower.includes("too short")) {
        translated.push("Hasło jest za krótkie (minimum 8 znaków).");
      } else if (lower.includes("too common")) {
        translated.push("Hasło jest zbyt popularne. Wybierz trudniejsze.");
      } else if (lower.includes("entirely numeric")) {
        translated.push("Hasło nie może składać się wyłącznie z cyfr.");
      } else if (lower.includes("too similar")) {
        translated.push("Hasło jest zbyt podobne do adresu e-mail.");
      } else {
        translated.push(msg);
      }
    }

    if (translated.length > 0) {
      return translated.join(" ");
    }
  }

  return err.message || fallback;
}

export async function loginAction(
  email: string,
  password: string
): Promise<AuthActionResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, error: "Podaj adres e-mail i hasło." };
  }

  try {
    const data = await fetchDjango<{ token: string }>("/api/auth/login/", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({ email: cleanEmail, password }),
    });

    await setAuthCookies(data.token, cleanEmail);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: translateAuthError(err, "Nie udało się zalogować. Spróbuj ponownie."),
    };
  }
}

export async function registerAction(
  email: string,
  password: string
): Promise<AuthActionResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, error: "Podaj adres e-mail i hasło." };
  }

  try {
    const data = await fetchDjango<{ id: number; email: string; token: string }>(
      "/api/auth/register/",
      {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email: cleanEmail, password }),
      }
    );

    await setAuthCookies(data.token, data.email || cleanEmail);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: translateAuthError(err, "Nie udało się utworzyć konta. Spróbuj ponownie."),
    };
  }
}

export async function logoutAction(): Promise<{ ok: boolean }> {
  const token = await getAuthToken();

  if (token) {
    try {
      await fetchDjango<null>("/api/auth/logout/", {
        method: "POST",
        redirectOn401: false,
      });
    } catch {
      // Clear local session even if token was already invalidated server-side
    }
  }

  await clearAuthCookies();
  revalidatePath("/", "layout");
  return { ok: true };
}