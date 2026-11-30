import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { createDomain, listDomains } from "@/server/repositories/domains";
import { domainWriteSchema } from "@/server/validation";

export const GET = api(async () => {
  const viewer = await getViewer();
  const domains = await listDomains(viewer);
  return jsonOk({ domains });
});

export const POST = api(async (request) => {
  const viewer = await getViewer();
  const input = domainWriteSchema.parse(await request.json());
  const domain = await createDomain(viewer, input);
  return jsonOk({ domain }, 201);
});
