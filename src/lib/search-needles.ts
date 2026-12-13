const QUESTION = /是什么|什么|哪些|怎么|如何|吗|呢|的/g;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function keywordPatterns(query: string): Array<string | null> {
  const found = new Set<string>();
  const trimmed = query.trim();
  for (const match of trimmed.matchAll(/[A-Za-z0-9][A-Za-z0-9_-]{2,}/g)) {
    const token = match[0];
    if (token) found.add(token.slice(0, 80));
  }
  for (const match of trimmed.matchAll(/\p{Script=Han}{2,}/gu)) {
    const raw = match[0];
    if (!raw) continue;
    const stripped = raw.replace(QUESTION, "").trim();
    if (stripped.length >= 2) found.add(stripped.slice(0, 24));
    if (raw.length >= 2 && raw.length <= 12) found.add(raw);
  }
  const ranked = [...found].sort((a, b) => b.length - a.length).slice(0, 4);
  const patterns: Array<string | null> = ranked.map((token) => `%${escapeLike(token)}%`);
  while (patterns.length < 4) patterns.push(null);
  return patterns;
}
