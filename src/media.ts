/**
 * WeCom media utilities.
 * Download inbound media (image/file) and upload outbound media.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type AiBot from "@wecom/aibot-node-sdk";
import { resolvePreferredOpenClawTmpDir } from "openclaw/plugin-sdk";

const MEDIA_SUBDIR = "wecom-media";

function ensureMediaDir(): string {
  const base = resolvePreferredOpenClawTmpDir();
  const dir = path.join(base, MEDIA_SUBDIR);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function randomId(): string {
  return crypto.randomBytes(8).toString("hex");
}

/** Guess file extension from MIME or filename. */
function guessExtension(contentType?: string, filename?: string): string {
  if (filename) {
    const ext = path.extname(filename);
    if (ext) return ext;
  }
  const map: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "image/bmp": ".bmp",
    "audio/amr": ".amr",
    "audio/silk": ".silk",
    "audio/mp3": ".mp3",
    "audio/ogg": ".ogg",
    "video/mp4": ".mp4",
    "application/pdf": ".pdf",
  };
  if (contentType && map[contentType]) return map[contentType];
  return "";
}

/** Infer MIME type from buffer magic bytes. */
function inferMimeType(buffer: Buffer): string {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50) return "image/png";
  if (buffer[0] === 0x47 && buffer[1] === 0x49) return "image/gif";
  if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) {
    // RIFF — could be WEBP or AVI
    if (buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
      return "image/webp";
    }
    return "video/avi";
  }
  // MP4 / MOV (ftyp box)
  if (buffer.length > 7 && buffer.subarray(4, 8).toString() === "ftyp") return "video/mp4";
  // AMR
  if (buffer.length > 5 && buffer.subarray(0, 6).toString() === "#!AMR\n") return "audio/amr";
  // PDF
  if (buffer.length > 4 && buffer.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  return "application/octet-stream";
}

export interface DownloadedMedia {
  path: string;
  contentType: string;
  filename?: string;
}

/**
 * Download an encrypted media file from WeCom and save it locally.
 */
export async function downloadWecomMedia(
  wsClient: InstanceType<typeof AiBot.WSClient>,
  url: string,
  aesKey?: string,
  hint?: { type?: string; filename?: string },
): Promise<DownloadedMedia> {
  const { buffer, filename } = await wsClient.downloadFile(url, aesKey);
  const contentType = inferMimeType(buffer);
  const ext = guessExtension(contentType, filename ?? hint?.filename);
  const prefix = hint?.type ?? "media";
  const savedFilename = `${prefix}-${randomId()}${ext}`;
  const dir = ensureMediaDir();
  const filePath = path.join(dir, savedFilename);
  fs.writeFileSync(filePath, buffer);
  return { path: filePath, contentType, filename: filename ?? hint?.filename };
}

/**
 * Upload a local file to WeCom and get a media_id for sending.
 */
export async function uploadWecomMedia(
  wsClient: InstanceType<typeof AiBot.WSClient>,
  filePath: string,
  type: "file" | "image" | "voice" | "video",
): Promise<string> {
  const buffer = fs.readFileSync(filePath);
  const filename = path.basename(filePath);
  const result = await wsClient.uploadMedia(buffer, { type, filename });
  return result.media_id;
}

/**
 * Upload a buffer to WeCom and get a media_id.
 */
export async function uploadWecomMediaBuffer(
  wsClient: InstanceType<typeof AiBot.WSClient>,
  buffer: Buffer,
  filename: string,
  type: "file" | "image" | "voice" | "video",
): Promise<string> {
  const result = await wsClient.uploadMedia(buffer, { type, filename });
  return result.media_id;
}
