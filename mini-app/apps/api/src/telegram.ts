import crypto from "crypto";
import fetch from "node-fetch";
import { config } from "./config.js";

export type TelegramUser = {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
};

export function parseInitData(initData: string) {
  const params = new URLSearchParams(initData);
  const data: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    data[key] = value;
  }
  return data;
}

export function validateInitData(initData: string, botToken: string) {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) {
    return false;
  }
  params.delete("hash");
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const calculatedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  return calculatedHash === hash;
}

export function extractTelegramUser(initData: string): TelegramUser | null {
  const data = parseInitData(initData);
  if (!data.user) {
    return null;
  }
  try {
    return JSON.parse(data.user) as TelegramUser;
  } catch {
    return null;
  }
}

export async function notifyAdmin(text: string) {
  if (!config.telegramBotToken || !config.adminChatId) {
    return;
  }
  const url = `https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`;
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: config.adminChatId,
      text,
      disable_web_page_preview: true
    })
  });
}
