"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ChatCitation, ChatMessageView, ChatSessionSummary, QuotaSnapshot } from "@/lib/ai-types";
import { errorMessage } from "@/lib/api-error";

type DomainOption = { id: string; name: string };

export function AiChat({
  initialSessions,
  initialQuota,
  domains,
}: {
  initialSessions: ChatSessionSummary[];
  initialQuota: QuotaSnapshot;
  domains: DomainOption[];
}) {
  const [sessions, setSessions] = useState(initialSessions);
  const [quota, setQuota] = useState(initialQuota);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [draft, setDraft] = useState("");
  const [domainId, setDomainId] = useState("");
  const [error, setError] = useState("");
  const [streaming, setStreaming] = useState(false);

  async function openSession(id: string): Promise<void> {
    setActiveId(id);
    setError("");
    const response = await fetch(`/api/ai/sessions/${id}`);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !body || typeof body !== "object" || !("messages" in body) || !Array.isArray(body.messages)) {
      setError(errorMessage(body, "没有读到这则对话"));
      return;
    }
    setMessages(body.messages as ChatMessageView[]);
  }

  async function refreshSessions(): Promise<void> {
    const response = await fetch("/api/ai/sessions");
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !body || typeof body !== "object") return;
    if ("sessions" in body && Array.isArray(body.sessions)) setSessions(body.sessions as ChatSessionSummary[]);
    if ("quota" in body && body.quota && typeof body.quota === "object") setQuota(body.quota as QuotaSnapshot);
  }

  const blocked = quota.remaining === 0;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-6xl">
      <aside className="hidden w-64 shrink-0 border-r border-border px-4 py-6 md:block">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => {
            setActiveId(null);
            setMessages([]);
            setError("");
          }}
        >
          新对话
        </Button>
        <SessionList sessions={sessions} activeId={activeId} onOpen={(id) => void openSession(id)} />
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 text-sm">
          <p data-ai-remaining={quota.remaining ?? "unlimited"}>
            {quota.remaining === null ? "今日提问不限次数" : `今日还可提问 ${quota.remaining} 次`}
          </p>
          <label className="flex items-center gap-2 text-muted-foreground">
            领域
            <select
              id="ai-domain"
              value={domainId}
              onChange={(event) => setDomainId(event.target.value)}
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
            >
              <option value="">全部</option>
              {domains.map((domain) => (
                <option key={domain.id} value={domain.id}>
                  {domain.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex-1 space-y-6 px-4 py-6">
          <div className="md:hidden">
            <SessionList sessions={sessions} activeId={activeId} onOpen={(id) => void openSession(id)} />
          </div>
          {messages.length === 0 ? <p className="text-sm text-muted-foreground">问一个知识库里的问题。回答会附上可打开的笔记。</p> : null}
          {messages.map((message) => (
            <article key={message.id} className="space-y-3">
              <p className="text-xs text-muted-foreground">{message.role === "user" ? "你" : "知园"}</p>
              <p className="whitespace-pre-wrap leading-7">{message.content}</p>
              {message.citations.length > 0 ? <CitationList citations={message.citations} /> : null}
            </article>
          ))}
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </div>
        <form
          className="sticky bottom-0 border-t border-border bg-background px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            const message = draft.trim();
            if (!message || streaming || blocked) return;
            setStreaming(true);
            setError("");
            setDraft("");
            const localUser: ChatMessageView = {
              id: `local-user-${Date.now()}`,
              role: "user",
              content: message,
              citations: [],
              createdAt: new Date().toISOString(),
            };
            const localAssistant: ChatMessageView = {
              id: `local-assistant-${Date.now()}`,
              role: "assistant",
              content: "",
              citations: [],
              createdAt: new Date().toISOString(),
            };
            setMessages((current) => [...current, localUser, localAssistant]);
            void streamAnswer({
              sessionId: activeId,
              message,
              domainId: domainId || null,
              onMeta: (meta) => {
                setActiveId(meta.sessionId);
                if (meta.remaining !== undefined) {
                  setQuota((current) => ({ ...current, remaining: meta.remaining }));
                }
                setMessages((current) =>
                  current.map((item) => (item.id === localAssistant.id ? { ...item, citations: meta.citations } : item)),
                );
              },
              onToken: (text) => {
                setMessages((current) =>
                  current.map((item) => (item.id === localAssistant.id ? { ...item, content: item.content + text } : item)),
                );
              },
              onError: (messageText) => setError(messageText),
            })
              .catch((reason: unknown) => {
                setError(reason instanceof Error ? reason.message : "提问失败");
                setMessages((current) => current.filter((item) => item.id !== localAssistant.id || item.content.length > 0));
              })
              .finally(() => {
                setStreaming(false);
                void refreshSessions();
              });
          }}
        >
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={blocked ? "今日次数已用完，请明天再试" : "向知识库提问"}
              disabled={blocked || streaming}
              rows={2}
              className="min-h-16 flex-1 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <Button type="submit" disabled={blocked || streaming || draft.trim().length === 0}>
              {streaming ? "回答中…" : "发送"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function SessionList({
  sessions,
  activeId,
  onOpen,
}: {
  sessions: ChatSessionSummary[];
  activeId: string | null;
  onOpen: (id: string) => void;
}) {
  if (sessions.length === 0) return <p className="mt-4 text-xs text-muted-foreground">还没有对话。</p>;
  return (
    <ul className="mt-4 space-y-1">
      {sessions.map((session) => (
        <li key={session.id}>
          <button
            type="button"
            onClick={() => onOpen(session.id)}
            className={session.id === activeId ? "w-full rounded-md bg-muted px-2 py-1 text-left text-sm" : "w-full rounded-md px-2 py-1 text-left text-sm text-muted-foreground hover:bg-muted"}
          >
            {session.title}
          </button>
        </li>
      ))}
    </ul>
  );
}

function CitationList({ citations }: { citations: ChatCitation[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {citations.map((citation) => (
        <li key={citation.noteId}>
          <Link href={`/notes/${citation.slug}`} className="block rounded-lg border border-border bg-card px-3 py-2 hover:border-primary">
            <span className="text-xs text-muted-foreground">参考笔记</span>
            <span className="block font-heading text-lg">{citation.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function streamAnswer(input: {
  sessionId: string | null;
  message: string;
  domainId: string | null;
  onMeta: (meta: { sessionId: string; remaining: number | null; citations: ChatCitation[] }) => void;
  onToken: (text: string) => void;
  onError: (message: string) => void;
}): Promise<void> {
  const response = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sessionId: input.sessionId, message: input.message, domainId: input.domainId }),
  });
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.includes("text/event-stream") || !response.body) {
    const body: unknown = await response.json().catch(() => null);
    throw new Error(errorMessage(body, "提问失败"));
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      let event = "message";
      const dataLines: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length === 0) continue;
      const data: unknown = JSON.parse(dataLines.join("\n"));
      if (event === "meta") input.onMeta(readMeta(data));
      if (event === "token" && data && typeof data === "object" && "text" in data && typeof data.text === "string") {
        input.onToken(data.text);
      }
      if (event === "error" && data && typeof data === "object" && "message" in data && typeof data.message === "string") {
        input.onError(data.message);
      }
    }
  }
}

function readMeta(data: unknown): { sessionId: string; remaining: number | null; citations: ChatCitation[] } {
  if (!data || typeof data !== "object") return { sessionId: "", remaining: null, citations: [] };
  const sessionId = "sessionId" in data && typeof data.sessionId === "string" ? data.sessionId : "";
  const remaining = "remaining" in data && (typeof data.remaining === "number" || data.remaining === null) ? data.remaining : null;
  const citations = "citations" in data && Array.isArray(data.citations) ? data.citations.flatMap(readCitation) : [];
  return { sessionId, remaining, citations };
}

function readCitation(value: unknown): ChatCitation[] {
  if (!value || typeof value !== "object") return [];
  if (!("noteId" in value) || !("title" in value) || !("slug" in value)) return [];
  if (typeof value.noteId !== "string" || typeof value.title !== "string" || typeof value.slug !== "string") return [];
  return [{ noteId: value.noteId, title: value.title, slug: value.slug }];
}
