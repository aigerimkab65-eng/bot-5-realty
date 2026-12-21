/**
 * Защита от formula injection в Google Sheets.
 * Убираем ведущие пробелы/табы/невидимые unicode-пробелы,
 * нормализуем fullwidth =＋－＠ → ASCII, затем при необходимости
 * ставим апостроф перед = + - @.
 */

const LEADING_SPACE =
  /^[\s\u00A0\u1680\u2000-\u200B\u202F\u205F\u3000\uFEFF]+/u;

const TRAILING_SPACE =
  /[\s\u00A0\u1680\u2000-\u200B\u202F\u205F\u3000\uFEFF]+$/u;

const FULLWIDTH_FORMULA: Record<string, string> = {
  "\uFF1D": "=", // ＝
  "\uFF0B": "+", // ＋
  "\uFF0D": "-", // －
  "\uFF20": "@", // ＠
};

export function sanitizeSheetCell(value: string, maxLen: number): string {
  let text = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n/g, "\n");

  text = text.replace(LEADING_SPACE, "").replace(TRAILING_SPACE, "");

  const first = text[0];
  if (first && FULLWIDTH_FORMULA[first]) {
    text = FULLWIDTH_FORMULA[first] + text.slice(1);
  }

  if (text.length > maxLen) {
    text = text.slice(0, maxLen);
  }

  if (/^[=+\-@]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}
