import { agency } from "./config.js";
import type { FunnelDraft } from "./fsm/session.js";
import { escapeHtml } from "./utils/escape.js";

export function greetingHtml(): string {
  return [
    `👋 Добро пожаловать в <b>${escapeHtml(agency.agency.name)}</b>!`,
    "",
    "Это <i>демо</i>-бот: данные вымышленные, реальных сделок нет.",
    "Выберите действие в меню ниже.",
  ].join("\n");
}

export function aboutHtml(): string {
  return [
    `<b>${escapeHtml(agency.agency.name)}</b>`,
    `Город: ${escapeHtml(agency.agency.city)}`,
    "",
    escapeHtml(agency.agency.about),
  ].join("\n");
}

export function draftSummaryHtml(draft: FunnelDraft): string {
  return [
    "<b>Проверьте заявку:</b>",
    `Тип: <b>${escapeHtml(draft.type ?? "—")}</b>`,
    `Район: <b>${escapeHtml(draft.district ?? "—")}</b>`,
    `Бюджет: <b>${escapeHtml(draft.budget ?? "—")}</b>`,
    `Имя: <b>${escapeHtml(draft.name ?? "—")}</b>`,
    `Телефон: <b>${escapeHtml(draft.phone ?? "—")}</b>`,
    `Комментарий: <b>${escapeHtml(draft.comment?.trim() ? draft.comment : "—")}</b>`,
    "",
    "Нажмите «Подтвердить» или «Изменить / Отмена».",
  ].join("\n");
}

export function clientConfirmHtml(id: string): string {
  return [
    "✅ Заявка принята!",
    `Номер заявки: <code>${escapeHtml(id)}</code>`,
    "",
    "Менеджер свяжется с вами. Статус можно проверить кнопкой «Проверить статус».",
    "",
    "<i>Демо: заявка записана в учебную Google-таблицу.</i>",
  ].join("\n");
}

export function adminLeadHtml(params: {
  id: string;
  createdAt: string;
  fromLabel: string;
  telegramUserId: number;
  draft: FunnelDraft;
}): string {
  const d = params.draft;
  return [
    `🏠 <b>Новая заявка ${escapeHtml(params.id)}</b>`,
    `Агентство: ${escapeHtml(agency.agency.name)}`,
    `Когда: ${escapeHtml(params.createdAt)}`,
    `Клиент: ${escapeHtml(params.fromLabel)}`,
    `Telegram ID: <code>${params.telegramUserId}</code>`,
    "",
    `Тип: ${escapeHtml(d.type ?? "—")}`,
    `Район: ${escapeHtml(d.district ?? "—")}`,
    `Бюджет: ${escapeHtml(d.budget ?? "—")}`,
    `Имя: ${escapeHtml(d.name ?? "—")}`,
    `Телефон: ${escapeHtml(d.phone ?? "—")}`,
    `Комментарий: ${escapeHtml(d.comment?.trim() ? d.comment : "—")}`,
    `Статус: Новая`,
  ].join("\n");
}

export function statusListHtml(
  orders: Array<{
    id: string;
    status: string;
    type: string;
    district: string;
    createdAt: string;
  }>,
): string {
  const lines = ["📋 <b>Ваши заявки:</b>", ""];
  for (const o of orders) {
    lines.push(
      `• <code>${escapeHtml(o.id)}</code> — <b>${escapeHtml(o.status)}</b>`,
      `  ${escapeHtml(o.type)} · ${escapeHtml(o.district)}`,
      `  ${escapeHtml(o.createdAt)}`,
      "",
    );
  }
  return lines.join("\n").trimEnd();
}

export const FRIENDLY = {
  cancelled: "Заявка отменена. Вы в главном меню.",
  askType: "Что вы хотите сделать? Выберите тип:",
  askDistrict: "Выберите район Алматы:",
  askBudget: "Выберите диапазон бюджета:",
  askName: "Как к вам обращаться? Напишите имя:",
  askPhone:
    "Укажите телефон. Нажмите «Отправить контакт» или введите номер вручную (+7…):",
  askComment: "Комментарий (по желанию) или нажмите «Пропустить»:",
  askStatusPhone:
    "Отправьте контакт или введите номер телефона, по которому оставляли заявку:",
  badType: "Пожалуйста, выберите тип кнопкой ниже.",
  badDistrict: "Пожалуйста, выберите район из списка.",
  badBudget: "Пожалуйста, выберите бюджет кнопкой ниже.",
  badName: "Имя слишком короткое или длинное. Напишите ещё раз (2–80 символов).",
  badPhone:
    "Не поняла номер. Пример: +77001234567 или 87001234567. Или нажмите «Отправить контакт».",
  badComment: "Комментарий слишком длинный (макс. 500 символов). Сократите или нажмите «Пропустить».",
  /** Один и тот же текст для «номера нет» и «номер чужой» — без enumeration. */
  statusNotFound:
    "не нашли заявок на ваш номер от вашего аккаунта",
  badContact:
    "Нужен ваш собственный контакт. Нажмите «Отправить контакт» ещё раз или введите номер вручную.",
  saveError: "Не удалось сохранить заявку. Попробуйте позже.",
  statusError: "Не удалось проверить статус. Попробуйте позже.",
  generic: "Что-то пошло не так. Попробуйте ещё раз или нажмите /start.",
  alreadySaved: "Эта заявка уже принята. Номер:",
} as const;

/** Ответ при отсутствии своих заявок — одинаковый для none и privacy. */
export function statusNotFoundReply(
  _reason: "none" | "privacy" = "none",
): string {
  return FRIENDLY.statusNotFound;
}
