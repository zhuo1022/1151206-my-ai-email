import { connection } from "next/server";
import { getDailyBrief } from "@/lib/daily-brief";

// GET /api/daily-brief
// 回傳今天的晨報 JSON（天氣、台積電股價、房地產新聞、AI 統整與鼓勵）。
export async function GET() {
  await connection(); // 每次請求都即時抓資料，不要被預渲染
  return Response.json(await getDailyBrief());
}
