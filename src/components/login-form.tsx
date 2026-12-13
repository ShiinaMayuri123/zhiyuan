"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api-error";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [applyReason, setApplyReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div>
      <div className="mb-6 flex gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "login"}
          className={tab === "login" ? "border-b-2 border-primary px-3 py-1 text-sm" : "px-3 py-1 text-sm text-muted-foreground"}
          onClick={() => {
            setTab("login");
            setError("");
            setNotice("");
          }}
        >
          登录
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "register"}
          className={tab === "register" ? "border-b-2 border-primary px-3 py-1 text-sm" : "px-3 py-1 text-sm text-muted-foreground"}
          onClick={() => {
            setTab("register");
            setError("");
            setNotice("");
          }}
        >
          注册
        </button>
      </div>
      {tab === "login" ? (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setPending(true);
            setError("");
            void fetch("/api/auth/login", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ email, password }),
            })
              .then(async (response) => {
                const body: unknown = await response.json().catch(() => null);
                if (!response.ok) {
                  setError(errorMessage(body, "邮箱或密码不正确"));
                  return;
                }
                const role = body && typeof body === "object" && "role" in body ? body.role : "";
                router.push(role === "owner" && next === "/" ? "/drafts" : next);
                router.refresh();
              })
              .catch(() => setError("登录失败，请重试"))
              .finally(() => setPending(false));
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="email">邮箱</Label>
            <Input id="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "正在登录…" : "登录"}
          </Button>
        </form>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setPending(true);
            setError("");
            setNotice("");
            void fetch("/api/auth/register", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ email, password, name, inviteCode, applyReason }),
            })
              .then(async (response) => {
                const body: unknown = await response.json().catch(() => null);
                if (!response.ok) {
                  setError(errorMessage(body, "注册失败"));
                  return;
                }
                const status = body && typeof body === "object" && "status" in body ? body.status : "";
                if (status === "active") {
                  router.push(next === "/" ? "/" : next);
                  router.refresh();
                  return;
                }
                setNotice("申请已提交，请等待主人审核。通过后才能登录。");
              })
              .catch(() => setError("注册失败，请重试"))
              .finally(() => setPending(false));
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="name">名字</Label>
            <Input id="name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="register-email">邮箱</Label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="register-password">密码</Label>
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite">邀请码</Label>
            <Input id="invite" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} autoComplete="off" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reason">申请说明</Label>
            <textarea
              id="reason"
              value={applyReason}
              onChange={(event) => setApplyReason(event.target.value)}
              className="min-h-24 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              placeholder="没有邀请码时必填，提交后等待主人批准"
            />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          {notice ? <p role="status" className="text-sm text-muted-foreground">{notice}</p> : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "正在提交…" : inviteCode.trim() ? "使用邀请码注册" : "提交注册申请"}
          </Button>
        </form>
      )}
    </div>
  );
}
