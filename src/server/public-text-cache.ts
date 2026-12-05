import "server-only";

const entries = new Map<string, string>();

export function invalidatePublicTextCache(): void {
  entries.clear();
}

export async function cachedPublicText(key: string, produce: () => Promise<string>): Promise<string> {
  const hit = entries.get(key);
  if (hit !== undefined) return hit;
  const body = await produce();
  entries.set(key, body);
  return body;
}
