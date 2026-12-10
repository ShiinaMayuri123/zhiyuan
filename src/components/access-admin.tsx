"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccessApiKey, AccessInvite, AccessOverview, AccessUser } from "@/lib/access-types";
import { errorMessage } from "@/lib/api-error";
import { mcpClientSnippets } from "@/lib/mcp-config";

type FreshKey = { plaintext: string; keyPrefix: string };

export function AccessAdmin() {
  const [data, setData] = useState<AccessOverview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [maxUses, setMaxUses] = useState("1");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [keyName, setKeyName] = useState("");
  const [scope, setScope] = useState<"read_only" | "read_write_draft">("read_write_draft");
  const [freshKey, setFreshKey] = useState<FreshKey | null>(null);
  const [origin, setOrigin] = useState("");

  async function reload(): Promise<void> {
    const response = await fetch("/api/admin/access");
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new Error(errorMessage(body, "没有读到门禁数据"));
    setData(body as AccessOverview);
  }

  useEffect(() => {
    setOrigin(window.location.origin);
    void reload().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "没有读到门禁数据"));
  }, []);

  async function run(task: () => Promise<void>): Promise<void> {
    setPending(true);
    setError("");
    setNotice("");
    try {
      await task();
      await reload();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "操作失败");
    } finally {
      setPending(false);
    }
  }

  const snippets = mcpClientSnippets(origin || "https://example.com", freshKey?.plaintext ?? "kb_live_请粘贴刚生成的密钥");

  return (
    <div className="mt-8 space-y-10">
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {notice ? <p role="status" className="text-sm text-muted-foreground">{notice}</p> : null}

      <section className="space-y-4">
        <h2 className="font-heading text-2xl">邀请码</h2>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const uses = Number(maxUses);
            const days = expiresInDays.trim() ? Number(expiresInDays) : null;
            void run(async () => {
              const response = await fetch("/api/admin/invites", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ maxUses: uses, expiresInDays: days }),
              });
              const body: unknown = await response.json().catch(() => null);
              if (!response.ok) throw new Error(errorMessage(body, "没有生成邀请码"));
            });
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="max-uses">可用次数</Label>
            <Input id="max-uses" inputMode="numeric" value={maxUses} onChange={(event) => setMaxUses(event.target.value)} className="w-24" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="expires">有效天数（可空）</Label>
            <Input id="expires" inputMode="numeric" value={expiresInDays} onChange={(event) => setExpiresInDays(event.target.value)} className="w-36" />
          </div>
          <Button type="submit" disabled={pending}>生成邀请码</Button>
        </form>
        <InviteList invites={data?.invites ?? []} pending={pending} onRevoke={(id) => void run(async () => revoke(`/api/admin/invites/${id}`))} />
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl">用户</h2>
        <UserList
          users={data?.users ?? []}
          pending={pending}
          onPatch={(id, patch) => void run(() => patchUser(id, patch))}
        />
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl">向量索引</h2>
        <p className="text-sm leading-6 text-muted-foreground">保存笔记时会在后台更新分块。这里可以整库重做一遍。</p>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            void run(async () => {
              const response = await fetch("/api/admin/index/rebuild", { method: "POST" });
              const body: unknown = await response.json().catch(() => null);
              if (!response.ok) throw new Error(errorMessage(body, "重建失败"));
              const notes = body && typeof body === "object" && "notes" in body ? body.notes : 0;
              const chunks = body && typeof body === "object" && "chunks" in body ? body.chunks : 0;
              const embedded = body && typeof body === "object" && "embedded" in body ? body.embedded : false;
              setNotice(`已处理 ${String(notes)} 篇，写入 ${String(chunks)} 个分块。${embedded ? "" : "未配置 Embedding，没有写入向量。"}`);
            })
          }
        >
          重建全库向量索引
        </Button>
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl">远程 MCP</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          密钥等同主人权限，可以读取私密笔记。明文只在生成时出现一次。create_draft 只会写入私密草稿。
        </p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const response = await fetch("/api/admin/api-keys", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ name: keyName, scope }),
              });
              const body: unknown = await response.json().catch(() => null);
              if (!response.ok || !body || typeof body !== "object" || !("apiKey" in body)) {
                throw new Error(errorMessage(body, "没有生成密钥"));
              }
              const apiKey = body.apiKey;
              if (!apiKey || typeof apiKey !== "object" || !("plaintext" in apiKey) || typeof apiKey.plaintext !== "string") {
                throw new Error("没有生成密钥");
              }
              const keyPrefix = "keyPrefix" in apiKey && typeof apiKey.keyPrefix === "string" ? apiKey.keyPrefix : "";
              setFreshKey({ plaintext: apiKey.plaintext, keyPrefix });
              setKeyName("");
            });
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="key-name">名称</Label>
            <Input id="key-name" value={keyName} onChange={(event) => setKeyName(event.target.value)} className="w-56" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="key-scope">权限</Label>
            <select
              id="key-scope"
              value={scope}
              onChange={(event) => setScope(event.target.value === "read_only" ? "read_only" : "read_write_draft")}
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            >
              <option value="read_write_draft">可新建草稿</option>
              <option value="read_only">只读</option>
            </select>
          </div>
          <Button type="submit" disabled={pending}>生成密钥</Button>
        </form>
        {freshKey ? (
          <p className="rounded-lg border border-border bg-card px-3 py-2 text-sm">
            请立即复制。关闭页面后无法再查看完整密钥。前缀 {freshKey.keyPrefix}
            <code className="mt-2 block break-all font-mono text-xs">{freshKey.plaintext}</code>
          </p>
        ) : null}
        <KeyList keys={data?.apiKeys ?? []} pending={pending} onRevoke={(id) => void run(async () => revoke(`/api/admin/api-keys/${id}`))} />
        <Snippet label="Claude Code" text={snippets.claudeCode} />
        <Snippet label="Cursor" text={snippets.cursor} />
      </section>
    </div>
  );
}

function InviteList({ invites, pending, onRevoke }: { invites: AccessInvite[]; pending: boolean; onRevoke: (id: string) => void }) {
  if (invites.length === 0) return <p className="text-sm text-muted-foreground">还没有邀请码。</p>;
  return (
    <ul className="divide-y divide-border">
      {invites.map((invite) => (
        <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
          <div>
            <code className="font-mono">{invite.code}</code>
            <p className="text-xs text-muted-foreground">
              {invite.usedCount}/{invite.maxUses}
              {invite.expiresAt ? ` · 到期 ${invite.expiresAt.slice(0, 10)}` : " · 不过期"}
              {invite.usable ? "" : " · 已作废或用尽"}
            </p>
          </div>
          {invite.usable ? (
            <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => onRevoke(invite.id)}>
              作废
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function UserList({
  users,
  pending,
  onPatch,
}: {
  users: AccessUser[];
  pending: boolean;
  onPatch: (id: string, patch: { status?: "active" | "disabled"; dailyAiQuota?: number }) => void;
}) {
  if (users.length === 0) return <p className="text-sm text-muted-foreground">还没有用户。</p>;
  return (
    <ul className="divide-y divide-border">
      {users.map((user) => (
        <li key={user.id} className="space-y-2 py-3 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p>
              <span className="font-medium">{user.name}</span>
              <span className="ml-2 text-muted-foreground">{user.email}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {user.role === "owner" ? "主人" : "成员"} · {statusLabel(user.status)}
            </p>
          </div>
          {user.applyReason ? <p className="text-xs text-muted-foreground">申请：{user.applyReason}</p> : null}
          {user.role === "member" ? (
            <MemberControls user={user} pending={pending} onPatch={onPatch} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function MemberControls({
  user,
  pending,
  onPatch,
}: {
  user: AccessUser;
  pending: boolean;
  onPatch: (id: string, patch: { status?: "active" | "disabled"; dailyAiQuota?: number }) => void;
}) {
  const [quota, setQuota] = useState(String(user.dailyAiQuota));
  return (
    <div className="flex flex-wrap items-center gap-2">
      {user.status === "pending" ? (
        <Button type="button" size="sm" disabled={pending} onClick={() => onPatch(user.id, { status: "active" })}>
          批准
        </Button>
      ) : null}
      {user.status === "active" ? (
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => onPatch(user.id, { status: "disabled" })}>
          停用
        </Button>
      ) : null}
      {user.status === "disabled" ? (
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => onPatch(user.id, { status: "active" })}>
          恢复
        </Button>
      ) : null}
      <Label htmlFor={`quota-${user.id}`} className="text-xs text-muted-foreground">每日配额</Label>
      <Input id={`quota-${user.id}`} value={quota} onChange={(event) => setQuota(event.target.value)} className="w-20" inputMode="numeric" />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={pending}
        onClick={() => onPatch(user.id, { dailyAiQuota: Number(quota) })}
      >
        保存配额
      </Button>
    </div>
  );
}

function KeyList({ keys, pending, onRevoke }: { keys: AccessApiKey[]; pending: boolean; onRevoke: (id: string) => void }) {
  if (keys.length === 0) return <p className="text-sm text-muted-foreground">还没有密钥。</p>;
  return (
    <ul className="divide-y divide-border">
      {keys.map((key) => (
        <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
          <div>
            <p>{key.name}</p>
            <p className="text-xs text-muted-foreground">
              {key.keyPrefix}… · {key.scope === "read_only" ? "只读" : "可新建草稿"}
              {key.revokedAt ? " · 已吊销" : ""}
            </p>
          </div>
          {key.revokedAt ? null : (
            <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => onRevoke(key.id)}>
              吊销
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Snippet({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{label}</h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? "已复制" : `复制 ${label} 配置`}
        </Button>
      </div>
      <textarea readOnly value={text} className="min-h-36 w-full rounded-lg border border-input bg-card px-3 py-2 font-mono text-xs" />
    </div>
  );
}

function statusLabel(status: AccessUser["status"]): string {
  if (status === "active") return "已启用";
  if (status === "disabled") return "已停用";
  return "待审核";
}

async function revoke(url: string): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "revoke" }),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorMessage(body, "操作失败"));
}

async function patchUser(id: string, patch: { status?: "active" | "disabled"; dailyAiQuota?: number }): Promise<void> {
  const response = await fetch(`/api/admin/users/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorMessage(body, "没有保存"));
}
