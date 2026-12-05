import type { Element, ElementContent, Root as HastRoot, Text } from "hast";
import type { Schema } from "hast-util-sanitize";
import { defaultSchema } from "rehype-sanitize";
import rehypeHighlight from "rehype-highlight";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import type { Heading, Link, PhrasingContent, Root as MdRoot, Text as MdText } from "mdast";
import { splitWikilinkText } from "@/lib/wikilink";
import { ASSET_SRC } from "@/lib/uploads";

export type TocItem = { depth: 2 | 3; text: string; id: string };

type MdChild = { type: string; value?: string; children?: MdChild[] };

function mdText(node: MdChild): string {
  if (typeof node.value === "string" && (!node.children || node.children.length === 0)) return node.value;
  return (node.children ?? []).map((child) => mdText(child)).join("");
}

function headingId(text: string, used: Map<string, number>): string {
  const base =
    text
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}-]/gu, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "section";
  const seen = used.get(base) ?? 0;
  used.set(base, seen + 1);
  return seen === 0 ? `h-${base}` : `h-${base}-${seen}`;
}

function isPhrasingParent(parent: { type: string }): parent is { type: string; children: PhrasingContent[] } {
  return (
    parent.type === "paragraph" ||
    parent.type === "heading" ||
    parent.type === "emphasis" ||
    parent.type === "strong" ||
    parent.type === "delete" ||
    parent.type === "tableCell" ||
    parent.type === "linkReference" ||
    parent.type === "footnoteDefinition"
  );
}

function remarkWikilinks(resolved: ReadonlyMap<string, { slug: string }>) {
  return (tree: MdRoot) => {
    visit(tree, "text", (node: MdText, index, parent) => {
      if (!parent || index === undefined || !node.value.includes("[[")) return;
      if (!isPhrasingParent(parent)) return;
      const parts = splitWikilinkText(node.value);
      if (parts.every((part) => part.kind === "text")) return;
      const children: PhrasingContent[] = parts.map((part) => {
        if (part.kind === "text") return { type: "text", value: part.value };
        const target = resolved.get(part.title);
        if (!target) return { type: "text", value: part.display };
        const link: Link = {
          type: "link",
          url: `/notes/${encodeURIComponent(target.slug)}`,
          children: [{ type: "text", value: part.display }],
        };
        return link;
      });
      parent.children.splice(index, 1, ...children);
      return index + children.length;
    });
  };
}

function remarkHeadings(toc: TocItem[]) {
  const used = new Map<string, number>();
  return (tree: MdRoot) => {
    visit(tree, "heading", (node: Heading) => {
      if (node.depth !== 2 && node.depth !== 3) return;
      const text = mdText(node).replace(/\s+/g, " ").trim();
      if (!text) return;
      const id = headingId(text, used);
      node.data = { ...node.data, hProperties: { id } };
      toc.push({ depth: node.depth, text, id });
    });
  };
}

function classNames(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value === "string") return value.split(/\s+/).filter(Boolean);
  return [];
}

function textOf(node: Element): string {
  const chunks: string[] = [];
  function walk(child: ElementContent): void {
    if (child.type === "text") chunks.push(child.value);
    else if (child.type === "element") child.children.forEach(walk);
  }
  node.children.forEach(walk);
  return chunks.join("");
}

function rehypeMermaid() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "pre" || index === undefined || !parent) return;
      if (parent.type !== "element" && parent.type !== "root") return;
      const code = node.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
      if (!code) return;
      const classes = classNames(code.properties.className);
      if (!classes.includes("language-mermaid")) return;
      const replacement: Element = {
        type: "element",
        tagName: "div",
        properties: { className: ["mermaid"] },
        children: [{ type: "text", value: textOf(code) }],
      };
      parent.children[index] = replacement;
    });
  };
}

function languageOf(node: Element): string {
  const classes = classNames(node.properties.className);
  for (const name of classes) {
    if (name.startsWith("language-")) return name.slice("language-".length);
  }
  return "text";
}

function rehypeCodeLabel() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "pre" || index === undefined || !parent) return;
      if (parent.type !== "element" && parent.type !== "root") return;
      if (parent.type === "element" && classNames(parent.properties?.className).includes("code-block")) return;
      const code = node.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
      const label: Element = {
        type: "element",
        tagName: "span",
        properties: { className: ["code-label"] },
        children: [{ type: "text", value: code ? languageOf(code) : "text" }],
      };
      const wrapper: Element = {
        type: "element",
        tagName: "div",
        properties: { className: ["code-block"] },
        children: [label, node],
      };
      parent.children[index] = wrapper;
    });
  };
}

function textNode(value: string): Text {
  return { type: "text", value };
}

function rehypeSafeLinks() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node) => {
      if (node.tagName === "img") {
        const src = typeof node.properties.src === "string" ? node.properties.src : "";
        const allowed = ASSET_SRC.test(src) || /^https:\/\/[^\s]+$/.test(src);
        if (!allowed) {
          node.tagName = "span";
          node.properties = { className: ["broken-image"] };
          node.children = [textNode("图片无法显示")];
        }
        return;
      }
      if (node.tagName !== "a") return;
      const href = typeof node.properties.href === "string" ? node.properties.href : "";
      if (href.startsWith("https://") || href.startsWith("http://")) {
        node.properties.target = "_blank";
        node.properties.rel = ["noopener", "noreferrer"];
        return;
      }
      if (href.startsWith("/") || href.startsWith("#") || href.startsWith("mailto:")) return;
      delete node.properties.href;
    });
  };
}

const schema: Schema = {
  ...defaultSchema,
  clobberPrefix: "",
  attributes: {
    ...defaultSchema.attributes,
    div: [...(defaultSchema.attributes?.div ?? []), "className"],
    span: [...(defaultSchema.attributes?.span ?? []), "className"],
    code: [...(defaultSchema.attributes?.code ?? []), "className"],
    pre: [...(defaultSchema.attributes?.pre ?? []), "className"],
    h2: [...(defaultSchema.attributes?.h2 ?? []), "id"],
    h3: [...(defaultSchema.attributes?.h3 ?? []), "id"],
    a: [...(defaultSchema.attributes?.a ?? ["href"]), ["target"], ["rel"]],
    img: ["src", "alt", "title"],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ["http", "https", "mailto"],
    src: ["http", "https"],
  },
};

export async function renderMarkdown(
  markdown: string,
  resolved: ReadonlyMap<string, { slug: string }> = new Map(),
): Promise<{ html: string; toc: TocItem[] }> {
  const toc: TocItem[] = [];
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkWikilinks, resolved)
    .use(remarkHeadings, toc)
    .use(remarkRehype)
    .use(rehypeMermaid)
    .use(rehypeHighlight, { plainText: ["mermaid"] })
    .use(rehypeCodeLabel)
    .use(rehypeSanitize, schema)
    .use(rehypeSafeLinks)
    .use(rehypeStringify)
    .process(markdown);
  return { html: String(file), toc };
}
