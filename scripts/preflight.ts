import { getEnv } from "../src/server/env";
import { assertProductionSecrets, cookieAdvice } from "../src/server/preflight";

async function main(): Promise<void> {
  const env = getEnv();
  assertProductionSecrets(env);
  const advice = cookieAdvice(env);
  if (advice) console.warn(advice);
  console.log(`preflight ok (${env.NODE_ENV}) site=${env.SITE_TITLE}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
