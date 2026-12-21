import { agency, env } from "../config.js";
import type { BotContext } from "../context.js";
import { resetSession } from "../fsm/session.js";
import {
  draftIsComplete,
  isValidBudget,
  isValidComment,
  isValidDistrict,
  isValidName,
  isValidType,
  parsePhoneInput,
} from "../fsm/validate.js";
import {
  BTN,
  budgetKeyboard,
  cancelKeyboard,
  commentKeyboard,
  confirmKeyboard,
  districtKeyboard,
  mainMenuKeyboard,
  phoneKeyboard,
  typeKeyboard,
} from "../keyboards.js";
import {
  FRIENDLY,
  adminLeadHtml,
  clientConfirmHtml,
  draftSummaryHtml,
  statusListHtml,
  statusNotFoundReply,
} from "../messages.js";
import {
  appendOrderToSheet,
  getOrderStatusByPhone,
} from "../sheets/orders.js";
import { isDoubleClick } from "../utils/debounce.js";
import { isOwnTelegramContact } from "../utils/contact.js";
import {
  findIdempotentHit,
  rememberIdempotentSuccess,
} from "../utils/idempotency.js";
import { safeErrorMessage } from "../utils/safeError.js";

/** Минимальная задержка ответа «не найдено», чтобы none и privacy не отличались по времени. */
const STATUS_NOT_FOUND_MIN_MS = 450;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fromLabel(ctx: BotContext): string {
  const u = ctx.from;
  if (!u) return "unknown";
  if (u.username) return `@${u.username}`;
  return [u.first_name, u.last_name].filter(Boolean).join(" ") || String(u.id);
}

export async function showMainMenu(
  ctx: BotContext,
  text = "Главное меню:",
): Promise<void> {
  resetSession(ctx.session);
  await ctx.reply(text, { reply_markup: mainMenuKeyboard() });
}

export async function startRequestFunnel(ctx: BotContext): Promise<void> {
  ctx.session.step = "type";
  ctx.session.draft = {};
  await ctx.reply(FRIENDLY.askType, { reply_markup: typeKeyboard() });
}

export async function startStatusFunnel(ctx: BotContext): Promise<void> {
  ctx.session.step = "status_phone";
  ctx.session.draft = {};
  await ctx.reply(FRIENDLY.askStatusPhone, { reply_markup: phoneKeyboard() });
}

async function cancelFunnel(ctx: BotContext): Promise<void> {
  await showMainMenu(ctx, FRIENDLY.cancelled);
}

async function saveAndNotify(ctx: BotContext): Promise<void> {
  const draft = ctx.session.draft;
  if (!draftIsComplete(draft) || !ctx.from) {
    await showMainMenu(ctx, FRIENDLY.generic);
    return;
  }

  const userId = ctx.from.id;
  if (isDoubleClick(userId, "confirm_save", 2000)) {
    await ctx.reply("Уже обрабатываю… секунду.");
    return;
  }

  const orderPayload = {
    telegramUserId: userId,
    username: ctx.from.username ? `@${ctx.from.username}` : "",
    name: draft.name!,
    phone: draft.phone!,
    type: draft.type!,
    district: draft.district!,
    budget: draft.budget!,
    comment: draft.comment ?? "",
  };

  try {
    const hit = findIdempotentHit(orderPayload);
    if (hit) {
      await ctx.reply(
        `${FRIENDLY.alreadySaved} <code>${hit.id}</code>`,
        { parse_mode: "HTML", reply_markup: mainMenuKeyboard() },
      );
      resetSession(ctx.session);
      return;
    }

    const { id, createdAt } = await appendOrderToSheet(orderPayload);
    rememberIdempotentSuccess(orderPayload, id, createdAt);

    await ctx.reply(clientConfirmHtml(id), {
      parse_mode: "HTML",
      reply_markup: mainMenuKeyboard(),
    });

    try {
      await ctx.api.sendMessage(
        env.adminChatId,
        adminLeadHtml({
          id,
          createdAt,
          fromLabel: fromLabel(ctx),
          telegramUserId: userId,
          draft,
        }),
        { parse_mode: "HTML" },
      );
    } catch (err) {
      console.error("[admin-notify]", safeErrorMessage(err));
    }

    resetSession(ctx.session);
  } catch (err) {
    console.error("[append]", safeErrorMessage(err));
    await ctx.reply(FRIENDLY.saveError, { reply_markup: mainMenuKeyboard() });
    resetSession(ctx.session);
  }
}

async function lookupStatus(ctx: BotContext, phone: string): Promise<void> {
  if (!ctx.from) {
    await showMainMenu(ctx, FRIENDLY.generic);
    return;
  }

  const started = Date.now();
  try {
    const result = await getOrderStatusByPhone(phone, ctx.from.id);
    if (!result.found) {
      const elapsed = Date.now() - started;
      if (elapsed < STATUS_NOT_FOUND_MIN_MS) {
        await sleep(STATUS_NOT_FOUND_MIN_MS - elapsed);
      }
      await ctx.reply(statusNotFoundReply(result.reason), {
        reply_markup: mainMenuKeyboard(),
      });
      resetSession(ctx.session);
      return;
    }

    await ctx.reply(statusListHtml(result.orders), {
      parse_mode: "HTML",
      reply_markup: mainMenuKeyboard(),
    });
    resetSession(ctx.session);
  } catch (err) {
    console.error("[status]", safeErrorMessage(err));
    await ctx.reply(FRIENDLY.statusError, { reply_markup: mainMenuKeyboard() });
    resetSession(ctx.session);
  }
}

/** Обработка текста / контакта в зависимости от шага FSM. */
export async function handleFunnelUpdate(ctx: BotContext): Promise<void> {
  const step = ctx.session.step;
  const text = ctx.message?.text?.trim() ?? "";

  if (text === BTN.cancel || text === BTN.confirmNo) {
    await cancelFunnel(ctx);
    return;
  }

  // Контакт — только свой (user_id должен совпасть с отправителем)
  const contact = ctx.message?.contact;
  if (contact?.phone_number) {
    if (!isOwnTelegramContact(contact, ctx.from?.id)) {
      await ctx.reply(FRIENDLY.badContact, { reply_markup: phoneKeyboard() });
      return;
    }
    const phone = parsePhoneInput(contact.phone_number);
    if (!phone) {
      await ctx.reply(FRIENDLY.badPhone, { reply_markup: phoneKeyboard() });
      return;
    }
    if (step === "phone") {
      ctx.session.draft.phone = phone;
      ctx.session.step = "comment";
      await ctx.reply(FRIENDLY.askComment, { reply_markup: commentKeyboard() });
      return;
    }
    if (step === "status_phone") {
      await lookupStatus(ctx, phone);
      return;
    }
  }

  if (step === "idle") {
    return;
  }

  if (!text) {
    await ctx.reply("Пожалуйста, используйте кнопки или введите текст.");
    return;
  }

  switch (step) {
    case "type": {
      if (!isValidType(text)) {
        await ctx.reply(FRIENDLY.badType, { reply_markup: typeKeyboard() });
        return;
      }
      ctx.session.draft.type = text;
      ctx.session.step = "district";
      await ctx.reply(FRIENDLY.askDistrict, { reply_markup: districtKeyboard() });
      return;
    }
    case "district": {
      if (!isValidDistrict(text)) {
        await ctx.reply(FRIENDLY.badDistrict, {
          reply_markup: districtKeyboard(),
        });
        return;
      }
      ctx.session.draft.district = text;
      ctx.session.step = "budget";
      await ctx.reply(FRIENDLY.askBudget, { reply_markup: budgetKeyboard() });
      return;
    }
    case "budget": {
      if (!isValidBudget(text)) {
        await ctx.reply(FRIENDLY.badBudget, { reply_markup: budgetKeyboard() });
        return;
      }
      ctx.session.draft.budget = text;
      ctx.session.step = "name";
      await ctx.reply(FRIENDLY.askName, { reply_markup: cancelKeyboard() });
      return;
    }
    case "name": {
      if (!isValidName(text)) {
        await ctx.reply(FRIENDLY.badName, { reply_markup: cancelKeyboard() });
        return;
      }
      ctx.session.draft.name = text.trim().slice(0, agency.limits.nameMax);
      ctx.session.step = "phone";
      await ctx.reply(FRIENDLY.askPhone, { reply_markup: phoneKeyboard() });
      return;
    }
    case "phone": {
      const phone = parsePhoneInput(text);
      if (!phone) {
        await ctx.reply(FRIENDLY.badPhone, { reply_markup: phoneKeyboard() });
        return;
      }
      ctx.session.draft.phone = phone;
      ctx.session.step = "comment";
      await ctx.reply(FRIENDLY.askComment, { reply_markup: commentKeyboard() });
      return;
    }
    case "comment": {
      if (text === BTN.skipComment) {
        ctx.session.draft.comment = "";
      } else if (!isValidComment(text)) {
        await ctx.reply(FRIENDLY.badComment, {
          reply_markup: commentKeyboard(),
        });
        return;
      } else {
        ctx.session.draft.comment = text.trim().slice(0, agency.limits.commentMax);
      }
      ctx.session.step = "confirm";
      await ctx.reply(draftSummaryHtml(ctx.session.draft), {
        parse_mode: "HTML",
        reply_markup: confirmKeyboard(),
      });
      return;
    }
    case "confirm": {
      if (text === BTN.confirmYes) {
        await saveAndNotify(ctx);
        return;
      }
      await ctx.reply("Нажмите «Подтвердить» или «Изменить / Отмена».", {
        reply_markup: confirmKeyboard(),
      });
      return;
    }
    case "status_phone": {
      const phone = parsePhoneInput(text);
      if (!phone) {
        await ctx.reply(FRIENDLY.badPhone, { reply_markup: phoneKeyboard() });
        return;
      }
      await lookupStatus(ctx, phone);
      return;
    }
    default:
      await showMainMenu(ctx, FRIENDLY.generic);
  }
}
