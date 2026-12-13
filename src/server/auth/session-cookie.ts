import "server-only";
import { cookies } from "next/headers";
import { cookieSecure, getEnv } from "../env";
import { signSession } from "./session";

export async function setSessionCookie(userId: string): Promise<void> {
  const env = getEnv();
  const jar = await cookies();
  jar.set("kb_session", signSession(userId, env.SESSION_SECRET), {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(env),
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });
}
