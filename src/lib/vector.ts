export const EMBEDDING_DIM = 1536;

export function formatVector(values: number[]): string {
  if (values.length !== EMBEDDING_DIM) throw new Error("向量维度必须是 1536");
  const parts: string[] = [];
  for (const value of values) {
    if (!Number.isFinite(value)) throw new Error("向量含有非法数字");
    parts.push(value.toFixed(8));
  }
  return `[${parts.join(",")}]`;
}
