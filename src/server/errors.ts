export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return pgCode(error) === "23505";
}

export function isForeignKeyViolation(error: unknown): boolean {
  return pgCode(error) === "23503";
}

export function uniqueConstraint(error: unknown): string | null {
  if (!isUniqueViolation(error)) {
    if (error && typeof error === "object" && "cause" in error) return uniqueConstraint(error.cause);
    return null;
  }
  if (error && typeof error === "object") {
    if ("constraint_name" in error && typeof error.constraint_name === "string") return error.constraint_name;
    if ("constraint" in error && typeof error.constraint === "string") return error.constraint;
  }
  return null;
}

function pgCode(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  const code = error.code;
  return typeof code === "string" ? code : null;
}
