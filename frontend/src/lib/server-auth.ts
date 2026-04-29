import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AuthUser } from "../components/auth/AuthProvider";

function isLocalDevHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

async function resolveRequestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");

  if (!host) {
    return "http://localhost:3000";
  }

  return `${protocol}://${host}`;
}

async function resolveServerApiBase(): Promise<string> {
  const configuredBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
  const frontendOrigin = new URL(await resolveRequestOrigin());
  const normalizedBase = new URL(configuredBase);

  if (isLocalDevHost(normalizedBase.hostname) && isLocalDevHost(frontendOrigin.hostname)) {
    normalizedBase.hostname = frontendOrigin.hostname;
  }

  return normalizedBase.toString().replace(/\/$/, "");
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const frontendOrigin = await resolveRequestOrigin();
  const cookieHeader = (await cookies())
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");

  if (!cookieHeader) {
    return null;
  }

  const response = await fetch(`${await resolveServerApiBase()}/api/me`, {
    headers: {
      Accept: "application/json",
      Cookie: cookieHeader,
      Origin: frontendOrigin,
      Referer: `${frontendOrigin}/`,
      "X-Requested-With": "XMLHttpRequest",
    },
    cache: "no-store",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch current user: ${response.status}`);
  }

  const json = (await response.json()) as { data?: AuthUser };

  return json.data ?? null;
}

export async function requireCurrentUser(): Promise<AuthUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}
