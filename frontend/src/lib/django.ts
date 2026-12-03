import { redirect } from "next/navigation";
import { getAuthToken } from "./auth";

const DJANGO_BASE_URL = (
  process.env.DJANGO_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://backend:8000"
).replace(/\/+$/, "");

export class DjangoApiError extends Error {
  status: number;
  data?: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "DjangoApiError";
    this.status = status;
    this.data = data;
  }
}

export interface FetchDjangoOptions extends RequestInit {
  skipAuth?: boolean;
  redirectOn401?: boolean;
}

function extractErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const record = data as Record<string, unknown>;

  if (typeof record.detail === "string") return record.detail;
  if (typeof record.error === "string") return record.error;

  const messages: string[] = [];
  for (const value of Object.values(record)) {
    if (typeof value === "string") {
      messages.push(value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === "string") messages.push(item);
      }
    }
  }
  return messages.length > 0 ? messages.join(" ") : fallback;
}

export async function fetchDjango<T>(
  path: string,
  options: FetchDjangoOptions = {}
): Promise<T> {
  const { skipAuth = false, redirectOn401, headers: customHeaders, ...rest } = options;
  const method = (rest.method || "GET").toUpperCase();
  const shouldRedirectOn401 = redirectOn401 ?? (!skipAuth && method === "GET");

  const headers = new Headers(customHeaders);
  headers.set("Accept", "application/json");
  if (rest.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const token = await getAuthToken();
    if (token) {
      headers.set("Authorization", `Token ${token}`);
    } else if (shouldRedirectOn401) {
      redirect("/login");
    }
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${DJANGO_BASE_URL}${normalizedPath}`, {
    ...rest,
    headers,
    cache: "no-store",
  });

  if (response.status === 401 && shouldRedirectOn401) {
    redirect("/auth/clear");
  }

  if (response.status === 204) {
    return null as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!response.ok) {
    const message = extractErrorMessage(parsed, `Błąd serwera (${response.status}).`);
    throw new DjangoApiError(response.status, message, parsed);
  }

  return parsed as T;
}