import { google } from "googleapis";
import { getServiceAccountKeyPath } from "../config.js";
import type { SheetsApiLike } from "./types.js";

let cached: SheetsApiLike | null = null;

/** Создаёт клиент Google Sheets через service account (робот-аккаунт). */
export function createSheetsClient(): SheetsApiLike {
  const keyFile = getServiceAccountKeyPath();
  process.env.GOOGLE_APPLICATION_CREDENTIALS = keyFile;

  const auth = new google.auth.GoogleAuth({
    keyFile,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const sheets = google.sheets({ version: "v4", auth });
  return sheets as unknown as SheetsApiLike;
}

export function getSheetsClient(): SheetsApiLike {
  if (!cached) {
    cached = createSheetsClient();
  }
  return cached;
}

/** Для тестов: подставить mock. */
export function setSheetsClientForTests(client: SheetsApiLike | null): void {
  cached = client;
}
