"use client";

import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder } from "@codemirror/view";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MarkdownView } from "@/components/markdown-view";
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
import { suggestSlug } from "@/lib/slug";
import { MAX_IMAGE_BYTES } from "@/lib/uploads";
import { wikilinkCompletion } from "./wikilink-completion";

export type EditorDomain = { id: string; name: string; depth: number };

export type EditorInitial = {
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  domainId: string | null;
  status: "draft" | "published";
  persisted: boolean;
};

type EditorNote = {
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  domainId: string | null;
  status: "draft" | "published";
};

export function NoteEditor({ initial, domains }: { initial: EditorInitial; domains: EditorDomain[] }) {
  const router = useRouter();
  const parentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(initial.persisted);
  const [domainId, setDomainId] = useState(initial.domainId ?? "");
  const [excerpt, setExcerpt] = useState(initial.excerpt);
  const [content, setContent] = useState(initial.content);
  const [status, setStatus] = useState(initial.status);
  const [persistedSlug, setPersistedSlug] = useState(initial.persisted ? initial.slug : "");
  const [saved, setSaved] = useState(
    snapshot(initial.title, initial.slug, initial.content, initial.excerpt, initial.domainId ?? ""),
  );
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [previewHtml, setPreviewHtml] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = snapshot(title, slug, content, excerpt, domainId) !== saved;

  useEffect(() => {
    if (!parentRef.current || viewRef.current) return;
    const view = new EditorView({
      parent: parentRef.current,
      state: EditorState.create({
        doc: initial.content,
        extensions: [
          wikilinkCompletion,
          lineNumbers(),
          history(),
          markdown({ codeLanguages: languages }),
          syntaxHighlighting(defaultHighlightStyle),
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          EditorView.lineWrapping,
          EditorView.theme({
            "@media (max-width: 640px)": {
              ".cm-gutters": { display: "none" },
            },
          }),
          placeholder("从这里开始写。支持 Markdown。输入 [[ 可以补全已有标题。粘贴或拖入图片会直接上传。"),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) setContent(update.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            paste(event, editor) {
              const file = imageFile(event.clipboardData?.files);
              if (!file) return false;
              event.preventDefault();
              void uploadAndInsert(editor, file, setError);
              return true;
            },
            drop(event, editor) {
              const file = imageFile(event.dataTransfer?.files);
              if (!file) return false;
              event.preventDefault();
              void uploadAndInsert(editor, file, setError);
              return true;
            },
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [initial.content]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    function onLeave(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("javascript:")) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (!window.confirm("有未保存的修改，确定离开？")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirty]);

  useEffect(() => {
    if (mode !== "preview") return;
    const timer = window.setTimeout(() => {
      void fetch("/api/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content }),
      })
        .then(async (response) => {
          const body: unknown = await response.json().catch(() => null);
          if (!response.ok || !body || typeof body !== "object" || !("html" in body) || typeof body.html !== "string") {
            setError(messageOf(body) || "预览失败");
            return;
          }
          setPreviewHtml(body.html);
        })
        .catch(() => setError("预览失败"));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [content, mode]);

  async function save(): Promise<string | null> {
    setPending(true);
    setError("");
    setNotice("");
    const payload = { title, slug, content, excerpt, domainId: domainId || null };
    const creating = persistedSlug === "";
    const response = await fetch(creating ? "/api/notes" : `/api/notes/${encodeURIComponent(persistedSlug)}`, {
      method: creating ? "POST" : "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body: unknown = await response.json().catch(() => null);
    setPending(false);
    const note = noteOf(body);
    if (!response.ok || !note) {
      setError(messageOf(body) || "保存失败");
      return null;
    }
    setPersistedSlug(note.slug);
    setSlug(note.slug);
    setStatus(note.status);
    setExcerpt(note.excerpt);
    setSaved(snapshot(note.title, note.slug, note.content, note.excerpt, note.domainId ?? ""));
    setNotice("已保存");
    if (note.slug !== persistedSlug) router.replace(`/write/${encodeURIComponent(note.slug)}`);
    router.refresh();
    return note.slug;
  }

  async function publish(next: boolean) {
    const slugToUse = dirty || !persistedSlug ? await save() : persistedSlug;
    if (!slugToUse) return;
    setPending(true);
    setError("");
    const response = await fetch(`/api/notes/${encodeURIComponent(slugToUse)}/publish`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ published: next }),
    });
    const body: unknown = await response.json().catch(() => null);
    setPending(false);
    const note = noteOf(body);
    if (!response.ok || !note) {
      setError(messageOf(body) || "发布状态没有改成");
      return;
    }
    setStatus(note.status);
    setNotice(next ? "已发布。首页和目录现在能看到这篇文章。" : "已撤回。访客再打开链接会看到没有找到。");
    router.refresh();
  }

  async function remove() {
    if (!persistedSlug) return;
    setPending(true);
    const response = await fetch(`/api/notes/${encodeURIComponent(persistedSlug)}`, { method: "DELETE" });
    setPending(false);
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      setError(messageOf(body) || "没有删除成功");
      return;
    }
    router.push("/drafts");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 lg:px-0">
      <div className="sticky top-0 z-20 -mx-4 mb-2 border-b border-border/80 bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/drafts" className="text-sm text-muted-foreground hover:text-foreground">
            返回草稿
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{pending ? "正在保存…" : dirty ? "未保存的修改" : notice || "已保存"}</span>
            <Button type="button" variant="outline" disabled={pending} onClick={() => void save()}>
              保存
            </Button>
            {status === "published" ? (
              <Button type="button" variant="outline" disabled={pending} onClick={() => void publish(false)}>
                撤回为草稿
              </Button>
            ) : (
              <Button type="button" disabled={pending} onClick={() => void publish(true)}>
                发布
              </Button>
            )}
          </div>
        </div>
      </div>
      {status === "published" && persistedSlug ? (
        <p className="mt-3 text-sm">
          <Link className="text-primary" href={`/notes/${encodeURIComponent(persistedSlug)}`}>
            查看公开页
          </Link>
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">这是草稿。发布之前，访客打开链接会看到没有找到。</p>
      )}
      <div className="mt-6 space-y-4">
        <Input
          aria-label="标题"
          value={title}
          placeholder="标题"
          className="h-12 border-0 px-0 font-heading text-3xl shadow-none focus-visible:ring-0"
          onChange={(event) => {
            const nextTitle = event.target.value;
            setTitle(nextTitle);
            if (!slugTouched) setSlug(suggestSlug(nextTitle));
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="slug">链接</Label>
            <Input
              id="slug"
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="domain">领域</Label>
            <select
              id="domain"
              value={domainId}
              onChange={(event) => setDomainId(event.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
            >
              <option value="">未归类</option>
              {domains.map((domain) => (
                <option key={domain.id} value={domain.id}>
                  {`${"· ".repeat(domain.depth)}${domain.name}`}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="excerpt">一句话摘要</Label>
          <Input
            id="excerpt"
            value={excerpt}
            maxLength={280}
            placeholder="留空则按正文自动生成；公开列表与 llms.txt 会用到"
            onChange={(event) => setExcerpt(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant={mode === "edit" ? "secondary" : "ghost"} size="sm" onClick={() => setMode("edit")}>
            编辑
          </Button>
          <Button type="button" variant={mode === "preview" ? "secondary" : "ghost"} size="sm" onClick={() => setMode("preview")}>
            预览
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            上传图片
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              const view = viewRef.current;
              event.target.value = "";
              if (!file || !view) return;
              void uploadAndInsert(view, file, setError);
            }}
          />
          <span className="text-xs text-muted-foreground">Ctrl 或 ⌘ S 保存</span>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className={mode === "edit" ? "rounded-xl border border-border bg-card px-3" : "hidden"}>
          <div ref={parentRef} />
        </div>
        {mode === "preview" ? (
          <div className="rounded-xl border border-border bg-card px-4 py-2">
            {previewHtml ? <MarkdownView html={previewHtml} /> : <p className="py-8 text-sm text-muted-foreground">正在生成预览…</p>}
          </div>
        ) : null}
        {persistedSlug ? (
          <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
            删除这篇文章
          </Button>
        ) : null}
      </div>
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除这篇文章</DialogTitle>
            <DialogDescription>删除后不能从页面恢复。备份包里仍可能留有更早的副本。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              取消
            </Button>
            <Button variant="destructive" disabled={pending} onClick={() => void remove()}>
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function snapshot(title: string, slug: string, content: string, excerpt: string, domainId: string): string {
  return JSON.stringify({ title, slug, content, excerpt, domainId });
}

function imageFile(list: FileList | undefined | null): File | null {
  if (!list) return null;
  for (const file of list) {
    if (file.type.startsWith("image/")) return file;
  }
  return null;
}

async function uploadAndInsert(view: EditorView, file: File, setError: (message: string) => void) {
  if (file.size > MAX_IMAGE_BYTES) {
    setError("图片不能超过 10MB");
    return;
  }
  const body = new FormData();
  body.set("file", file);
  const response = await fetch("/api/assets", { method: "POST", body });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== "object" || !("url" in payload) || typeof payload.url !== "string") {
    setError(messageOf(payload) || "上传失败");
    return;
  }
  const alt = file.name.replace(/\.[^.]+$/, "") || "图片";
  const text = `![${alt}](${payload.url})`;
  const range = view.state.selection.main;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert: text },
    selection: { anchor: range.from + text.length },
  });
  view.focus();
  setError("");
}

function messageOf(value: unknown): string {
  if (value && typeof value === "object" && "error" in value && typeof value.error === "string") return value.error;
  return "";
}

function noteOf(value: unknown): EditorNote | null {
  if (!value || typeof value !== "object" || !("note" in value)) return null;
  const note = value.note;
  if (!note || typeof note !== "object") return null;
  if (!("title" in note) || typeof note.title !== "string") return null;
  if (!("slug" in note) || typeof note.slug !== "string") return null;
  if (!("content" in note) || typeof note.content !== "string") return null;
  if (!("status" in note) || (note.status !== "draft" && note.status !== "published")) return null;
  const domainId = "domainId" in note && (typeof note.domainId === "string" || note.domainId === null) ? note.domainId : null;
  const excerpt = "excerpt" in note && typeof note.excerpt === "string" ? note.excerpt : "";
  return { title: note.title, slug: note.slug, content: note.content, excerpt, domainId, status: note.status };
}
