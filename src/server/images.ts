import { randomBytes } from "node:crypto";
import { MAX_IMAGE_BYTES } from "@/lib/uploads";
import { AppError } from "./errors";

export type SniffedImage = { mime: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; ext: "jpg" | "png" | "gif" | "webp" };

export function sniffImage(buffer: Buffer): SniffedImage | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (buffer.length >= 6) {
    const head = buffer.subarray(0, 6).toString("ascii");
    if (head === "GIF87a" || head === "GIF89a") return { mime: "image/gif", ext: "gif" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export async function readImageFile(file: File): Promise<{ buffer: Buffer; image: SniffedImage }> {
  if (file.size > MAX_IMAGE_BYTES) throw new AppError(413, "图片不能超过 10MB");
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_IMAGE_BYTES) throw new AppError(413, "图片不能超过 10MB");
  const image = sniffImage(buffer);
  if (!image) throw new AppError(415, "不支持的图片格式。请使用 JPG、PNG、GIF 或 WebP。");
  return { buffer, image };
}

export function randomStoredName(ext: SniffedImage["ext"]): string {
  return `${randomBytes(16).toString("hex")}.${ext}`;
}
