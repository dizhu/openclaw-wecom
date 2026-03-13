/**
 * WeCom outbound message sending.
 * Supports text (markdown), image, voice, video, and file sending.
 */

import fs from "node:fs";
import path from "node:path";
import { getWsClient } from "./state.js";
import { uploadWecomMedia } from "./media.js";

/**
 * Send a markdown text message to a WeCom user or group.
 */
export async function sendWecomText(to: string, text: string): Promise<void> {
  const client = getWsClient();
  if (!client) throw new Error("WeCom WebSocket is not connected");
  await client.sendMessage(to, {
    msgtype: "markdown",
    markdown: { content: text },
  });
}

/** Infer WeCom media type from file path or MIME type. */
function inferMediaType(filePath: string, mimeType?: string): "image" | "voice" | "video" | "file" {
  const ext = path.extname(filePath).toLowerCase();
  const mime = mimeType?.toLowerCase() ?? "";

  if (mime.startsWith("image/") || [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"].includes(ext)) {
    return "image";
  }
  if (mime.startsWith("audio/") || [".amr", ".silk", ".mp3", ".ogg", ".wav", ".m4a"].includes(ext)) {
    return "voice";
  }
  if (mime.startsWith("video/") || [".mp4", ".avi", ".mov", ".mkv"].includes(ext)) {
    return "video";
  }
  return "file";
}

/**
 * Send a media file to a WeCom user or group.
 * Accepts remote URLs or local file paths.
 */
export async function sendWecomMedia(
  to: string,
  mediaUrl: string,
  caption?: string,
): Promise<void> {
  const client = getWsClient();
  if (!client) throw new Error("WeCom WebSocket is not connected");

  let filePath: string;
  let needCleanup = false;

  if (mediaUrl.startsWith("http://") || mediaUrl.startsWith("https://")) {
    const response = await fetch(mediaUrl);
    if (!response.ok) throw new Error(`Failed to fetch media: ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const urlPath = new URL(mediaUrl).pathname;
    const filename = path.basename(urlPath) || `media-${Date.now()}`;
    const tmpPath = path.join("/tmp", `wecom-upload-${Date.now()}-${filename}`);
    fs.writeFileSync(tmpPath, buffer);
    filePath = tmpPath;
    needCleanup = true;
  } else {
    filePath = mediaUrl;
  }

  try {
    const mediaType = inferMediaType(filePath);
    const mediaId = await uploadWecomMedia(client, filePath, mediaType);
    await client.sendMediaMessage(to, mediaType, mediaId);

    if (caption?.trim()) {
      await client.sendMessage(to, {
        msgtype: "markdown",
        markdown: { content: caption },
      });
    }
  } finally {
    if (needCleanup && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
}
