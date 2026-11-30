import { cookies } from "next/headers";
import { cookieSecure, getEnv } from "@/server/env";
import { api, jsonOk } from "@/server/http";

export const POST = api(async () => {
  const env = getEnv();
  const jar = await cookies();
  jar.set("kb_session", "", {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(env),
    path: "/",
    maxAge: 0,
  });
  return jsonOk({ ok: true });
});
