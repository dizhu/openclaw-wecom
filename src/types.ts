export interface WecomAccount {
  accountId: string;
  enabled: boolean;
  configured: boolean;
  botId: string | undefined;
  secret: string | undefined;
  wsUrl?: string;
}

export interface WecomConfig {
  enabled?: boolean;
  botId?: string;
  secret?: string;
  wsUrl?: string;
  dmPolicy?: string;
}
