/**
 * Контакт с кнопки Telegram принимаем только если он принадлежит отправителю.
 * Чужой контакт / контакт без user_id — отклоняем (не подставляем номер).
 */
export function isOwnTelegramContact(
  contact: { user_id?: number | null; phone_number?: string },
  fromId: number | undefined,
): boolean {
  if (!contact.phone_number) return false;
  if (fromId == null) return false;
  if (contact.user_id == null) return false;
  return contact.user_id === fromId;
}
