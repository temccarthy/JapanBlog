"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, type Role } from "@/lib/session";
import { safeNextPath } from "@/lib/safe-redirect";

export interface LoginState {
  error?: string;
}

async function requestOrigin(): Promise<string> {
  // Vercel sets these at build/runtime — never client-controlled — so they
  // take priority over request headers. x-forwarded-host/host ultimately
  // come from the connecting client and would let a spoofed Host header
  // (e.g. behind a misconfigured proxy) forge the origin safeNextPath
  // trusts for its open-redirect check, defeating the whole guard.
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercelHost) {
    return `https://${vercelHost}`;
  }

  // No Vercel env means local dev — there's no untrusted proxy in front of
  // localhost, so the request's own Host header is safe to trust here.
  const headersList = await headers();
  const host = headersList.get("host") ?? "localhost:3000";
  const proto = headersList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function login(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const password = formData.get("password");
  const next = formData.get("next");

  if (typeof password !== "string" || password.length === 0) {
    return { error: "Password is required." };
  }

  const authorHash = process.env.AUTHOR_PASSWORD_HASH;
  const readerHash = process.env.READER_PASSWORD_HASH;
  if (!authorHash || !readerHash) {
    throw new Error(
      "AUTHOR_PASSWORD_HASH / READER_PASSWORD_HASH not set — see .env.example.",
    );
  }

  // Compare against both hashes unconditionally (never short-circuit) so a
  // response-time difference can't leak which password matched.
  const [isAuthor, isReader] = await Promise.all([
    bcrypt.compare(password, authorHash),
    bcrypt.compare(password, readerHash),
  ]);

  let role: Role | null = null;
  if (isAuthor) role = "author";
  else if (isReader) role = "reader";

  if (!role) {
    return { error: "Incorrect password." };
  }

  const session = await getSession();
  session.role = role;
  await session.save();

  const origin = await requestOrigin();
  redirect(safeNextPath(typeof next === "string" ? next : null, origin));
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
