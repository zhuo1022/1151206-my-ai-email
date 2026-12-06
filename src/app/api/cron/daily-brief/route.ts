import { after, connection } from "next/server";
import { checkCronSecret } from "@/lib/cron-auth";
import { getDailyBrief } from "@/lib/daily-brief";
import { sendBrief } from "@/lib/send-brief";

// GET /api/cron/daily-brief  （給 cron-job.org 呼叫）
// 驗證 CRON_SECRET 後立刻回 202，實際工作（產生晨報 → 寄信 → 存 MongoDB）
// 用 after() 在回應送出後於背景執行，避免 cron-job.org 30 秒逾時。
// 執行結果可在伺服器 log 和 MongoDB 的 sent_emails 查看。
//
// cron-job.org 設定：Advanced → Headers 加上
//   Authorization: Bearer <CRON_SECRET>

// 背景工作最長可執行的秒數（部署平台支援時生效，例如 Vercel）
export const maxDuration = 60;

export async function GET(request: Request) {
  await connection();

  const denied = checkCronSecret(request);
  if (denied) return denied;

  const startedAt = new Date().toISOString();

  after(async () => {
    try {
      const brief = await getDailyBrief();
      const result = await sendBrief(brief);
      if (result.ok) {
        console.log(
          `[cron] 晨報已寄出 date=${brief.date} resendId=${result.id} recordId=${result.recordId ?? "-"}` +
            (result.dbError ? ` dbError=${result.dbError}` : ""),
        );
      } else {
        console.error(`[cron] 寄信失敗 date=${brief.date} error=${result.error}`);
      }
    } catch (e) {
      console.error("[cron] 背景工作發生錯誤：", e);
    }
  });

  return Response.json(
    { ok: true, message: "已接受，晨報會在背景產生並寄出", startedAt },
    { status: 202 },
  );
}
