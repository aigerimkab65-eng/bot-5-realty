import type { Context, SessionFlavor } from "grammy";
import type { SessionData } from "./fsm/session.js";

export type BotContext = Context & SessionFlavor<SessionData>;
