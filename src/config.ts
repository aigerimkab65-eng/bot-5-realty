import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const projectRoot = join(__dirname, "..");

loadEnv({ path: join(projectRoot, ".env") });

export type AgencyConfig = {
  agency: {
    name: string;
    city: string;
    timezone: string;
    about: string;
  };
  requestTypes: string[];
  districts: string[];
  budgetRanges: string[];
  statuses: string[];
  limits: {
    nameMax: number;
    phoneMax: number;
    commentMax: number;
    districtMax: number;
    budgetMax: number;
    typeMax: number;
  };
};

export function loadAgencyConfig(path = join(projectRoot, "config", "agency.json")): AgencyConfig {
  const raw = JSON.parse(readFileSync(path, "utf8")) as AgencyConfig;
  if (!raw.agency?.name || !Array.isArray(raw.districts) || raw.districts.length === 0) {
    throw new Error("config/agency.json: некорректная структура");
  }
  return raw;
}

export const agency = loadAgencyConfig();

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Нет переменной ${name}. Скопируйте .env.example в .env и заполните значения.`,
    );
  }
  return value;
}

function resolveKeyPath(raw: string): string {
  return isAbsolute(raw) ? raw : resolve(projectRoot, raw);
}

export const env = {
  botToken: process.env.BOT_TOKEN?.trim() ?? "",
  adminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() ?? "",
  sheetId: process.env.GOOGLE_SHEET_ID?.trim() ?? "",
  keyPathRaw: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH?.trim() ?? "",
};

export function getServiceAccountKeyPath(): string {
  const raw =
    process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH?.trim() ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() ||
    "";
  if (!raw) {
    throw new Error("Нет GOOGLE_SERVICE_ACCOUNT_KEY_PATH");
  }
  return resolveKeyPath(raw);
}

/** Проверка окружения перед запуском бота (не для smoke-тестов). */
export function assertRuntimeEnv(): void {
  requireEnv("BOT_TOKEN");
  requireEnv("TELEGRAM_ADMIN_CHAT_ID");
  requireEnv("GOOGLE_SHEET_ID");
  requireEnv("GOOGLE_SERVICE_ACCOUNT_KEY_PATH");

  const keyPath = getServiceAccountKeyPath();
  process.env.GOOGLE_APPLICATION_CREDENTIALS = keyPath;

  if (!existsSync(keyPath)) {
    throw new Error(
      "Файл ключа service account не найден. См. docs/google-setup.md",
    );
  }

  // Не логируем содержимое — только проверяем, что это похоже на JSON-объект
  const preview = readFileSync(keyPath, "utf8").trim();
  if (!preview.startsWith("{") || !preview.includes("client_email")) {
    throw new Error("Файл ключа не похож на JSON service account");
  }
}
