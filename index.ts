/**
 * WeCom (企业微信) AI Bot channel plugin for OpenClaw.
 * Uses WebSocket long connection via @wecom/aibot-node-sdk.
 */

import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { emptyPluginConfigSchema } from "openclaw/plugin-sdk";
import { wecomChannelPlugin } from "./src/channel.js";
import { setWecomRuntime } from "./src/state.js";

const plugin = {
  id: "wecom",
  name: "WeCom",
  description: "WeCom (企业微信) AI Bot channel plugin",
  configSchema: emptyPluginConfigSchema(),
  register(api: OpenClawPluginApi) {
    setWecomRuntime(api.runtime);
    api.registerChannel({ plugin: wecomChannelPlugin });
  },
};

export default plugin;
