/**
 * Shared runtime and WebSocket client state.
 */

import type AiBot from "@wecom/aibot-node-sdk";

// Plugin runtime (channel.routing, channel.reply, channel.session, etc.)
let pluginRuntime: any = null;

export function getWecomRuntime(): any {
  if (!pluginRuntime) throw new Error("WeCom runtime not initialized");
  return pluginRuntime;
}

export function setWecomRuntime(runtime: any) {
  pluginRuntime = runtime;
}

// WebSocket client instance
let wsClient: InstanceType<typeof AiBot.WSClient> | null = null;

export function getWsClient() {
  return wsClient;
}

export function setWsClient(client: InstanceType<typeof AiBot.WSClient> | null) {
  wsClient = client;
}
