/**
 * Нормализация телефона Казахстана к виду +7XXXXXXXXXX.
 * Принимает: +7…, 8…, 7…, цифры без кода.
 */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");

  let national = "";
  if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    national = digits.slice(1);
  } else if (digits.length === 10) {
    national = digits;
  } else {
    return null;
  }

  // Мобильные KZ обычно начинаются с 7; допускаем и городские для демо
  if (!/^\d{10}$/.test(national)) {
    return null;
  }

  return `+7${national}`;
}

export function phonesEqual(a: string, b: string): boolean {
  const na = normalizePhone(a);
  const nb = normalizePhone(b);
  return Boolean(na && nb && na === nb);
}
