import { getViewer } from "@/server/auth/viewer";
import { api } from "@/server/http";
import { chatResponse } from "@/server/services/chat";
import { chatRequestSchema } from "@/server/validation";

export const maxDuration = 120;

export const POST = api(async (request) => {
  const viewer = await getViewer();
  const input = chatRequestSchema.parse(await request.json());
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(110_000)]);
  return chatResponse(
    viewer,
    { sessionId: input.sessionId ?? null, message: input.message, domainId: input.domainId ?? null },
    signal,
  );
});
