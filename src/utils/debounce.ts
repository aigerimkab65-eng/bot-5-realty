/**
 * Защита от двойного клика: один пользователь не может
 * повторно нажать кнопку чаще, чем раз в windowMs.
 */
const lastClick = new Map<string, number>();

export function isDoubleClick(
  userId: number | string,
  action: string,
  windowMs = 800,
): boolean {
  const key = `${userId}:${action}`;
  const now = Date.now();
  const prev = lastClick.get(key) ?? 0;
  if (now - prev < windowMs) {
    return true;
  }
  lastClick.set(key, now);
  return false;
}

/** Для тестов: очистить память. */
export function clearDebounceMemory(): void {
  lastClick.clear();
}
