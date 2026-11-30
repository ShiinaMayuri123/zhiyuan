import { runMigrations } from "../src/server/db/migrate";

runMigrations()
  .then(() => {
    console.log("migrations applied");
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
