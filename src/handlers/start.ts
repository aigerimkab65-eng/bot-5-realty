import type { BotContext } from "../context.js";
import { greetingHtml } from "../messages.js";
import { mainMenuKeyboard } from "../keyboards.js";
import { resetSession } from "../fsm/session.js";

export async function handleStart(ctx: BotContext): Promise<void> {
  resetSession(ctx.session);
  await ctx.reply(greetingHtml(), {
    parse_mode: "HTML",
    reply_markup: mainMenuKeyboard(),
  });
}
