import { buildBriefEmail } from "./brief-email";
import { connectDB } from "./mongodb";
import type { Brief } from "./types";
import { SentEmail } from "@/models/SentEmail";

// 用 Resend 寄出晨報，並把寄信紀錄（含晨報資料）存到 MongoDB。

export const FROM = "Daily News <onboarding@resend.dev>"; // Resend 預設寄件人
export const TO = "ja1022cbc@gmail.com";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export type SendResult = {
  ok: boolean;
  id?: string; // Resend id
  error?: string; // 寄信失敗原因
  to: string;
  subject: string;
  recordId?: string; // MongoDB 紀錄 id
  dbError?: string; // 存檔失敗原因（不影響寄信結果）
};

/** 存寄信紀錄；存檔失敗不影響寄信結果，只回傳錯誤訊息 */
async function saveRecord(
  brief: Brief,
  subject: string,
  result: { status: "sent"; resendId: string } | { status: "failed"; error: string },
): Promise<{ recordId?: string; dbError?: string }> {
  try {
    await connectDB();
    const doc = await SentEmail.create({
      from: FROM,
      to: TO,
      subject,
      ...result,
      briefDate: brief.date,
      briefGeneratedAt: brief.generatedAt ? new Date(brief.generatedAt) : undefined,
      weather: brief.weather,
      stock: brief.stock,
      news: brief.news,
      ai: brief.ai,
      briefErrors: brief.errors,
    });
    return { recordId: String(doc._id) };
  } catch (e) {
    console.error("[send-brief] 存入 MongoDB 失敗：", e);
    return { dbError: errMsg(e) };
  }
}

export async function sendBrief(brief: Brief): Promise<SendResult> {
  const { subject, html, text } = buildBriefEmail(brief);

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: "缺少環境變數 RESEND_API_KEY", to: TO, subject };

  let resendId: string | undefined;
  let sendError: string | undefined;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM, to: [TO], subject, html, text }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) resendId = data.id;
    else sendError = data?.message ?? `Resend 回應 HTTP ${res.status}`;
  } catch (e) {
    sendError = errMsg(e);
  }

  // 不論成功或失敗都記錄
  const { recordId, dbError } = await saveRecord(
    brief,
    subject,
    resendId ? { status: "sent", resendId } : { status: "failed", error: sendError ?? "未知錯誤" },
  );

  return resendId
    ? { ok: true, id: resendId, to: TO, subject, recordId, dbError }
    : { ok: false, error: sendError, to: TO, subject, recordId, dbError };
}
