"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import {
  getSession,
  passwordHash,
  stampSignIn,
  type Role,
} from "@/lib/session";
import { safeNextPath } from "@/lib/safe-redirect";
import { getRequestOrigin } from "@/lib/request-origin";

export interface LoginState {
  error?: string;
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

  const authorHash = passwordHash("author");
  const readerHash = passwordHash("reader");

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
    return { error: "That password didn't work. Double check it!" };
  }

  const session = await getSession();
  await stampSignIn(session, role);
  await session.save();

  const origin = await getRequestOrigin();
  redirect(safeNextPath(typeof next === "string" ? next : null, origin));
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
