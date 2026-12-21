# Настройка Google Sheets для бота (простая инструкция)

Нужны: браузер, ваш Google-аккаунт. Бот пишет заявки в таблицу через **service account** (сервис-аккаунт / «робот-аккаунт») — это не Apps Script.

> Секретный JSON-ключ **никогда** не вставляйте в чат и не коммитьте в git. Кладите файл только в папку `secrets/` проекта.

---

## Шаг 1. Создайте Google-таблицу

1. Откройте [https://sheets.google.com](https://sheets.google.com)
2. Нажмите **Пустой файл** (Blank)
3. Вверху переименуйте таблицу, например: `Алатау Реалти — заявки (демо)`
4. Скопируйте **ID таблицы** из адресной строки:
   - URL выглядит так: `https://docs.google.com/spreadsheets/d/ВОТ_ЭТОТ_КУСОК/edit`
   - Скопируйте кусок между `/d/` и `/edit`
5. Вставьте его в файл `.env` проекта в строку `GOOGLE_SHEET_ID=`

Лист «Заявки» и заголовки бот создаст сам при первой записи.

---

## Шаг 2. Google Cloud Console — проект и API

1. Откройте [https://console.cloud.google.com](https://console.cloud.google.com)
2. Сверху нажмите выбор проекта → **Новый проект**
3. Имя проекта, например: `alataу-realty-demo` → **Создать**
4. Дождитесь создания и **выберите этот проект**

### Включите Google Sheets API

1. В поиске сверху введите: `Google Sheets API`
2. Откройте результат **Google Sheets API**
3. Нажмите **Включить** (Enable)

---

## Шаг 3. Создайте service account (робот-аккаунт)

1. В меню слева: **IAM и администрирование** → **Учётные записи служб**  
   (IAM & Admin → Service Accounts)  
   Или прямая ссылка: [https://console.cloud.google.com/iam-admin/serviceaccounts](https://console.cloud.google.com/iam-admin/serviceaccounts)
2. Нажмите **+ Создать учётную запись службы**
3. Имя, например: `realty-sheets-bot` → **Создать и продолжить**
4. Роль можно пропустить (Skip) → **Готово**

### Создайте JSON-ключ

1. Откройте созданный service account (клик по email)
2. Вкладка **Ключи** (Keys)
3. **Добавить ключ** → **Создать новый ключ**
4. Тип: **JSON** → **Создать**
5. Файл скачается на компьютер (один раз — храните аккуратно)

Скопируйте **email** service account (вида `имя@проект.iam.gserviceaccount.com`) — он понадобится на шаге 4.

---

## Шаг 4. Дайте роботу доступ к таблице

1. Откройте вашу Google-таблицу
2. Нажмите **Настройки доступа** (Share)
3. Вставьте email service account
4. Права: **Редактор** (Editor)
5. Снимите галочку «Уведомить» (если есть) → **Отправить** / **Поделиться**

Без этого шага бот получит ошибку доступа.

---

## Шаг 5. Куда положить JSON-ключ

1. Переименуйте скачанный файл в: `google-service-account.json`
2. Положите его **только** сюда:

```text
bot-5-realty/secrets/google-service-account.json
```

3. В `.env` уже должно быть:

```env
GOOGLE_SERVICE_ACCOUNT_KEY_PATH=./secrets/google-service-account.json
```

Папка `secrets/` в `.gitignore` — ключ не попадёт в git.

Проверка (в терминале, из папки проекта):

```bash
test -f secrets/google-service-account.json && echo "ключ на месте" || echo "файла нет"
```

---

## Частые ошибки

| Симптом | Что проверить |
| --- | --- |
| timeout / failed | Включён ли **Google Sheets API** |
| The caller does not have permission | Таблица расшарена на email service account как **Редактор** |
| Файл ключа не найден | Путь `secrets/google-service-account.json` и строка в `.env` |
| Неверный sheet id | Скопирован кусок URL между `/d/` и `/edit` |

Готово: можно запускать бота (`npm start`) после заполнения `BOT_TOKEN` и остальных полей `.env`.
