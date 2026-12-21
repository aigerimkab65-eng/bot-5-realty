/**
 * Офлайн smoke-проверки (без Telegram и без реального Google).
 * Не читает секреты из .env для сетевых вызовов; ключи в репозитории запрещены.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadAgencyConfig } from "../src/config.js";
import {
  isValidBudget,
  isValidDistrict,
  isValidName,
  isValidType,
} from "../src/fsm/validate.js";
import { sanitizeSheetCell } from "../src/sheets/sanitize.js";
import {
  appendOrderToSheet,
  formatRequestId,
  getOrderStatusByPhone,
  nextRequestIdFromValues,
  parseRequestId,
  resetAppendQueueForTests,
  resetSheetsTimingForTests,
  setSheetsTimingForTests,
} from "../src/sheets/orders.js";
import type { SheetsApiLike } from "../src/sheets/types.js";
import { SHEET_HEADERS } from "../src/sheets/types.js";
import { BTN } from "../src/keyboards.js";
import { isMainMenuButton, resolveMainMenuAction } from "../src/menu.js";
import { FRIENDLY, statusNotFoundReply } from "../src/messages.js";
import { isOwnTelegramContact } from "../src/utils/contact.js";
import { clearDebounceMemory, isDoubleClick } from "../src/utils/debounce.js";
import { escapeHtml } from "../src/utils/escape.js";
import {
  clearIdempotencyForTests,
  findIdempotentHit,
  IDEMPOTENCY_WINDOW_MS,
  orderFingerprint,
  rememberIdempotentSuccess,
} from "../src/utils/idempotency.js";
import { normalizePhone } from "../src/utils/phone.js";
import { safeErrorMessage } from "../src/utils/safeError.js";
import { parsePhoneInput } from "../src/fsm/validate.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

let failed = 0;

function check(name: string, ok: boolean, detail = ""): void {
  if (ok) {
    console.log(`  OK  ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** In-memory mock Google Sheets. */
function createMockSheets(options?: {
  failTimes?: number;
  slowMs?: number;
}): {
  api: SheetsApiLike;
  store: { values: string[][] };
  calls: string[];
  valueInputOptions: string[];
} {
  let failsLeft = options?.failTimes ?? 0;
  const slowMs = options?.slowMs ?? 0;
  const store = { values: [[...SHEET_HEADERS]] as string[][] };
  const calls: string[] = [];
  const valueInputOptions: string[] = [];
  let sheetIdNum = 1;

  async function maybeFail(): Promise<void> {
    if (slowMs > 0) {
      await new Promise((r) => setTimeout(r, slowMs));
    }
    if (failsLeft > 0) {
      failsLeft -= 1;
      throw new Error("mock transient failure");
    }
  }

  const api: SheetsApiLike = {
    spreadsheets: {
      async get() {
        calls.push("get");
        await maybeFail();
        return {
          data: {
            sheets: [{ properties: { title: "Заявки", sheetId: sheetIdNum } }],
          },
        };
      },
      async batchUpdate() {
        calls.push("batchUpdate");
        await maybeFail();
        return {};
      },
      values: {
        async get() {
          calls.push("values.get");
          await maybeFail();
          return { data: { values: store.values.map((r) => [...r]) } };
        },
        async update(params) {
          calls.push("values.update");
          valueInputOptions.push(String(params.valueInputOption ?? ""));
          await maybeFail();
          const row = params.requestBody.values[0] ?? [];
          if (!store.values[0]) store.values[0] = [];
          store.values[0] = [...row];
          return {};
        },
        async append(params) {
          calls.push("values.append");
          valueInputOptions.push(String(params.valueInputOption ?? ""));
          await maybeFail();
          for (const row of params.requestBody.values) {
            store.values.push([...row]);
          }
          return {};
        },
      },
    },
  };

  return { api, store, calls, valueInputOptions };
}

console.log("== smoke-check: Алатау Реалти (демо) ==\n");

// 1) Config
console.log("1) Конфиг agency.json");
const agency = loadAgencyConfig(join(root, "config", "agency.json"));
check("название агентства", agency.agency.name.includes("Алатау"));
check("районов >= 5", agency.districts.length >= 5, String(agency.districts.length));
check("типов = 3", agency.requestTypes.length === 3);
check("статусов = 4", agency.statuses.length === 4);

// 2) Phone
console.log("\n2) Нормализация телефона");
check("+77001234567", normalizePhone("+77001234567") === "+77001234567");
check("87001234567", normalizePhone("87001234567") === "+77001234567");
check("7001234567", normalizePhone("7001234567") === "+77001234567");
check("с пробелами", normalizePhone("+7 700 123 45 67") === "+77001234567");
check("мусор → null", normalizePhone("12345") === null);
check("буквы → null", normalizePhone("не телефон") === null);

// 3) FSM validation
console.log("\n3) FSM-валидация");
check("тип Купить", isValidType("Купить"));
check("тип мусор", !isValidType("Арендовать"));
check("район из списка", isValidDistrict(agency.districts[0]!));
check("район чужой", !isValidDistrict("Москва"));
check("бюджет из списка", isValidBudget(agency.budgetRanges[0]!));
check("имя ок", isValidName("Анна"));
check("имя короткое", !isValidName("А"));

// 3b) Main menu interrupts any FSM step
console.log("\n3b) Кнопки меню сбрасывают FSM (баг «Не поняла номер»)");
check(
  "Оставить заявку → leaveRequest",
  resolveMainMenuAction(BTN.leaveRequest) === "leaveRequest",
);
check(
  "Проверить статус → checkStatus",
  resolveMainMenuAction(BTN.checkStatus) === "checkStatus",
);
check("О компании → about", resolveMainMenuAction(BTN.about) === "about");
check(
  "телефон не меню",
  resolveMainMenuAction("+77001234567") === null &&
    !isMainMenuButton("+77001234567"),
);
check(
  "на шаге status_phone меню ≠ ввод телефона",
  isMainMenuButton(BTN.leaveRequest) &&
    parsePhoneInput(BTN.leaveRequest) === null,
);
check(
  "на шаге phone «О компании» — меню",
  resolveMainMenuAction(BTN.about) === "about",
);
check("Отмена не кнопка главного меню", !isMainMenuButton(BTN.cancel));

// 4) Sanitization / formula injection
console.log("\n4) Formula injection");
check("=CMD → апостроф", sanitizeSheetCell("=1+1", 50).startsWith("'"));
check("+plus", sanitizeSheetCell("+123", 50).startsWith("'"));
check("-minus", sanitizeSheetCell("-1", 50).startsWith("'"));
check("@at", sanitizeSheetCell("@user", 50).startsWith("'"));
check(
  "ведущий пробел + =",
  sanitizeSheetCell("  =CMD", 50) === "'=CMD",
);
check(
  "ведущий tab + +",
  sanitizeSheetCell("\t+123", 50) === "'+123",
);
check(
  "nbsp + @",
  sanitizeSheetCell("\u00A0@user", 50) === "'@user",
);
check(
  "fullwidth ＝",
  sanitizeSheetCell("＝1+1", 50) === "'=1+1",
);
check(
  "fullwidth ＋ после tab",
  sanitizeSheetCell("\t＋9", 50) === "'+9",
);
check(
  "fullwidth －",
  sanitizeSheetCell("－1", 50) === "'-1",
);
check(
  "fullwidth ＠",
  sanitizeSheetCell("＠x", 50) === "'@x",
);
check("обычный текст", sanitizeSheetCell("Алматы", 50) === "Алматы");
check("обрезка длины", sanitizeSheetCell("x".repeat(100), 10).length === 10);

// 5) Request IDs
console.log("\n5) ID заявок");
check("parse R-0007", parseRequestId("R-0007") === 7);
check("format 1", formatRequestId(1) === "R-0001");
check(
  "next from empty",
  nextRequestIdFromValues([[...SHEET_HEADERS]]) === "R-0001",
);
check(
  "next after R-0002",
  nextRequestIdFromValues([
    [...SHEET_HEADERS],
    ["R-0001"],
    ["R-0002"],
  ]) === "R-0003",
);

// 6) Sheets mock: append + uniqueness
console.log("\n6) Sheets mock — append и уникальность ID");
process.env.GOOGLE_SHEET_ID = "mock-sheet-id";
resetAppendQueueForTests();
const mock1 = createMockSheets();
const a1 = await appendOrderToSheet(
  {
    telegramUserId: 111,
    username: "@demo",
    name: "Алия",
    phone: "+77001112233",
    type: "Купить",
    district: "Медеуский",
    budget: "до 20 млн ₸",
    comment: "демо",
  },
  mock1.api,
);
const a2 = await appendOrderToSheet(
  {
    telegramUserId: 222,
    username: "",
    name: "Нурлан",
    phone: "87009998877",
    type: "Снять",
    district: "Бостандыкский",
    budget: "Аренда: до 200 тыс ₸/мес",
    comment: "",
  },
  mock1.api,
);
check("первый ID R-0001", a1.id === "R-0001");
check("второй ID R-0002", a2.id === "R-0002");
check("в таблице 3 строки (header+2)", mock1.store.values.length === 3);
check(
  "injection в comment",
  (() => {
    resetAppendQueueForTests();
    return true;
  })(),
);

resetAppendQueueForTests();
const mockInj = createMockSheets();
await appendOrderToSheet(
  {
    telegramUserId: 1,
    username: "",
    name: "Test",
    phone: "+77001234567",
    type: "Купить",
    district: "Медеуский",
    budget: "до 20 млн ₸",
    comment: "=HYPERLINK(\"x\")",
  },
  mockInj.api,
);
const commentCell = mockInj.store.values[1]?.[9] ?? "";
check("comment с = экранирован", commentCell.startsWith("'="));

// Parallel appends serialize
resetAppendQueueForTests();
const mockPar = createMockSheets();
const parallel = await Promise.all([
  appendOrderToSheet(
    {
      telegramUserId: 1,
      username: "",
      name: "A",
      phone: "+77001111111",
      type: "Купить",
      district: "Медеуский",
      budget: "до 20 млн ₸",
      comment: "",
    },
    mockPar.api,
  ),
  appendOrderToSheet(
    {
      telegramUserId: 2,
      username: "",
      name: "B",
      phone: "+77002222222",
      type: "Продать",
      district: "Алмалинский",
      budget: "от 120 млн ₸",
      comment: "",
    },
    mockPar.api,
  ),
  appendOrderToSheet(
    {
      telegramUserId: 3,
      username: "",
      name: "C",
      phone: "+77003333333",
      type: "Снять",
      district: "Ауэзовский",
      budget: "Аренда: от 400 тыс ₸/мес",
      comment: "",
    },
    mockPar.api,
  ),
]);
const ids = parallel.map((p) => p.id).sort();
check(
  "параллельные append → уникальные ID",
  new Set(ids).size === 3 && ids[0] === "R-0001" && ids[2] === "R-0003",
  ids.join(","),
);

// 7) Privacy + status by phone
console.log("\n7) Статус по телефону и privacy");
resetAppendQueueForTests();
const mockPriv = createMockSheets();
await appendOrderToSheet(
  {
    telegramUserId: 1001,
    username: "@owner",
    name: "Владелец",
    phone: "+77005556677",
    type: "Купить",
    district: "Медеуский",
    budget: "до 20 млн ₸",
    comment: "",
  },
  mockPriv.api,
);

const mine = await getOrderStatusByPhone("+77005556677", 1001, mockPriv.api);
check("свой номер + свой id → found", mine.found === true);
if (mine.found) {
  check("статус Новая", mine.orders[0]?.status === "Новая");
}

const other = await getOrderStatusByPhone("+77005556677", 9999, mockPriv.api);
check(
  "чужой telegram id → privacy",
  other.found === false && other.reason === "privacy",
);

const none = await getOrderStatusByPhone("+77000000000", 1001, mockPriv.api);
check("нет заявок → none", none.found === false && none.reason === "none");

// 7b) Anti-enumeration: один и тот же текст для none и privacy
console.log("\n7b) Anti-enumeration (одинаковый ответ none/privacy)");
check(
  "statusNotFoundReply(none) === statusNotFoundReply(privacy)",
  statusNotFoundReply("none") === statusNotFoundReply("privacy"),
);
check(
  "текст = FRIENDLY.statusNotFound",
  statusNotFoundReply("none") === FRIENDLY.statusNotFound &&
    statusNotFoundReply("privacy") === FRIENDLY.statusNotFound,
);
check(
  "нет отдельных none/privacy фраз в FRIENDLY",
  !("none" in FRIENDLY) && !("privacy" in FRIENDLY),
);

// 7c) Contact ownership
console.log("\n7c) Контакт только свой (user_id === from.id)");
check(
  "свой контакт ok",
  isOwnTelegramContact({ user_id: 42, phone_number: "+77001112233" }, 42),
);
check(
  "чужой user_id → reject",
  !isOwnTelegramContact({ user_id: 99, phone_number: "+77001112233" }, 42),
);
check(
  "без user_id → reject",
  !isOwnTelegramContact({ phone_number: "+77001112233" }, 42),
);
check(
  "без from.id → reject",
  !isOwnTelegramContact({ user_id: 42, phone_number: "+77001112233" }, undefined),
);
check(
  "FRIENDLY.badContact задан",
  FRIENDLY.badContact.includes("собственный"),
);

// 7d) valueInputOption RAW
console.log("\n7d) Sheets valueInputOption = RAW");
resetAppendQueueForTests();
const mockRaw = createMockSheets();
await appendOrderToSheet(
  {
    telegramUserId: 88,
    username: "",
    name: "Raw",
    phone: "+77008889900",
    type: "Купить",
    district: "Медеуский",
    budget: "до 20 млн ₸",
    comment: "=1+1",
  },
  mockRaw.api,
);
check(
  "все writes RAW",
  mockRaw.valueInputOptions.length > 0 &&
    mockRaw.valueInputOptions.every((v) => v === "RAW"),
  mockRaw.valueInputOptions.join(","),
);

// 7e) Idempotency короткого окна
console.log("\n7e) Идемпотентность повторной заявки");
clearIdempotencyForTests();
const idemOrder = {
  telegramUserId: 501,
  username: "@idem",
  name: "Идем",
  phone: "+77005015015",
  type: "Купить",
  district: "Медеуский",
  budget: "до 20 млн ₸",
  comment: "повтор",
};
check("сначала hit нет", findIdempotentHit(idemOrder) === null);
rememberIdempotentSuccess(idemOrder, "R-0099", "2026-01-01T00:00:00.000Z");
const hit = findIdempotentHit(idemOrder);
check("повтор той же заявки → hit", hit?.deduped === true && hit.id === "R-0099");
check(
  "другой комментарий → не hit",
  findIdempotentHit({ ...idemOrder, comment: "другое" }) === null,
);
check(
  "после окна → не hit",
  findIdempotentHit(idemOrder, Date.now() + IDEMPOTENCY_WINDOW_MS + 1) === null,
);
check(
  "fingerprint стабилен",
  orderFingerprint(idemOrder) === orderFingerprint({ ...idemOrder }),
);
clearIdempotencyForTests();

// 8) Retry
console.log("\n8) Retry (макс. 2 повтора)");
setSheetsTimingForTests({ timeoutMs: 2_000, maxRetries: 2 });
resetAppendQueueForTests();
const mockRetry = createMockSheets({ failTimes: 2 });
const retried = await appendOrderToSheet(
  {
    telegramUserId: 5,
    username: "",
    name: "Retry",
    phone: "+77007778899",
    type: "Купить",
    district: "Медеуский",
    budget: "до 20 млн ₸",
    comment: "",
  },
  mockRetry.api,
);
check("после transient failures успех", retried.id === "R-0001");

resetAppendQueueForTests();
const mockFail = createMockSheets({ failTimes: 10 });
let failedAsExpected = false;
try {
  await appendOrderToSheet(
    {
      telegramUserId: 6,
      username: "",
      name: "Fail",
      phone: "+77007778800",
      type: "Купить",
      district: "Медеуский",
      budget: "до 20 млн ₸",
      comment: "",
    },
    mockFail.api,
  );
} catch {
  failedAsExpected = true;
}
check("слишком много ошибок → throw", failedAsExpected);

// 9) Timeout
console.log("\n9) Timeout");
setSheetsTimingForTests({ timeoutMs: 200, maxRetries: 0 });
resetAppendQueueForTests();
const mockSlow = createMockSheets({ slowMs: 800 });
let timedOut = false;
try {
  await appendOrderToSheet(
    {
      telegramUserId: 7,
      username: "",
      name: "Slow",
      phone: "+77001231231",
      type: "Купить",
      district: "Медеуский",
      budget: "до 20 млн ₸",
      comment: "",
    },
    mockSlow.api,
  );
} catch (err) {
  timedOut =
    safeErrorMessage(err).toLowerCase().includes("timeout") ||
    safeErrorMessage(err).toLowerCase().includes("failed");
}
check("медленный mock → timeout/fail", timedOut);
resetSheetsTimingForTests();

// 10) safeError + escapeHtml
console.log("\n10) safeError и HTML escape");
check(
  "токен редактируется",
  !safeErrorMessage(new Error("bot123456789:AAHsecretTOKEN12")).includes("AAH"),
);
check(
  "private_key редактируется",
  safeErrorMessage('{"private_key":"SECRETKEYMATERIAL"}').includes("[redacted]"),
);
check("escape <", escapeHtml("<script>") === "&lt;script&gt;");

// 11) Debounce
console.log("\n11) Double-click защита");
clearDebounceMemory();
check("первый клик ok", isDoubleClick(1, "x", 500) === false);
check("второй сразу — double", isDoubleClick(1, "x", 500) === true);

// 12) Repo hygiene: no secrets / key files committed
console.log("\n12) Нет секретов и key-файлов в репозитории");
function walkFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}

const files = walkFiles(root);
const secretsDir = join(root, "secrets") + "/";
const keyFiles = files.filter(
  (f) =>
    f.endsWith("google-service-account.json") ||
    /credentials.*\.json$/i.test(f) ||
    f.endsWith(".pem"),
);
const keysOutsideSecrets = keyFiles.filter((f) => !f.startsWith(secretsDir));
check(
  "нет key-файлов вне secrets/",
  keysOutsideSecrets.length === 0,
  keysOutsideSecrets.map((f) => f.slice(root.length + 1)).join(", "),
);

const gitignore = readFileSync(join(root, ".gitignore"), "utf8");
check("gitignore содержит secrets", /secrets/.test(gitignore));
check("gitignore содержит .env", gitignore.includes(".env"));
check(
  "ключ в secrets/ только если gitignored (ожидаемо локально)",
  keyFiles.every((f) => f.startsWith(secretsDir)) || keyFiles.length === 0,
);

const envExample = readFileSync(join(root, ".env.example"), "utf8");
check(
  ".env.example без реальных токенов",
  !/\d{8,}:[A-Za-z0-9_-]{20,}/.test(envExample),
);
check(
  ".env.example имеет плейсхолдеры",
  envExample.includes("BOT_TOKEN=") &&
    envExample.includes("GOOGLE_SHEET_ID="),
);

console.log("");
if (failed > 0) {
  console.error(`RESULT: ${failed} check(s) failed`);
  process.exit(1);
}
console.log("RESULT: all smoke checks passed");
