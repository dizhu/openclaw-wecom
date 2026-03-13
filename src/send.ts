/**
 * Outbound message sending via WeCom WSClient.
 * Uses the shared wsClient instance from monitor.ts.
 */

import { getWsClient } from "./state.js";

export async function sendWecomText(to: string, text: string): Promise<void> {
  const client = getWsClient();
  if (!client) {
    throw new Error("WeCom WebSocket is not connected");
  }
  await client.sendMessage(to, {
    msgtype: "markdown",
    markdown: { content: text },
  });
}
