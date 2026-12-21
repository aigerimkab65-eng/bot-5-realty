export const SHEET_HEADERS = [
  "ID заявки",
  "Дата/Время",
  "Telegram user ID",
  "Username",
  "Имя",
  "Телефон",
  "Тип (Купить/Снять/Продать)",
  "Район",
  "Бюджет",
  "Комментарий",
  "Статус",
] as const;

export type SheetHeader = (typeof SHEET_HEADERS)[number];

export type OrderData = {
  telegramUserId: number;
  username: string;
  name: string;
  phone: string;
  type: string;
  district: string;
  budget: string;
  comment: string;
};

export type OrderRow = OrderData & {
  id: string;
  createdAt: string;
  status: string;
};

export type OrderStatusResult =
  | { found: true; orders: Array<{ id: string; status: string; type: string; district: string; createdAt: string }> }
  | { found: false; reason: "none" | "privacy" };

/** Минимальный интерфейс Google Sheets API для подмены в тестах. */
export type SheetsApiLike = {
  spreadsheets: {
    get: (params: {
      spreadsheetId: string;
      fields?: string;
    }) => Promise<{ data: { sheets?: Array<{ properties?: { title?: string; sheetId?: number } }> } }>;
    batchUpdate: (params: {
      spreadsheetId: string;
      requestBody: unknown;
    }) => Promise<unknown>;
    values: {
      get: (params: {
        spreadsheetId: string;
        range: string;
      }) => Promise<{ data: { values?: string[][] } }>;
      update: (params: {
        spreadsheetId: string;
        range: string;
        valueInputOption: string;
        requestBody: { values: string[][] };
      }) => Promise<unknown>;
      append: (params: {
        spreadsheetId: string;
        range: string;
        valueInputOption: string;
        insertDataOption?: string;
        requestBody: { values: string[][] };
      }) => Promise<unknown>;
    };
  };
};
