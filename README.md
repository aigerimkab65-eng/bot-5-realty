# bot-5-realty — Алатау Реалти (демо)

Telegram-бот заявок на недвижимость с записью в **Google Sheets** через официальный API и **service account** (сервис-аккаунт).

Стек: **Node.js** + **TypeScript** (strict) + **grammY** (long polling / долгий опрос). Без деплоя на сервер — запуск на вашем Mac.

> Все данные вымышленные. Это учебный проект.

## Что умеет бот

1. `/start` — приветствие и меню: «Оставить заявку», «Проверить статус», «О компании»
2. Воронка заявки (FSM / конечный автомат): тип → район → бюджет → имя → телефон → комментарий → подтверждение
3. После подтверждения — строка в таблице, ID вида `R-0001`, карточка админу
4. «Проверить статус» — только свои заявки (совпадение телефона **и** Telegram user ID)
5. `/myid` — ваш chat id

## Быстрый старт

```bash
cd ~/Desktop/bots-practice/bot-5-realty
npm install
cp .env.example .env   # если ещё нет .env
# заполните .env сами (токен, sheet id, путь к ключу)
npm run check          # smoke + typecheck
npm start              # запуск бота
```

## Переменные в `.env`

Образец лежит в `.env.example`. Там только заглушки.

| Переменная | Что это | Пример в `.env.example` |
| --- | --- | --- |
| `BOT_TOKEN` | Токен бота от @BotFather | `your_telegram_bot_token_here` |
| `TELEGRAM_ADMIN_CHAT_ID` | Chat id администратора. Узнать: `/myid` | `your_telegram_chat_id_here` |
| `GOOGLE_SHEET_ID` | ID таблицы Google Sheets | `your_google_sheet_id_here` |
| `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` | Путь к JSON-ключу service account | `./secrets/google-service-account.json` |

JSON-ключ хранится в папке `secrets/`. Эта папка и файл `.env` не входят в репозиторий.

## Демо-данные

В `config/agency.json` описано вымышленное агентство «Алатау Реалти (демо)». Районы и диапазоны бюджета используются для учебной воронки. Реальных заявок клиентов в репозитории нет.

## Что заполнить сами

1. **BotFather** — новый бот и токен → см. [docs/botfather-setup.md](docs/botfather-setup.md)
2. **Google Sheet + Cloud + JSON-ключ** → см. [docs/google-setup.md](docs/google-setup.md)
3. Файл ключа: только `secrets/google-service-account.json` (в gitignore)
4. Поля в `.env`: `BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_KEY_PATH`

## Структура

```
.env.example           — список переменных с заглушками
.gitignore             — файлы, которые не попадают в git
package.json           — зависимости и команды запуска
config/agency.json     — районы, бюджеты, лимиты
src/bot.ts             — маршруты grammY
src/fsm/               — состояния воронки
src/sheets/            — Google Sheets (append + статус)
docs/                  — пошаговые гайды
scripts/smoke-check.ts — офлайн-проверки
secrets/               — локальный JSON-ключ, в git не попадает
```

## Скрипты

| Команда | Что делает |
| --- | --- |
| `npm start` | Запуск бота |
| `npm run dev` | Запуск с автоперезапуском |
| `npm run typecheck` / `npm run lint` | Проверка TypeScript |
| `npm run smoke` | Офлайн smoke-тесты |
| `npm run check` | smoke + typecheck |

## Известные ограничения (не production)

Это демо на Mac, без серверного деплоя. Осознанно остаются ограничения:

1. **Бот без супервизора** — процесс `npm start` / long polling на вашем Mac. После сна Mac, обрыва сети или остановки терминала бот может замолчать; нужен ручной перезапуск (или позже launchd/pm2).
2. **Сессии FSM в памяти процесса** — незавершённая воронка сбрасывается при рестарте.
3. **Уникальность ID `R-…` только внутри одного процесса** — очередь append сериализует запись в одном Node-процессе; два параллельных `npm start` могут дать гонку ID.
4. **Service account = Editor на всю таблицу** — робот может читать/менять весь spreadsheet, не только «свои» ячейки.
5. **Ручные правки менеджера** — смена заголовков, порядка столбцов, имени листа «Заявки» или Telegram user ID может сломать поиск статуса и запись; бот при старте записи может перезаписать эталонную шапку.
