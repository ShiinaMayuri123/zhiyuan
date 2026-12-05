"use client";

import type { DirectoryDomain } from "@/lib/directory";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DomainManager({ domains }: { domains: Array<DirectoryDomain & { depth: number }> }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [parentId, setParentId] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState<DirectoryDomain | null>(null);

  async function createDomain() {
    setPending(true);
    setError("");
    const response = await fetch("/api/domains", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        description,
        parentId: parentId || null,
      }),
    });
    const body: unknown = await response.json().catch(() => null);
    setPending(false);
    if (!response.ok) {
      setError(messageOf(body) || "没有创建成功");
      return;
    }
    setName("");
    setDescription("");
    setParentId("");
    router.refresh();
  }

  async function removeDomain() {
    if (!removing) return;
    setPending(true);
    setError("");
    const response = await fetch(`/api/domains/${encodeURIComponent(removing.slug)}`, { method: "DELETE" });
    const body: unknown = await response.json().catch(() => null);
    setPending(false);
    if (!response.ok) {
      setError(messageOf(body) || "没有删除成功");
      return;
    }
    setRemoving(null);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <form
        className="space-y-3 rounded-xl border border-border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void createDomain();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="domain-name">领域名称</Label>
          <Input id="domain-name" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="domain-description">简介</Label>
          <Input
            id="domain-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="domain-parent">父领域</Label>
          <select
            id="domain-parent"
            value={parentId}
            onChange={(event) => setParentId(event.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
          >
            <option value="">无</option>
            {domains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {`${"· ".repeat(domain.depth)}${domain.name}`}
              </option>
            ))}
          </select>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          添加领域
        </Button>
      </form>
      <ul className="divide-y divide-border">
        {domains.length === 0 ? <li className="py-4 text-sm text-muted-foreground">还没有领域。</li> : null}
        {domains.map((domain) => (
          <li key={domain.id} className="flex items-start justify-between gap-3 py-3" style={{ paddingLeft: domain.depth * 16 }}>
            <div>
              <p className="flex items-center gap-2 font-medium">
                <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: domain.colorHex }} aria-hidden />
                {domain.name}
              </p>
              {domain.description ? <p className="text-sm text-muted-foreground">{domain.description}</p> : null}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setRemoving(domain)}>
              删除
            </Button>
          </li>
        ))}
      </ul>
      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除领域</DialogTitle>
            <DialogDescription>
              删除「{removing?.name ?? ""}」后，里面的文章会变成未归类。有子领域时需要先删除子领域。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              取消
            </Button>
            <Button variant="destructive" disabled={pending} onClick={() => void removeDomain()}>
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function messageOf(value: unknown): string {
  if (value && typeof value === "object" && "error" in value && typeof value.error === "string") return value.error;
  return "";
}
