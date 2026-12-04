"use client";

import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { SyntaxNode } from "@lezer/common";

type TitleHit = { title: string; status: "draft" | "published" };

function isTitleHit(value: unknown): value is TitleHit {
  if (!value || typeof value !== "object") return false;
  if (!("title" in value) || typeof value.title !== "string" || value.title.length === 0) return false;
  if (!("status" in value) || (value.status !== "draft" && value.status !== "published")) return false;
  return true;
}

function insideCode(context: CompletionContext): boolean {
  let current: SyntaxNode | null = syntaxTree(context.state).resolveInner(context.pos, -1);
  while (current) {
    if (current.name.includes("Code")) return true;
    current = current.parent;
  }
  return false;
}

async function wikilinkSource(context: CompletionContext): Promise<CompletionResult | null> {
  const match = context.matchBefore(/\[\[[^\]\n|]*/);
  if (!match || insideCode(context)) return null;
  if (match.from === match.to && !context.explicit) return null;
  const query = match.text.slice(2);
  const response = await fetch(`/api/notes/titles?q=${encodeURIComponent(query)}`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) return null;
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== "object" || !("titles" in body) || !Array.isArray(body.titles)) return null;
  const options: Completion[] = [];
  for (const item of body.titles) {
    if (!isTitleHit(item)) continue;
    options.push({
      label: item.title,
      detail: item.status === "draft" ? "草稿" : "已发布",
      apply(view, completion, from, to) {
        const insert = `${completion.label}]]`;
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + insert.length },
        });
      },
    });
  }
  if (options.length === 0) return null;
  return { from: match.from + 2, options, filter: false };
}

export const wikilinkCompletion = autocompletion({
  override: [wikilinkSource],
  activateOnTyping: true,
  icons: false,
  maxRenderedOptions: 20,
});
