import type { ChatCitation } from "./ai-types";

export type PromptChunk = {
  noteId: string;
  title: string;
  slug: string;
  headingPath: string;
  content: string;
};

export type GroundedMessage = { role: "system" | "user"; content: string };

export function citationsFrom(chunks: PromptChunk[]): ChatCitation[] {
  const seen = new Set<string>();
  const citations: ChatCitation[] = [];
  for (const chunk of chunks) {
    if (seen.has(chunk.noteId)) continue;
    seen.add(chunk.noteId);
    citations.push({ noteId: chunk.noteId, title: chunk.title, slug: chunk.slug });
  }
  return citations;
}

export function buildGroundedMessages(question: string, chunks: PromptChunk[]): GroundedMessage[] {
  const passages = chunks
    .map((chunk, index) => {
      const heading = chunk.headingPath ? `\n小节: ${chunk.headingPath}` : "";
      return `[${index + 1}] 标题: ${chunk.title}\n链接: /notes/${chunk.slug}${heading}\n正文:\n${chunk.content.slice(0, 800)}`;
    })
    .join("\n\n");
  const system = [
    "你是知园的知识库助手。只根据下面给出的笔记片段回答。",
    "如果片段没有覆盖问题，直接说明“当前知识库未记录该内容”，不要编造出处或笔记内容。",
    "引用时使用片段里的标题。",
    passages ? `知识库片段：\n${passages}` : "知识库片段：\n（没有检索到相关笔记）",
  ].join("\n\n");
  return [
    { role: "system", content: system },
    { role: "user", content: question },
  ];
}
