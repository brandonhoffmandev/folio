import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { sessions, users } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import { SESSION_COOKIE_NAME as SESSION_COOKIE } from "./cookie";
const SESSION_DAYS = 14;

export type Viewer = { id: string; email: string; displayName: string; avatarHue: number };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const db = getDb();
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  // Opportunistic cleanup keeps the table small without a cron job.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Vercel always serves over HTTPS. Local `next start` (used by the e2e
    // suite) runs on plain http, where a Secure cookie would be dropped.
    secure: process.env.VERCEL === "1",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token)
    await getDb()
      .delete(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

/** The signed-in user for this request, or null. Memoized per request. */
export const currentViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await getDb()
    .select({ id: users.id, email: users.email, displayName: users.displayName, avatarHue: users.avatarHue })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
});

/** Pages: send signed-out visitors to the login screen. */
export async function viewerOrRedirect(returnTo?: string): Promise<Viewer> {
  const viewer = await currentViewer();
  if (!viewer) redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login");
  return viewer;
}

/** Server Actions and route handlers: fail with a typed error instead of redirecting. */
export async function viewerOrThrow(): Promise<Viewer> {
  const viewer = await currentViewer();
  if (!viewer) throw new AppError("unauthenticated", "Your session has ended. Sign in again to continue.");
  return viewer;
}
