/**
 * WeCom channel plugin definition.
 * Minimal implementation: WebSocket long connection, text message send/receive.
 */

import {
  DEFAULT_ACCOUNT_ID,
  type ChannelPlugin,
} from "openclaw/plugin-sdk";
import type { WecomAccount } from "./types.js";
import { resolveWecomAccount } from "./accounts.js";
import { startWecomMonitor } from "./monitor.js";
import { sendWecomText, sendWecomMedia } from "./send.js";

export const wecomChannelPlugin: ChannelPlugin<WecomAccount> = {
  id: "wecom",
  meta: {
    id: "wecom",
    label: "WeCom",
    selectionLabel: "WeCom (企业微信)",
    blurb: "企业微信智能机器人，WebSocket 长连接模式。",
    aliases: ["wework", "企业微信"],
    order: 40,
  },
  capabilities: {
    chatTypes: ["direct", "group"],
    media: true,
    blockStreaming: true,
  },
  reload: { configPrefixes: ["channels.wecom"] },
  config: {
    listAccountIds: () => [DEFAULT_ACCOUNT_ID],
    resolveAccount: (cfg) => resolveWecomAccount(cfg),
    defaultAccountId: () => DEFAULT_ACCOUNT_ID,
    setAccountEnabled: ({ cfg, enabled }) => ({
      ...cfg,
      channels: {
        ...cfg.channels,
        wecom: { ...(cfg.channels as any)?.wecom, enabled },
      },
    }),
    deleteAccount: ({ cfg }) => cfg,
    isConfigured: (account) => account.configured,
    describeAccount: (account) => ({
      accountId: account.accountId,
      enabled: account.enabled,
      configured: account.configured,
      botId: account.botId ? `${account.botId.slice(0, 8)}...` : undefined,
    }),
  },
  messaging: {
    normalizeTarget: (raw: string) => raw?.trim() || null,
    targetResolver: {
      looksLikeId: (raw: string) => Boolean(raw?.trim()),
      hint: "<userid|chatid>",
    },
  },
  outbound: {
    deliveryMode: "direct",
    textChunkLimit: 2000,
    sendText: async ({ to, text }) => {
      await sendWecomText(to, text);
      return { channel: "wecom" };
    },
    sendMedia: async ({ to, text, mediaUrl }) => {
      if (mediaUrl) {
        await sendWecomMedia(to, mediaUrl, text);
      } else {
        await sendWecomText(to, text);
      }
      return { channel: "wecom" };
    },
  },
  status: {
    defaultRuntime: {
      accountId: DEFAULT_ACCOUNT_ID,
      running: false,
      lastStartAt: null,
      lastStopAt: null,
      lastError: null,
    },
    buildChannelSummary: async ({ snapshot }) => ({
      configured: snapshot.configured ?? false,
      running: snapshot.running ?? false,
      lastStartAt: snapshot.lastStartAt ?? null,
      lastStopAt: snapshot.lastStopAt ?? null,
      lastError: snapshot.lastError ?? null,
      probe: snapshot.probe,
      lastProbeAt: snapshot.lastProbeAt ?? null,
    }),
    buildAccountSnapshot: ({ account, runtime, probe }) => ({
      accountId: account.accountId,
      enabled: account.enabled,
      configured: account.configured,
      running: runtime?.running ?? false,
      lastStartAt: runtime?.lastStartAt ?? null,
      lastStopAt: runtime?.lastStopAt ?? null,
      lastError: runtime?.lastError ?? null,
      probe,
    }),
  },
  gateway: {
    startAccount: async (ctx) => {
      const { account, log, setStatus, abortSignal, cfg, runtime } = ctx;
      if (!account.configured) {
        throw new Error(
          "WeCom is not configured (need botId and secret in channels.wecom).",
        );
      }

      log?.info(`[wecom] starting WebSocket long connection (botId=${account.botId?.slice(0, 8)}...)`);
      setStatus({
        accountId: account.accountId,
        running: true,
        lastStartAt: Date.now(),
      });

      const statusSink = (patch: any) => {
        setStatus({ accountId: account.accountId, ...patch });
      };

      try {
        const monitor = await startWecomMonitor({
          account,
          config: cfg,
          runtime,
          abortSignal,
          statusSink,
          log,
        });

        // Wait until abort signal fires
        await new Promise<void>((resolve) => {
          if (abortSignal?.aborted) {
            resolve();
            return;
          }
          abortSignal?.addEventListener("abort", () => resolve(), { once: true });
        });

        monitor.stop();
      } catch (err) {
        setStatus({
          accountId: account.accountId,
          running: false,
          lastError: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }
    },
  },
};
