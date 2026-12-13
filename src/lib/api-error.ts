export function errorMessage(value: unknown, fallback: string): string {
  if (value && typeof value === "object" && "error" in value && typeof value.error === "string" && value.error.trim()) {
    return value.error;
  }
  return fallback;
}
