import type { Metadata } from "next";
import { AccessAdmin } from "@/components/access-admin";
import { redirectUnlessOwner } from "@/server/auth/page-guard";
import { getViewer } from "@/server/auth/viewer";

export const metadata: Metadata = { title: "门禁" };

export default async function AccessPage() {
  const viewer = await getViewer();
  redirectUnlessOwner(viewer, "/admin/access");
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-heading text-4xl">门禁与系统</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">邀请码、注册申请、每日配额，以及远程 MCP 密钥。</p>
      <AccessAdmin />
    </main>
  );
}
