import { assertRuntimeEnv, agency } from "./config.js";
import { createBot } from "./bot.js";
import { safeErrorMessage } from "./utils/safeError.js";

async function main(): Promise<void> {
  assertRuntimeEnv();
  const bot = createBot();

  console.log(
    `[realty] starting «${agency.agency.name}» (long polling / долгий опрос)`,
  );

  await bot.start({
    onStart: (info) => {
      console.log(`[realty] @${info.username} is running`);
    },
  });
}

main().catch((err) => {
  console.error("[fatal]", safeErrorMessage(err));
  process.exit(1);
});
