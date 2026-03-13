# @openclaw/wecom

OpenClaw WeCom (企业微信) AI Bot channel plugin — WebSocket 长连接模式。

通过 `@wecom/aibot-node-sdk` 使用企业微信智能体 API 的 WebSocket 长连接方式，实现消息收发。

## 安装

```bash
openclaw plugins install --source path --path /path/to/openclaw-wecom
```

## 配置

在 `~/.openclaw/openclaw.json` 中添加：

```json
{
  "channels": {
    "wecom": {
      "botId": "<your-bot-id>",
      "secret": "<your-secret>"
    }
  },
  "plugins": {
    "entries": {
      "wecom": { "enabled": true }
    },
    "installs": {
      "wecom": {
        "source": "path",
        "spec": "@openclaw/wecom",
        "installPath": "/path/to/openclaw-wecom",
        "version": "0.1.0"
      }
    }
  }
}
```

同时需要创建 `openclaw.plugin.json`（已包含在仓库中）。

## 功能

- WebSocket 长连接，自动重连
- 支持文本、混合消息、语音转文字
- 支持单聊和群聊
- 进入聊天自动欢迎语
- Markdown 格式回复

## 获取 Bot ID 和 Secret

1. 登录 [企业微信管理后台](https://work.weixin.qq.com)
2. 进入 应用管理 → 智能体
3. 创建或选择一个智能体
4. 在智能体配置页面获取 Bot ID 和 Secret
5. 开启 API 接收消息 → 选择 WebSocket 长连接模式

参考文档：https://open.work.weixin.qq.com/help2/pc/cat?doc_id=21657
