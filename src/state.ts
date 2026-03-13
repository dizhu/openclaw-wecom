/**
 * Shared runtime and WebSocket client state.
 */

import type AiBot from "@wecom/aibot-node-sdk";
import { createPluginRuntimeStore } from "openclaw/plugin-sdk";
import type { PluginRuntime } from "openclaw/plugin-sdk";

// Plugin runtime (channel.routing, channel.reply, channel.session, etc.)
const { setRuntime: setWecomRuntime, getRuntime: getWecomRuntime } =
  createPluginRuntimeStore<PluginRuntime>("WeCom runtime not initialized");
export { getWecomRuntime, setWecomRuntime };

// WebSocket client instance
let wsClient: InstanceType<typeof AiBot.WSClient> | null = null;

export function getWsClient() {
  return wsClient;
}

export function setWsClient(client: InstanceType<typeof AiBot.WSClient> | null) {
  wsClient = client;
}
