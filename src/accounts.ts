import { DEFAULT_ACCOUNT_ID } from "openclaw/plugin-sdk";
import type { WecomAccount, WecomConfig } from "./types.js";

export function resolveWecomAccount(cfg: any): WecomAccount {
  const wecom: WecomConfig | undefined = cfg?.channels?.wecom;
  const botId = wecom?.botId || undefined;
  const secret = wecom?.secret || undefined;

  return {
    accountId: DEFAULT_ACCOUNT_ID,
    enabled: wecom?.enabled !== false,
    configured: Boolean(botId && secret),
    botId,
    secret,
    wsUrl: wecom?.wsUrl,
  };
}
