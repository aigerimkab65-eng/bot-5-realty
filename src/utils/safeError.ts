/**
 * Короткое безопасное описание ошибки для логов.
 * Никогда не возвращает токены, пути к ключам и содержимое JSON-ключа.
 */
export function safeErrorMessage(err: unknown): string {
  let msg = "unknown_error";

  if (err instanceof Error) {
    msg = err.message;
  } else if (typeof err === "string") {
    msg = err;
  }

  msg = msg
    .replace(/\bbot\d{6,12}:[A-Za-z0-9_-]{10,}/gi, "[redacted-bot-token]")
    .replace(/\b\d{6,12}:[A-Za-z0-9_-]{10,}/g, "[redacted-bot-token]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/sk-[a-zA-Z0-9_-]+/gi, "[redacted]")
    .replace(
      /api\.telegram\.org\/bot[^/\s]+/gi,
      "api.telegram.org/bot[redacted]",
    )
    .replace(
      /api\.telegram\.org\/file\/bot[^/\s]+/gi,
      "api.telegram.org/file/bot[redacted]",
    )
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi,
      "[redacted-private-key]",
    )
    .replace(
      /"private_key"\s*:\s*"[^"]+"/gi,
      '"private_key":"[redacted]"',
    )
    .replace(
      /google-service-account\.json/gi,
      "[redacted-key-file]",
    )
    .replace(/\/[^\s]*secrets\/[^\s]+/gi, "[redacted-secrets-path]")
    .replace(/client_email[^\s,]*/gi, "[redacted-client-email]");

  const status =
    err &&
    typeof err === "object" &&
    "status" in err &&
    (typeof (err as { status: unknown }).status === "number" ||
      typeof (err as { status: unknown }).status === "string")
      ? String((err as { status: string | number }).status)
      : "";

  const core = msg.replace(/\s+/g, " ").trim().slice(0, 180);
  return status ? `${core} (status ${status})` : core;
}
