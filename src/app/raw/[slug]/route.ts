import { markdownResponse, rawMarkdown } from "@/server/llms";

export const dynamic = "force-dynamic";

const missing = "没有找到这篇文章\n";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }): Promise<Response> {
  const params = await context.params;
  let slug = params.slug;
  try {
    slug = decodeURIComponent(slug);
  } catch {
    return markdownResponse(missing, 404);
  }
  if (!slug.endsWith(".md")) return markdownResponse(missing, 404);
  const noteSlug = slug.slice(0, -".md".length);
  if (!noteSlug || noteSlug.includes("/") || noteSlug.includes("\\")) return markdownResponse(missing, 404);
  const body = await rawMarkdown(noteSlug);
  if (!body) return markdownResponse(missing, 404);
  return markdownResponse(body);
}
