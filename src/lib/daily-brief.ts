import type { Brief } from "./types";

// 抓今天天氣（Open-Meteo）、台積電最近一個交易日股價（TWSE）、今天房地產新聞（Google News RSS），
// 再交給 OpenAI 統整並產生一句鼓勵的話，回傳 JSON。

const TZ = "Asia/Taipei";
const LAT = 24.1477; // 台中
const LON = 120.6736;

// ---------- 工具 ----------

/** 取得台北時區的 YYYY-MM-DD */
function taipeiDate(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 10000) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`${url} 回應 HTTP ${res.status}`);
  return res;
}

// ---------- 天氣 ----------

const WMO: Record<number, string> = {
  0: "晴朗", 1: "大致晴朗", 2: "局部多雲", 3: "陰天",
  45: "霧", 48: "霧淞",
  51: "毛毛雨（小）", 53: "毛毛雨", 55: "毛毛雨（大）",
  61: "小雨", 63: "中雨", 65: "大雨",
  71: "小雪", 73: "中雪", 75: "大雪",
  80: "陣雨（小）", 81: "陣雨", 82: "陣雨（強）",
  95: "雷雨", 96: "雷雨伴冰雹", 99: "強雷雨伴冰雹",
};

async function getWeather() {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
    `&timezone=${encodeURIComponent(TZ)}&forecast_days=1`;
  const data = await (await fetchWithTimeout(url)).json();
  return {
    location: "台中",
    date: data.daily.time[0] as string,
    description: WMO[data.daily.weather_code[0]] ?? `代碼 ${data.daily.weather_code[0]}`,
    tempMax: data.daily.temperature_2m_max[0] as number,
    tempMin: data.daily.temperature_2m_min[0] as number,
    rainChance: data.daily.precipitation_probability_max[0] as number,
    current: {
      time: data.current.time as string,
      temperature: data.current.temperature_2m as number,
      feelsLike: data.current.apparent_temperature as number,
      humidity: data.current.relative_humidity_2m as number,
      description: WMO[data.current.weather_code] ?? `代碼 ${data.current.weather_code}`,
    },
    source: "Open-Meteo",
  };
}

// ---------- 台積電股價 ----------

const toNum = (s: string) => Number(s.replace(/[,+\s]/g, ""));

/** "115/12/04" -> "2026-12-04" */
function rocToIso(roc: string): string {
  const [y, m, d] = roc.split("/");
  return `${Number(y) + 1911}-${m}-${d}`;
}

async function fetchTwseMonth(yyyymmdd: string) {
  const url = `https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=${yyyymmdd}&stockNo=2330`;
  const data = await (await fetchWithTimeout(url)).json();
  if (data.stat !== "OK" || !Array.isArray(data.data)) return [];
  return data.data as string[][];
}

/** 今天之前最近的一個交易日（若昨天休市，例如週末，就往前找） */
async function getTsmcStock() {
  const today = taipeiDate();
  const [y, m] = today.split("-").map(Number);

  let rows = (await fetchTwseMonth(`${y}${String(m).padStart(2, "0")}01`)).filter(
    (r) => rocToIso(r[0]) < today,
  );
  if (rows.length === 0) {
    // 月初：往上個月找
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    rows = (await fetchTwseMonth(`${py}${String(pm).padStart(2, "0")}01`)).filter(
      (r) => rocToIso(r[0]) < today,
    );
  }
  if (rows.length === 0) throw new Error("找不到台積電最近的交易資料");

  const r = rows[rows.length - 1];
  const close = toNum(r[6]);
  const change = toNum(r[7]);
  const prevClose = close - change;
  return {
    stockNo: "2330",
    name: "台積電",
    tradeDate: rocToIso(r[0]),
    open: toNum(r[3]),
    high: toNum(r[4]),
    low: toNum(r[5]),
    close,
    change,
    changePercent: prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : null,
    volumeShares: toNum(r[1]),
    note: "昨天若休市，會改用今天之前最近的交易日",
    source: "TWSE 臺灣證券交易所",
  };
}

// ---------- 房地產新聞（RSS） ----------

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1]) : "";
}

async function getRealEstateNews(limit = 8) {
  const q = encodeURIComponent("房地產 OR 房市 when:1d");
  const url = `https://news.google.com/rss/search?q=${q}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;
  const xml = await (await fetchWithTimeout(url)).text();

  const today = taipeiDate();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, body]) => {
    const pub = new Date(tag(body, "pubDate"));
    return {
      title: tag(body, "title"),
      source: tag(body, "source"),
      link: tag(body, "link"),
      publishedAt: isNaN(pub.getTime()) ? null : pub.toISOString(),
      _date: isNaN(pub.getTime()) ? "" : taipeiDate(pub),
    };
  });

  const todays = items.filter((i) => i._date === today);
  // 一早可能還沒有「今天」的新聞，就退回最近 24 小時
  const picked = (todays.length > 0 ? todays : items).slice(0, limit);
  return picked.map((i) => ({
    title: i.title,
    source: i.source,
    link: i.link,
    publishedAt: i.publishedAt,
  }));
}

// ---------- OpenAI 統整 ----------

async function summarize(input: {
  date: string;
  weather: unknown;
  stock: unknown;
  news: unknown;
}) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("缺少環境變數 OPENAI_API_KEY");

  const res = await fetchWithTimeout(
    "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        response_format: { type: "json_object" },
        temperature: 0.7,
        messages: [
          {
            role: "system",
            content:
              "你是一位溫暖的每日晨報助理，使用繁體中文。根據使用者提供的資料（可能有部分為 null 代表抓取失敗，請略過不要捏造），" +
              "輸出 JSON，欄位為：" +
              '{"weatherSummary": string（今天天氣重點與穿著/帶傘建議）, ' +
              '"stockSummary": string（台積電最近交易日表現，注意 tradeDate 可能不是昨天）, ' +
              '"newsSummary": string（今天房地產新聞的 2–4 個重點）, ' +
              '"encouragement": string（結合上述資訊、真誠具體的一段鼓勵話，約 50–100 字）}',
          },
          { role: "user", content: JSON.stringify(input) },
        ],
      }),
    },
    30000,
  );

  const data = await res.json();
  const raw = JSON.parse(data.choices[0].message.content) as Record<string, unknown>;

  // 模型偶爾會把欄位回成陣列，統一轉成字串（陣列用換行接起來）
  const str = (v: unknown) =>
    Array.isArray(v) ? v.map((x) => `• ${x}`).join("\n") : typeof v === "string" ? v : "";

  return {
    weatherSummary: str(raw.weatherSummary),
    stockSummary: str(raw.stockSummary),
    newsSummary: str(raw.newsSummary),
    encouragement: str(raw.encouragement),
  };
}

// ---------- 組合 ----------

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 抓所有資料 + AI 統整，產生一份晨報 */
export async function getDailyBrief(): Promise<Brief> {
  const date = taipeiDate();
  const [weatherR, stockR, newsR] = await Promise.allSettled([
    getWeather(),
    getTsmcStock(),
    getRealEstateNews(),
  ]);

  const weather = weatherR.status === "fulfilled" ? weatherR.value : null;
  const stock = stockR.status === "fulfilled" ? stockR.value : null;
  const news = newsR.status === "fulfilled" ? newsR.value : null;

  const errors: Record<string, string> = {};
  if (weatherR.status === "rejected") errors.weather = errMsg(weatherR.reason);
  if (stockR.status === "rejected") errors.stock = errMsg(stockR.reason);
  if (newsR.status === "rejected") errors.news = errMsg(newsR.reason);

  let ai = null;
  try {
    ai = await summarize({ date, weather, stock, news });
  } catch (e) {
    errors.ai = errMsg(e);
  }

  return {
    date,
    generatedAt: new Date().toISOString(),
    weather,
    stock,
    news,
    ai,
    ...(Object.keys(errors).length ? { errors } : {}),
  };
}
