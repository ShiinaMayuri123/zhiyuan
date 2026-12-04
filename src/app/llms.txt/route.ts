import { llmsIndex, markdownResponse, publicOrigin } from "@/server/llms";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return markdownResponse(await llmsIndex(publicOrigin(request)));
}
