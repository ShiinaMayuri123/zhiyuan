import { version } from "../../../../package.json";
import { getSql } from "@/server/db";

export async function GET() {
  try {
    await getSql()`SELECT 1`;
    return Response.json({ ok: true, version });
  } catch {
    return Response.json({ ok: false, version }, { status: 503 });
  }
}
