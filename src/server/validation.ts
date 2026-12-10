import { z } from "zod";

export const slugSchema = z
  .string()
  .trim()
  .min(1, "请填写链接")
  .max(80, "链接太长")
  .regex(/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u, "链接只允许字母、数字和连字符");

const domainIdSchema = z
  .union([z.uuid("领域无效"), z.literal(""), z.null()])
  .transform((value) => (value === "" ? null : value));

export const noteWriteSchema = z.object({
  title: z.string().trim().min(1, "请填写标题").max(120, "标题太长"),
  slug: slugSchema,
  content: z.string().max(200_000, "正文太长"),
  excerpt: z.string().trim().max(280, "摘要太长").optional(),
  domainId: domainIdSchema,
});

export const publishSchema = z.object({
  published: z.boolean(),
});

export const loginSchema = z.object({
  email: z.email("请填写有效邮箱"),
  password: z.string().min(1, "请填写密码"),
});

export const registerSchema = z.object({
  email: z.email("请填写有效邮箱"),
  password: z.string().min(8, "密码至少 8 位").max(200),
  name: z.string().trim().min(1, "请填写名字").max(80),
  inviteCode: z.string().trim().max(64).optional(),
  applyReason: z.string().trim().max(500).optional(),
});

export const inviteCreateSchema = z.object({
  maxUses: z.number().int().min(1, "次数至少为 1").max(100).default(1),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
});

export const memberUpdateSchema = z.object({
  status: z.enum(["active", "disabled"]).optional(),
  dailyAiQuota: z.number().int().min(0).max(1000).optional(),
});

export const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(1, "请填写名称").max(100),
  scope: z.enum(["read_only", "read_write_draft"]).default("read_write_draft"),
});

export const chatRequestSchema = z.object({
  sessionId: z.uuid().nullable().optional(),
  message: z.string().trim().min(1, "请填写问题").max(4000),
  domainId: z.uuid().nullable().optional(),
});

export const domainWriteSchema = z.object({
  name: z.string().trim().min(1, "请填写领域名称").max(40, "名称太长"),
  description: z.string().trim().max(200, "简介太长").default(""),
  parentId: domainIdSchema.default(null),
});

export const previewSchema = z.object({
  content: z.string().max(200_000, "正文太长"),
});

export type NoteWrite = z.infer<typeof noteWriteSchema>;
export type DomainWrite = z.infer<typeof domainWriteSchema>;
