import { randomBytes } from "node:crypto";
import { createMiddleware } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { db } from "./db";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const MIN_PASSWORD_LENGTH = 8;
export const SESSION_COOKIE = "session";

// Bun.password.hash() with no options defaults to argon2id but with a
// memoryCost as low as 4-8 KiB in Bun's own documented examples — far below
// OWASP's 19 MiB minimum for argon2id (see oven-sh/bun#6514). Pin explicit,
// OWASP-minimum parameters instead of trusting the bare default.
export const hashPassword = (password: string) =>
  Bun.password.hash(password, { algorithm: "argon2id", memoryCost: 19456, timeCost: 2 });
export const verifyPassword = (password: string, hash: string) =>
  Bun.password.verify(password, hash);

export function assertValidPassword(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
}

export function createSession(userId: string) {
  const token = randomBytes(32).toString("hex"); // 256 bits, opaque — not a JWT, no secret to manage
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  db.query("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    userId,
    expiresAt.toISOString(),
  );
  return { token, expiresAt };
}

export function getSessionUser(token: string | undefined | null) {
  if (!token) return null;
  return db
    .query(
      "SELECT users.id as id, users.email as email FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token = ? AND sessions.expires_at > ?",
    )
    .get(token, new Date().toISOString()) as { id: string; email: string } | null;
}

export function deleteSession(token: string) {
  db.query("DELETE FROM sessions WHERE token = ?").run(token);
}

export function deleteAllSessionsForUser(userId: string) {
  db.query("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const user = getSessionUser(getCookie(SESSION_COOKIE));
  if (!user) throw new Error("Unauthorized");
  return next({ context: { userId: user.id } });
});
