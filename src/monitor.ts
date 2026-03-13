/**
 * WeCom WebSocket monitor.
 * Connects to WeCom via @wecom/aibot-node-sdk, listens for messages,
 * and dispatches them into the OpenClaw agent pipeline.
 */

import AiBot from "@wecom/aibot-node-sdk";
import type { WsFrame } from "@wecom/aibot-node-sdk";
import {
  DEFAULT_ACCOUNT_ID,
  resolveInboundSessionEnvelopeContext,
  dispatchInboundReplyWithBase,
} from "openclaw/plugin-sdk";
import type { WecomAccount } from "./types.js";
import { setWsClient, getWecomRuntime } from "./state.js";

interface MonitorParams {
  account: WecomAccount;
  config: any;
  runtime: any;
  abortSignal?: AbortSignal;
  statusSink: (patch: any) => void;
  log?: { info: (...args: any[]) => void; debug?: (...args: any[]) => void; error?: (...args: any[]) => void };
}

interface MonitorHandle {
  stop: () => void;
}

export async function startWecomMonitor(params: MonitorParams): Promise<MonitorHandle> {
  const { account, config, abortSignal, statusSink, log } = params;

  const wsClient = new AiBot.WSClient({
    botId: account.botId!,
    secret: account.secret!,
    wsUrl: account.wsUrl,
    heartbeatInterval: 30_000,
    maxReconnectAttempts: -1,
  });

  setWsClient(wsClient);

  wsClient.on("connected", () => {
    log?.info("[wecom] WebSocket connected");
    statusSink({ running: true, lastStartAt: Date.now(), lastError: null });
  });

  wsClient.on("authenticated", () => {
    log?.info("[wecom] authenticated (aibot_subscribe ok)");
  });

  wsClient.on("disconnected", (reason: string) => {
    log?.info(`[wecom] disconnected: ${reason}`);
    statusSink({ running: false, lastStopAt: Date.now(), lastError: reason });
  });

  wsClient.on("reconnecting", (attempt: number) => {
    log?.info(`[wecom] reconnecting attempt ${attempt}`);
  });

  wsClient.on("error", (err: Error) => {
    log?.error?.(`[wecom] error: ${err.message}`);
    statusSink({ lastError: err.message });
  });

  wsClient.on("message", async (frame: WsFrame) => {
    try {
      await handleInboundMessage(frame, { config, wsClient, log });
    } catch (err) {
      log?.error?.(`[wecom] message handler error: ${String(err)}`);
    }
  });

  wsClient.on("event.enter_chat", async (frame: WsFrame) => {
    log?.info("[wecom] user entered chat");
    try {
      await wsClient.replyWelcome(frame, {
        msgtype: "text",
        text: { content: "你好！我是龙虾 🦞，有什么可以帮你的？" },
      });
    } catch (err) {
      log?.debug?.(`[wecom] welcome send failed: ${String(err)}`);
    }
  });

  wsClient.connect();

  abortSignal?.addEventListener("abort", () => {
    log?.info("[wecom] shutting down WebSocket");
    wsClient.disconnect();
    setWsClient(null);
  });

  return {
    stop: () => {
      wsClient.disconnect();
      setWsClient(null);
    },
  };
}

async function handleInboundMessage(
  frame: WsFrame,
  ctx: {
    config: any;
    wsClient: InstanceType<typeof AiBot.WSClient>;
    log?: MonitorParams["log"];
  },
): Promise<void> {
  const { config: cfg, wsClient, log } = ctx;
  const core = getWecomRuntime();
  const body = frame.body;
  if (!body) return;

  // Extract text content
  let rawText = "";
  if (body.text?.content) {
    rawText = body.text.content;
  } else if (body.mixed?.msg_list) {
    for (const item of body.mixed.msg_list) {
      if (item.msg_type === "text" && item.text?.content) {
        rawText += item.text.content;
      }
    }
  } else if (body.voice?.content) {
    rawText = body.voice.content;
  }

  rawText = rawText.trim();
  if (!rawText) {
    log?.debug?.("[wecom] skipping empty message");
    return;
  }

  const senderId = body.from?.userid ?? body.from?.open_kfid ?? "unknown";
  const senderName = body.from?.name ?? senderId;
  const chatId = body.chatid ?? senderId;
  const chatType = body.chattype === "group" ? "group" : "direct";
  const isDirectMessage = chatType === "direct";

  const wecomFrom = isDirectMessage ? `wecom:${senderId}` : `wecom:group:${chatId}`;
  const wecomTo = isDirectMessage ? `user:${senderId}` : `chat:${chatId}`;

  // Resolve agent route
  const route = core.channel.routing.resolveAgentRoute({
    cfg,
    channel: "wecom",
    accountId: DEFAULT_ACCOUNT_ID,
    peer: {
      kind: isDirectMessage ? "direct" : "group",
      id: isDirectMessage ? senderId : chatId,
    },
  });

  // Build envelope context
  const { storePath, envelopeOptions, previousTimestamp } = resolveInboundSessionEnvelopeContext({
    cfg,
    agentId: route.agentId,
    sessionKey: route.sessionKey,
  });

  const timestamp = new Date();
  const formattedBody = core.channel.reply.formatAgentEnvelope({
    channel: "WeCom",
    from: isDirectMessage ? senderName : `${senderName} in group`,
    timestamp,
    previousTimestamp,
    envelope: envelopeOptions,
    body: rawText,
  });

  const preview = rawText.replace(/\s+/g, " ").slice(0, 120);
  core.system?.enqueueSystemEvent?.(`WeCom ${chatType} from ${senderName}: ${preview}`, {
    sessionKey: route.sessionKey,
    contextKey: `wecom:msg:${chatId}:${frame.headers?.req_id ?? "unknown"}`,
  });

  // Build inbound context payload
  const ctxPayload = core.channel.reply.finalizeInboundContext({
    Body: formattedBody,
    BodyForAgent: rawText,
    RawBody: rawText,
    CommandBody: rawText,
    BodyForCommands: rawText,
    From: wecomFrom,
    To: wecomTo,
    SessionKey: route.sessionKey,
    AccountId: route.accountId,
    ChatType: chatType,
    ConversationLabel: isDirectMessage ? senderName : chatId,
    GroupSubject: !isDirectMessage ? chatId : undefined,
    SenderName: senderName,
    SenderId: senderId,
    Provider: "wecom" as const,
    Surface: "wecom" as const,
    MessageSid: body.msgid ?? frame.headers?.req_id,
    Timestamp: timestamp.getTime(),
    WasMentioned: true,
    CommandAuthorized: true,
    OriginatingChannel: "wecom" as const,
    OriginatingTo: wecomTo,
  });

  log?.info(`[wecom] dispatching to agent: from=${senderId} preview="${preview}"`);

  // Dispatch reply using the standard inbound dispatch helper
  await dispatchInboundReplyWithBase({
    cfg,
    channel: "wecom",
    accountId: DEFAULT_ACCOUNT_ID,
    route,
    storePath,
    ctxPayload,
    core,
    deliver: async (payload) => {
      const text = payload.text ?? "";
      if (!text) return;
      try {
        await wsClient.reply(frame, {
          msgtype: "markdown",
          markdown: { content: text },
        });
      } catch (err) {
        log?.error?.(`[wecom] reply failed for ${senderId}: ${String(err)}`);
      }
    },
    onRecordError: (err) => {
      log?.debug?.(`[wecom] session record error: ${String(err)}`);
    },
    onDispatchError: (err, info) => {
      log?.error?.(`[wecom] ${info.kind} reply failed: ${String(err)}`);
    },
  });
}
