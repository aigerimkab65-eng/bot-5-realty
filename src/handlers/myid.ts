import type { BotContext } from "../context.js";

export async function handleMyId(ctx: BotContext): Promise<void> {
  const id = ctx.from?.id;
  if (!id) {
    await ctx.reply("Не удалось определить ваш Telegram ID.");
    return;
  }
  await ctx.reply(
    `Ваш Telegram ID (chat id):\n<code>${id}</code>\n\nСкопируйте это число в TELEGRAM_ADMIN_CHAT_ID в файле .env`,
    { parse_mode: "HTML" },
  );
}
