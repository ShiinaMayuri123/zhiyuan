import { cookies } from "next/headers";
import { loginSchema } from "@/server/validation";
import { verifyPassword } from "@/server/auth/password";
import { signSession } from "@/server/auth/session";
import { cookieSecure, getEnv } from "@/server/env";
import { findUserByEmail } from "@/server/repositories/users";
import { api, jsonOk } from "@/server/http";
import { AppError } from "@/server/errors";

const COOKIE = "kb_session";

export const POST = api(async (request) => {
  const body: unknown = await request.json();
  const input = loginSchema.parse(body);
  const user = await findUserByEmail(input.email);
  const valid = user ? await verifyPassword(user.passwordHash, input.password) : false;
  if (!user || !valid) throw new AppError(401, "邮箱或密码不正确");
  const env = getEnv();
  const jar = await cookies();
  jar.set(COOKIE, signSession(user.id, env.SESSION_SECRET), {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(env),
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });
  return jsonOk({ name: user.name });
});
