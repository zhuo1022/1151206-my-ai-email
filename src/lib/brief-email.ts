import type { Brief } from "./types";

// 產生 Daily News 的 Email（HTML + 純文字）。
// Email 用 table 排版 + inline style，相容 Gmail / Outlook 等信箱。

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** 跳脫後把換行轉成 <br> */
const escMultiline = (v: unknown) => esc(v).replace(/\n/g, "<br>");

/** 只允許 http(s) 連結 */
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? esc(u) : "#");

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang TC','Microsoft JhengHei',Arial,sans-serif";

function section(title: string, body: string) {
  return `
  <tr><td style="padding:0 24px 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e4e7;border-radius:12px;">
      <tr><td style="padding:18px 20px;">
        <h2 style="margin:0 0 12px;font-size:17px;color:#18181b;">${title}</h2>
        ${body}
      </td></tr>
    </table>
  </td></tr>`;
}

const aiNote = (text?: string) =>
  text
    ? `<p style="margin:12px 0 0;padding:10px 12px;background:#f4f4f5;border-radius:8px;font-size:14px;line-height:1.7;color:#3f3f46;">🤖 ${escMultiline(text)}</p>`
    : "";

const errNote = (text?: string) =>
  text
    ? `<p style="margin:0 0 10px;padding:8px 12px;background:#fef2f2;border-radius:8px;font-size:13px;color:#b91c1c;">⚠️ ${esc(text)}</p>`
    : "";

const statRow = (cells: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;"><tr>${cells
    .map(
      ([label, value]) =>
        `<td style="padding:4px 0;vertical-align:top;"><div style="font-size:12px;color:#71717a;">${esc(label)}</div><div style="font-size:15px;color:#18181b;font-weight:600;">${esc(value)}</div></td>`,
    )
    .join("")}</tr></table>`;

export function buildBriefEmail(brief: Brief) {
  const { weather, stock, news, ai } = brief;
  const errors = brief.errors ?? {};
  const subject = `Daily News｜${brief.date}`;

  // ---- 鼓勵 ----
  const encouragementHtml = `
  <tr><td style="padding:0 24px 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff7ed;border-radius:12px;">
      <tr><td style="padding:18px 20px;">
        <h2 style="margin:0 0 10px;font-size:17px;color:#9a3412;">💪 給你的一段話</h2>
        ${errNote(errors.ai)}
        <p style="margin:0;font-size:16px;line-height:1.8;color:#431407;">${escMultiline(ai?.encouragement || "（今天沒有產生內容）")}</p>
      </td></tr>
    </table>
  </td></tr>`;

  // ---- 天氣 ----
  const weatherBody = weather
    ? `<div style="font-size:15px;color:#18181b;"><span style="font-size:34px;font-weight:700;">${esc(Math.round(weather.current.temperature))}°</span>
         &nbsp;${esc(weather.location)} · 現在${esc(weather.current.description)}</div>
       ${statRow([
         ["今日概況", weather.description],
         ["最高 / 最低", `${weather.tempMax}° / ${weather.tempMin}°`],
         ["降雨機率", `${weather.rainChance}%`],
       ])}
       ${statRow([
         ["體感溫度", `${weather.current.feelsLike}°`],
         ["濕度", `${weather.current.humidity}%`],
         ["觀測時間", weather.current.time.slice(11)],
       ])}
       ${aiNote(ai?.weatherSummary)}
       <p style="margin:10px 0 0;font-size:12px;color:#a1a1aa;">資料來源：${esc(weather.source)}</p>`
    : "";

  // ---- 股價（台股慣例：漲紅跌綠） ----
  let stockBody = "";
  if (stock) {
    const color = stock.change > 0 ? "#dc2626" : stock.change < 0 ? "#16a34a" : "#71717a";
    const arrow = stock.change > 0 ? "▲" : stock.change < 0 ? "▼" : "－";
    const pct = stock.changePercent !== null ? ` (${stock.changePercent}%)` : "";
    stockBody = `
      <div><span style="font-size:34px;font-weight:700;color:#18181b;">${esc(stock.close.toLocaleString())}</span>
        &nbsp;<span style="font-size:17px;font-weight:600;color:${color};">${arrow} ${esc(Math.abs(stock.change))}${esc(pct)}</span></div>
      <div style="font-size:13px;color:#71717a;margin-top:2px;">交易日 ${esc(stock.tradeDate)}</div>
      ${statRow([
        ["開盤", stock.open.toLocaleString()],
        ["最高", stock.high.toLocaleString()],
        ["最低", stock.low.toLocaleString()],
        ["成交量（張）", Math.round(stock.volumeShares / 1000).toLocaleString()],
      ])}
      ${aiNote(ai?.stockSummary)}
      <p style="margin:10px 0 0;font-size:12px;color:#a1a1aa;">${esc(stock.note)}｜資料來源：${esc(stock.source)}</p>`;
  }

  // ---- 新聞 ----
  const newsList =
    news && news.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">${news
          .map(
            (n) => `<tr><td style="padding:10px 0;border-top:1px solid #f4f4f5;">
              <a href="${safeUrl(n.link)}" style="font-size:15px;color:#1d4ed8;text-decoration:none;font-weight:600;">${esc(n.title)}</a>
              <div style="font-size:12px;color:#71717a;margin-top:3px;">${esc(n.source)}${n.publishedAt ? ` · ${esc(fmtTime(n.publishedAt))}` : ""}</div>
            </td></tr>`,
          )
          .join("")}</table>`
      : errors.news
        ? ""
        : `<p style="margin:8px 0 0;color:#71717a;font-size:14px;">今天還沒有相關新聞</p>`;

  const html = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:${FONT};">
  <div style="display:none;max-height:0;overflow:hidden;">${esc(ai?.encouragement?.slice(0, 80) ?? "今天的天氣、台積電股價與房地產新聞")}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;font-family:${FONT};">
        <tr><td style="padding:28px 24px 20px;">
          <h1 style="margin:0;font-size:24px;color:#18181b;">☀️ Daily News</h1>
          <p style="margin:6px 0 0;font-size:13px;color:#71717a;">${esc(brief.date)} · 產生於 ${esc(fmtTime(brief.generatedAt))}</p>
        </td></tr>
        ${section("🌤️ 今日天氣", errNote(errors.weather) + weatherBody)}
        ${section("📈 台積電（2330）", errNote(errors.stock) + stockBody)}
        ${section("🏠 今日房地產新聞", errNote(errors.news) + aiNote(ai?.newsSummary) + newsList)}
        ${encouragementHtml}
        <tr><td style="padding:4px 24px 28px;font-size:12px;color:#a1a1aa;text-align:center;">
          這封信由 my-ai-email 自動產生
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  // ---- 純文字版（給不支援 HTML 的信箱） ----
  const lines: string[] = [`Daily News ${brief.date}`, ""];
  if (weather) {
    lines.push(
      "【今日天氣】",
      `${weather.location}：${weather.description}，${weather.tempMin}°～${weather.tempMax}°，降雨機率 ${weather.rainChance}%`,
      `現在 ${weather.current.temperature}°（體感 ${weather.current.feelsLike}°），濕度 ${weather.current.humidity}%`,
    );
    if (ai?.weatherSummary) lines.push(ai.weatherSummary);
    lines.push("");
  }
  if (stock) {
    lines.push(
      "【台積電 2330】",
      `${stock.tradeDate} 收盤 ${stock.close}，漲跌 ${stock.change}${stock.changePercent !== null ? `（${stock.changePercent}%）` : ""}`,
      `開 ${stock.open} / 高 ${stock.high} / 低 ${stock.low}`,
    );
    if (ai?.stockSummary) lines.push(ai.stockSummary);
    lines.push("");
  }
  if (news && news.length > 0) {
    lines.push("【今日房地產新聞】");
    if (ai?.newsSummary) lines.push(ai.newsSummary, "");
    news.forEach((n, i) => lines.push(`${i + 1}. ${n.title}`, `   ${n.link}`));
    lines.push("");
  }
  lines.push("【給你的一段話】", ai?.encouragement || "（今天沒有產生內容）");
  const text = lines.join("\n");

  return { subject, html, text };
}
