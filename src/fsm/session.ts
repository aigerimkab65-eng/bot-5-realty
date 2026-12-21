/** Состояния воронки заявки (FSM — конечный автомат). */
export type FunnelStep =
  | "idle"
  | "type"
  | "district"
  | "budget"
  | "name"
  | "phone"
  | "comment"
  | "confirm"
  | "status_phone";

export type FunnelDraft = {
  type?: string;
  district?: string;
  budget?: string;
  name?: string;
  phone?: string;
  comment?: string;
};

export type SessionData = {
  step: FunnelStep;
  draft: FunnelDraft;
};

export function emptySession(): SessionData {
  return { step: "idle", draft: {} };
}

export function resetSession(session: SessionData): void {
  session.step = "idle";
  session.draft = {};
}
