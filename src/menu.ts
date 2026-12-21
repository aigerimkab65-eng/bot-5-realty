import { BTN } from "./keyboards.js";

/** Действия главного меню (кнопки всегда перехватываются, даже внутри FSM). */
export type MainMenuAction = "leaveRequest" | "checkStatus" | "about";

/**
 * Если текст — кнопка главного меню, вернуть действие.
 * Иначе null (это обычный ввод воронки / неизвестный текст).
 */
export function resolveMainMenuAction(text: string): MainMenuAction | null {
  const t = text.trim();
  if (t === BTN.leaveRequest) return "leaveRequest";
  if (t === BTN.checkStatus) return "checkStatus";
  if (t === BTN.about) return "about";
  return null;
}

export function isMainMenuButton(text: string): boolean {
  return resolveMainMenuAction(text) !== null;
}
