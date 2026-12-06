import { timingSafeEqual } from "node:crypto";

// 驗證 Authorization: Bearer <CRON_SECRET>
// 回傳 null 代表通過；否則回傳要直接回給呼叫端的錯誤 Response。

export function checkCronSecret(request: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ ok: false, error: "伺服器未設定 CRON_SECRET" }, { status: 500 });
  }

  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const ok = actual.length === expected.length && timingSafeEqual(actual, expected);

  return ok ? null : Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
}
