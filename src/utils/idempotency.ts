import type { OrderData } from "../sheets/types.js";

/** Короткое окно: повтор той же подтверждённой заявки не создаёт новую строку. */
export const IDEMPOTENCY_WINDOW_MS = 60_000;

export type IdempotentAppendResult = {
  id: string;
  createdAt: string;
  deduped: boolean;
};

type Entry = {
  fingerprint: string;
  id: string;
  createdAt: string;
  exp: number;
};

const recentByUser = new Map<number, Entry>();

export function orderFingerprint(order: OrderData): string {
  return [
    String(order.telegramUserId),
    order.phone.trim(),
    order.type.trim(),
    order.district.trim(),
    order.budget.trim(),
    order.name.trim(),
    (order.comment ?? "").trim(),
  ].join("\u0001");
}

export function rememberIdempotentSuccess(
  order: OrderData,
  id: string,
  createdAt: string,
  now = Date.now(),
): void {
  recentByUser.set(order.telegramUserId, {
    fingerprint: orderFingerprint(order),
    id,
    createdAt,
    exp: now + IDEMPOTENCY_WINDOW_MS,
  });
}

/** Если тот же пользователь только что отправил ту же заявку — вернуть прошлый результат. */
export function findIdempotentHit(
  order: OrderData,
  now = Date.now(),
): IdempotentAppendResult | null {
  const prev = recentByUser.get(order.telegramUserId);
  if (!prev) return null;
  if (prev.exp < now) {
    recentByUser.delete(order.telegramUserId);
    return null;
  }
  if (prev.fingerprint !== orderFingerprint(order)) {
    return null;
  }
  return { id: prev.id, createdAt: prev.createdAt, deduped: true };
}

export function clearIdempotencyForTests(): void {
  recentByUser.clear();
}
