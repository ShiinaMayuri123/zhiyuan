"use client";

import { useEffect, useRef } from "react";

export function MarkdownView({ html }: { html: string }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let cancelled = false;
    const blocks = [...root.querySelectorAll<HTMLElement>(".mermaid")];
    if (blocks.length === 0) return;

    void (async () => {
      const mermaid = (await import("mermaid")).default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: "neutral",
        fontFamily: "inherit",
      });
      for (const [index, block] of blocks.entries()) {
        if (cancelled) return;
        const source = block.dataset.source ?? block.textContent ?? "";
        block.dataset.source = source;
        const id = `mmd-${index}-${Math.random().toString(16).slice(2)}`;
        try {
          const rendered = await mermaid.render(id, source);
          if (!cancelled) block.innerHTML = rendered.svg;
        } catch {
          if (!cancelled) block.textContent = "图表无法渲染";
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [html]);

  return <div ref={rootRef} className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />;
}
