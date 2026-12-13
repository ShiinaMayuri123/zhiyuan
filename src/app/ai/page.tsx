import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AiChat } from "@/components/ai-chat";
import { getViewer } from "@/server/auth/viewer";
import { listSessions, quotaFor } from "@/server/repositories/chat";
import { loadDirectory } from "@/server/shell";

export const metadata: Metadata = { title: "问答" };

export default async function AiPage() {
  const viewer = await getViewer();
  if (viewer.role === "visitor") redirect("/login?next=/ai");
  const [sessions, quota, directory] = await Promise.all([listSessions(viewer), quotaFor(viewer), loadDirectory(viewer)]);
  return (
    <AiChat
      initialSessions={sessions}
      initialQuota={quota}
      domains={directory.flatDomains.map((domain) => ({ id: domain.id, name: domain.name }))}
    />
  );
}
