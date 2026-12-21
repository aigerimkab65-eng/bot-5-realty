import { agency } from "../config.js";
import { normalizePhone } from "../utils/phone.js";
import type { FunnelDraft } from "./session.js";

export function isValidType(value: string): boolean {
  return agency.requestTypes.includes(value);
}

export function isValidDistrict(value: string): boolean {
  return agency.districts.includes(value);
}

export function isValidBudget(value: string): boolean {
  return agency.budgetRanges.includes(value);
}

export function isValidName(value: string): boolean {
  const t = value.trim();
  return t.length >= 2 && t.length <= agency.limits.nameMax;
}

export function isValidComment(value: string): boolean {
  return value.trim().length <= agency.limits.commentMax;
}

export function parsePhoneInput(raw: string): string | null {
  return normalizePhone(raw);
}

export function draftIsComplete(draft: FunnelDraft): boolean {
  return Boolean(
    draft.type &&
      draft.district &&
      draft.budget &&
      draft.name &&
      draft.phone,
  );
}
