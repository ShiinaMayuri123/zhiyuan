export const DOMAIN_PALETTE = [
  "#3B82F6",
  "#8D3A2C",
  "#0F766E",
  "#B45309",
  "#6D28D9",
  "#BE185D",
  "#365314",
  "#0369A1",
] as const;

export const UNCATEGORIZED_COLOR = "#8A8175";
export const UNCATEGORIZED_DOMAIN_ID = "uncategorized";

export function domainColor(index: number): string {
  const color = DOMAIN_PALETTE[index % DOMAIN_PALETTE.length];
  return color ?? DOMAIN_PALETTE[0];
}

export function normalizeHex(value: string | null | undefined): string {
  if (value && /^#[0-9A-Fa-f]{6}$/.test(value)) return value.toUpperCase();
  return DOMAIN_PALETTE[0];
}
