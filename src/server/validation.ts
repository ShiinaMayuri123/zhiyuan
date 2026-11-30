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
  domainId: domainIdSchema,
});

export const publishSchema = z.object({
  published: z.boolean(),
});

export const loginSchema = z.object({
  email: z.email("请填写有效邮箱"),
  password: z.string().min(1, "请填写密码"),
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
