import { Bot, session } from "grammy";
import { env } from "./config.js";
import type { BotContext } from "./context.js";
import { emptySession, resetSession } from "./fsm/session.js";
import {
  handleFunnelUpdate,
  showMainMenu,
  startRequestFunnel,
  startStatusFunnel,
} from "./handlers/funnel.js";
import { handleMyId } from "./handlers/myid.js";
import { handleStart } from "./handlers/start.js";
import { mainMenuKeyboard } from "./keyboards.js";
import { resolveMainMenuAction } from "./menu.js";
import { aboutHtml, FRIENDLY } from "./messages.js";
import { isDoubleClick } from "./utils/debounce.js";
import { safeErrorMessage } from "./utils/safeError.js";

export function createBot(): Bot<BotContext> {
  const bot = new Bot<BotContext>(env.botToken);

  bot.use(
    session({
      initial: emptySession,
    }),
  );

  bot.command("start", async (ctx) => {
    try {
      if (ctx.from && isDoubleClick(ctx.from.id, "cmd:start")) return;
      await handleStart(ctx);
    } catch (err) {
      console.error("[start]", safeErrorMessage(err));
      await ctx.reply(FRIENDLY.generic);
    }
  });

  bot.command("myid", async (ctx) => {
    try {
      if (ctx.from && isDoubleClick(ctx.from.id, "cmd:myid")) return;
      await handleMyId(ctx);
    } catch (err) {
      console.error("[myid]", safeErrorMessage(err));
      await ctx.reply("Не удалось показать ID.");
    }
  });

  bot.callbackQuery("menu:home", async (ctx) => {
    try {
      await ctx.answerCallbackQuery();
      if (ctx.from && isDoubleClick(ctx.from.id, "cb:menu")) return;
      await showMainMenu(ctx);
    } catch (err) {
      console.error("[menu]", safeErrorMessage(err));
    }
  });

  bot.on(["message:text", "message:contact"], async (ctx) => {
    try {
      const text = ctx.message.text?.trim() ?? "";
      const step = ctx.session.step;

      // Кнопки главного меню — всегда, даже посреди воронки (сброс FSM)
      const menuAction = text ? resolveMainMenuAction(text) : null;
      if (menuAction) {
        if (ctx.from && isDoubleClick(ctx.from.id, `menu:${menuAction}`)) {
          return;
        }
        if (menuAction === "leaveRequest") {
          await startRequestFunnel(ctx);
          return;
        }
        if (menuAction === "checkStatus") {
          await startStatusFunnel(ctx);
          return;
        }
        // about — сброс FSM и ответ «О компании»
        resetSession(ctx.session);
        await ctx.reply(aboutHtml(), {
          parse_mode: "HTML",
          reply_markup: mainMenuKeyboard(),
        });
        return;
      }

      if (step === "idle") {
        if (text) {
          await ctx.reply("Выберите пункт меню ниже 👇", {
            reply_markup: mainMenuKeyboard(),
          });
        }
        return;
      }

      await handleFunnelUpdate(ctx);
    } catch (err) {
      console.error("[message]", safeErrorMessage(err));
      await ctx.reply(FRIENDLY.generic, { reply_markup: mainMenuKeyboard() });
    }
  });

  bot.catch((err) => {
    console.error("[bot.catch]", safeErrorMessage(err.error));
  });

  return bot;
}
