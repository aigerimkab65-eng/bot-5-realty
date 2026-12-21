import { InlineKeyboard, Keyboard } from "grammy";
import { agency } from "./config.js";

export const BTN = {
  leaveRequest: "Оставить заявку",
  checkStatus: "Проверить статус",
  about: "О компании",
  cancel: "Отмена",
  skipComment: "Пропустить",
  confirmYes: "Подтвердить",
  confirmNo: "Изменить / Отмена",
} as const;

export function mainMenuKeyboard(): Keyboard {
  return new Keyboard()
    .text(BTN.leaveRequest)
    .row()
    .text(BTN.checkStatus)
    .text(BTN.about)
    .resized()
    .persistent();
}

export function cancelKeyboard(): Keyboard {
  return new Keyboard().text(BTN.cancel).resized().persistent();
}

export function typeKeyboard(): Keyboard {
  const kb = new Keyboard();
  for (const t of agency.requestTypes) {
    kb.text(t).row();
  }
  return kb.text(BTN.cancel).resized().persistent();
}

export function districtKeyboard(): Keyboard {
  const kb = new Keyboard();
  const list = agency.districts;
  for (let i = 0; i < list.length; i += 2) {
    kb.text(list[i]!);
    if (list[i + 1]) kb.text(list[i + 1]!);
    kb.row();
  }
  return kb.text(BTN.cancel).resized().persistent();
}

export function budgetKeyboard(): Keyboard {
  const kb = new Keyboard();
  for (const b of agency.budgetRanges) {
    kb.text(b).row();
  }
  return kb.text(BTN.cancel).resized().persistent();
}

export function phoneKeyboard(): Keyboard {
  return new Keyboard()
    .requestContact("📱 Отправить контакт")
    .row()
    .text(BTN.cancel)
    .resized()
    .persistent();
}

export function commentKeyboard(): Keyboard {
  return new Keyboard()
    .text(BTN.skipComment)
    .row()
    .text(BTN.cancel)
    .resized()
    .persistent();
}

export function confirmKeyboard(): Keyboard {
  return new Keyboard()
    .text(BTN.confirmYes)
    .row()
    .text(BTN.confirmNo)
    .resized()
    .persistent();
}

/** Скрыть reply-клавиатуру. */
export function removeKeyboard(): { remove_keyboard: true } {
  return { remove_keyboard: true };
}

export function statusResultHint(): InlineKeyboard {
  return new InlineKeyboard().text("В меню", "menu:home");
}
