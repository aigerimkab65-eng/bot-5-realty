import { agency, env } from "../config.js";
import { normalizePhone, phonesEqual } from "../utils/phone.js";
import { safeErrorMessage } from "../utils/safeError.js";
import { getSheetsClient } from "./client.js";
import { sanitizeSheetCell } from "./sanitize.js";
import {
  SHEET_HEADERS,
  type OrderData,
  type OrderStatusResult,
  type SheetsApiLike,
} from "./types.js";

const DEFAULT_STATUS = "Новая";
const SHEET_TITLE = "Заявки";

type Timing = { timeoutMs: number; maxRetries: number };
let timing: Timing = { timeoutMs: 12_000, maxRetries: 2 };

/** Очередь: append идёт строго по одному, чтобы ID не пересекались. */
let appendChain: Promise<unknown> = Promise.resolve();

/** Только для тестов: укоротить timeout/retry. */
export function setSheetsTimingForTests(next: Partial<Timing>): void {
  timing = {
    timeoutMs: next.timeoutMs ?? timing.timeoutMs,
    maxRetries: next.maxRetries ?? timing.maxRetries,
  };
}

export function resetSheetsTimingForTests(): void {
  timing = { timeoutMs: 12_000, maxRetries: 2 };
}

function spreadsheetId(): string {
  const id = env.sheetId || process.env.GOOGLE_SHEET_ID?.trim() || "";
  if (!id) {
    throw new Error("GOOGLE_SHEET_ID не задан");
  }
  return id;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Google Sheets: timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  const { maxRetries, timeoutMs } = timing;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await sleep(300 * (attempt + 1));
      }
    }
  }
  throw new Error(`Google Sheets failed: ${safeErrorMessage(lastErr)}`);
}

function formatAlmatyDateTime(date = new Date()): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: agency.agency.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

/** Парсит R-0001 → число; иначе 0. */
export function parseRequestId(raw: string): number {
  const m = /^R-(\d+)$/i.exec(raw.trim());
  return m ? Number.parseInt(m[1], 10) : 0;
}

export function formatRequestId(n: number): string {
  if (!Number.isFinite(n) || n < 1) {
    throw new Error("invalid request id number");
  }
  return `R-${String(n).padStart(4, "0")}`;
}

export function nextRequestIdFromValues(values: string[][]): string {
  let max = 0;
  for (let i = 1; i < values.length; i++) {
    const id = values[i]?.[0] ?? "";
    const n = parseRequestId(id);
    if (n > max) max = n;
  }
  return formatRequestId(max + 1);
}

function headersMatch(row: string[] | undefined): boolean {
  if (!row || row.length < SHEET_HEADERS.length) return false;
  return SHEET_HEADERS.every((h, i) => (row[i] ?? "").trim() === h);
}

async function ensureSheetReady(api: SheetsApiLike, sheetId: string): Promise<void> {
  const meta = await withRetry(() =>
    api.spreadsheets.get({
      spreadsheetId: sheetId,
      fields: "sheets.properties(title,sheetId)",
    }),
  );

  const sheets = meta.data.sheets ?? [];
  let tab = sheets.find((s) => s.properties?.title === SHEET_TITLE);
  let numericSheetId = tab?.properties?.sheetId;

  if (!tab) {
    await withRetry(() =>
      api.spreadsheets.batchUpdate({
        spreadsheetId: sheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: SHEET_TITLE } } }],
        },
      }),
    );
    const meta2 = await withRetry(() =>
      api.spreadsheets.get({
        spreadsheetId: sheetId,
        fields: "sheets.properties(title,sheetId)",
      }),
    );
    tab = (meta2.data.sheets ?? []).find((s) => s.properties?.title === SHEET_TITLE);
    numericSheetId = tab?.properties?.sheetId;
  }

  const existing = await withRetry(() =>
    api.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `${SHEET_TITLE}!A1:K1`,
    }),
  );

  if (!headersMatch(existing.data.values?.[0])) {
    await withRetry(() =>
      api.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `${SHEET_TITLE}!A1:K1`,
        valueInputOption: "RAW",
        requestBody: { values: [[...SHEET_HEADERS]] },
      }),
    );
  }

  if (typeof numericSheetId === "number") {
    // Dropdown (data validation) для столбца «Статус» (K)
    await withRetry(() =>
      api.spreadsheets.batchUpdate({
        spreadsheetId: sheetId,
        requestBody: {
          requests: [
            {
              setDataValidation: {
                range: {
                  sheetId: numericSheetId,
                  startRowIndex: 1,
                  startColumnIndex: 10,
                  endColumnIndex: 11,
                },
                rule: {
                  condition: {
                    type: "ONE_OF_LIST",
                    values: agency.statuses.map((s) => ({ userEnteredValue: s })),
                  },
                  showCustomUi: true,
                  strict: true,
                },
              },
            },
          ],
        },
      }),
    );
  }
}

function buildRow(order: OrderData, id: string, createdAt: string): string[] {
  const L = agency.limits;
  return [
    sanitizeSheetCell(id, 16),
    sanitizeSheetCell(createdAt, 40),
    sanitizeSheetCell(String(order.telegramUserId), 20),
    sanitizeSheetCell(order.username || "—", 64),
    sanitizeSheetCell(order.name, L.nameMax),
    sanitizeSheetCell(order.phone, L.phoneMax),
    sanitizeSheetCell(order.type, L.typeMax),
    sanitizeSheetCell(order.district, L.districtMax),
    sanitizeSheetCell(order.budget, L.budgetMax),
    sanitizeSheetCell(order.comment || "—", L.commentMax),
    sanitizeSheetCell(DEFAULT_STATUS, 40),
  ];
}

export type AppendOrderResult = { id: string; createdAt: string };

/**
 * Добавляет заявку в таблицу. Сериализовано (очередь), ID вида R-0001.
 */
export async function appendOrderToSheet(
  orderData: OrderData,
  api: SheetsApiLike = getSheetsClient(),
): Promise<AppendOrderResult> {
  const phone = normalizePhone(orderData.phone);
  if (!phone) {
    throw new Error("Некорректный телефон");
  }

  const run = async (): Promise<AppendOrderResult> => {
    const sheetId = spreadsheetId();
    await ensureSheetReady(api, sheetId);

    const all = await withRetry(() =>
      api.spreadsheets.values.get({
        spreadsheetId: sheetId,
        range: `${SHEET_TITLE}!A:K`,
      }),
    );

    const values = all.data.values ?? [[...SHEET_HEADERS]];
    const id = nextRequestIdFromValues(values);
    const createdAt = formatAlmatyDateTime();
    const row = buildRow({ ...orderData, phone }, id, createdAt);

    await withRetry(() =>
      api.spreadsheets.values.append({
        spreadsheetId: sheetId,
        range: `${SHEET_TITLE}!A:K`,
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [row] },
      }),
    );

    return { id, createdAt };
  };

  const pending = appendChain.then(run, run);
  appendChain = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}

/**
 * Статус заявок по телефону.
 * PRIVACY: отдаём только строки, где Telegram user ID = asker.
 */
export async function getOrderStatusByPhone(
  phone: string,
  telegramUserId: number,
  api: SheetsApiLike = getSheetsClient(),
): Promise<OrderStatusResult> {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    throw new Error("Некорректный телефон");
  }

  const sheetId = spreadsheetId();
  await ensureSheetReady(api, sheetId);

  const all = await withRetry(() =>
    api.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `${SHEET_TITLE}!A:K`,
    }),
  );

  const values = all.data.values ?? [];
  const phoneMatches: Array<{
    id: string;
    status: string;
    type: string;
    district: string;
    createdAt: string;
    ownerId: string;
  }> = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i] ?? [];
    const rowPhone = row[5] ?? "";
    if (!phonesEqual(rowPhone, normalized)) continue;
    phoneMatches.push({
      id: row[0] ?? "",
      createdAt: row[1] ?? "",
      ownerId: String(row[2] ?? "").trim(),
      type: row[6] ?? "",
      district: row[7] ?? "",
      status: row[10] ?? DEFAULT_STATUS,
    });
  }

  if (phoneMatches.length === 0) {
    return { found: false, reason: "none" };
  }

  const mine = phoneMatches.filter(
    (r) => r.ownerId === String(telegramUserId),
  );

  if (mine.length === 0) {
    return { found: false, reason: "privacy" };
  }

  return {
    found: true,
    orders: mine.map(({ id, status, type, district, createdAt }) => ({
      id,
      status,
      type,
      district,
      createdAt,
    })),
  };
}

/** Сброс очереди (только для тестов). */
export function resetAppendQueueForTests(): void {
  appendChain = Promise.resolve();
}
