import { randomUUID } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";
import { db } from "./db";
import {
  hashPassword,
  verifyPassword,
  assertValidPassword,
  createSession,
  getSessionUser,
  deleteSession,
  deleteAllSessionsForUser,
  requireAuth,
  SESSION_COOKIE,
} from "./auth";

// Defaults to secure (HTTPS-only cookie). Only set COOKIE_SECURE=false if the
// reverse proxy in front of this app does NOT terminate TLS.
const COOKIE_SECURE = process.env.COOKIE_SECURE !== "false";
const COOKIE_OPTS = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: COOKIE_SECURE };

export const signup = createServerFn({ method: "POST" })
  .inputValidator((d: { email: string; password: string }) => d)
  .handler(async ({ data }) => {
    assertValidPassword(data.password);
    if (db.query("SELECT id FROM users WHERE email = ?").get(data.email)) {
      throw new Error("An account with that email already exists");
    }
    const id = randomUUID();
    const password_hash = await hashPassword(data.password);
    db.query("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").run(
      id,
      data.email,
      password_hash,
    );
    const { token, expiresAt } = createSession(id);
    setCookie(SESSION_COOKIE, token, { ...COOKIE_OPTS, expires: expiresAt });
    return { id, email: data.email };
  });

export const login = createServerFn({ method: "POST" })
  .inputValidator((d: { email: string; password: string }) => d)
  .handler(async ({ data }) => {
    const user = db
      .query("SELECT id, password_hash FROM users WHERE email = ?")
      .get(data.email) as { id: string; password_hash: string } | null;
    if (!user || !(await verifyPassword(data.password, user.password_hash))) {
      throw new Error("Invalid email or password");
    }
    const { token, expiresAt } = createSession(user.id);
    setCookie(SESSION_COOKIE, token, { ...COOKIE_OPTS, expires: expiresAt });
    return { id: user.id, email: data.email };
  });

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  const token = getCookie(SESSION_COOKIE);
  if (token) deleteSession(token);
  deleteCookie(SESSION_COOKIE);
  return { ok: true };
});

export const me = createServerFn({ method: "GET" }).handler(async () => {
  return getSessionUser(getCookie(SESSION_COOKIE));
});

export const changePassword = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d: { password: string }) => d)
  .handler(async ({ data, context }) => {
    assertValidPassword(data.password);
    const password_hash = await hashPassword(data.password);
    db.query("UPDATE users SET password_hash = ? WHERE id = ?").run(password_hash, context.userId);
    deleteAllSessionsForUser(context.userId);
    const { token, expiresAt } = createSession(context.userId);
    setCookie(SESSION_COOKIE, token, { ...COOKIE_OPTS, expires: expiresAt });
    return { ok: true };
  });
