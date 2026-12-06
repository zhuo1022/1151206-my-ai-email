"use client";

import { useCallback, useEffect, useState } from "react";
import type { Brief } from "@/lib/types";

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function Card({
  title,
  icon,
  error,
  children,
  className = "",
}: {
  title: string;
  icon: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-black/[.08] bg-white p-6 shadow-sm dark:border-white/[.12] dark:bg-zinc-900 ${className}`}
    >
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
        <span aria-hidden>{icon}</span>
        {title}
      </h2>
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          ⚠️ {error}
        </p>
      )}
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-zinc-500 dark:text-zinc-400">{label}</div>
      <div className="text-base font-medium">{value}</div>
    </div>
  );
}

function AiNote({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p className="mt-4 whitespace-pre-line rounded-lg bg-zinc-50 px-3 py-2 text-sm leading-6 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
      🤖 {text}
    </p>
  );
}

export default function Home() {
  const [data, setData] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // 只在非同步回呼裡 setState（避免在 effect 中同步 setState）
  const fetchAndApply = useCallback(() => {
    return fetch("/api/daily-brief", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Brief>;
      })
      .then((json) => {
        setData(json);
        setFetchError(null);
      })
      .catch((e) => setFetchError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchAndApply();
  }, [fetchAndApply]);

  const load = () => {
    setLoading(true);
    fetchAndApply();
  };

  const errors = data?.errors ?? {};
  const { weather, stock, news, ai } = data ?? {};
  const up = (stock?.change ?? 0) > 0;
  const down = (stock?.change ?? 0) < 0;
  // 台股慣例：漲紅跌綠
  const changeColor = up ? "text-red-600" : down ? "text-green-600" : "text-zinc-500";

  return (
    <div className="flex flex-1 justify-center bg-zinc-50 font-sans text-zinc-900 dark:bg-black dark:text-zinc-100">
      <main className="w-full max-w-5xl px-4 py-10 sm:px-8">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Daily News</h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {data ? `${data.date} · 更新於 ${fmtTime(data.generatedAt)}` : "載入中…"}
            </p>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {loading ? "更新中…" : "重新整理"}
          </button>
        </header>

        {fetchError && (
          <p className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-red-700 dark:bg-red-950/40 dark:text-red-300">
            無法取得資料：{fetchError}
          </p>
        )}

        {loading && !data && (
          <div className="grid gap-6 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800"
              />
            ))}
          </div>
        )}

        {data && (
          <div className={`grid gap-6 md:grid-cols-2 ${loading ? "opacity-60" : ""}`}>
            {/* 天氣 */}
            <Card title="今日天氣" icon="🌤️" error={errors.weather}>
              {weather && (
                <>
                  <div className="flex items-baseline gap-3">
                    <span className="text-5xl font-bold">
                      {Math.round(weather.current.temperature)}°
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-400">
                      {weather.location} · 現在{weather.current.description}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-4">
                    <Stat label="今日概況" value={weather.description} />
                    <Stat label="最高 / 最低" value={`${weather.tempMax}° / ${weather.tempMin}°`} />
                    <Stat label="降雨機率" value={`${weather.rainChance}%`} />
                    <Stat label="體感溫度" value={`${weather.current.feelsLike}°`} />
                    <Stat label="濕度" value={`${weather.current.humidity}%`} />
                    <Stat label="觀測時間" value={weather.current.time.slice(11)} />
                  </div>
                  <AiNote text={ai?.weatherSummary} />
                  <p className="mt-3 text-xs text-zinc-400">資料來源：{weather.source}</p>
                </>
              )}
            </Card>

            {/* 台積電 */}
            <Card title="台積電（2330）" icon="📈" error={errors.stock}>
              {stock && (
                <>
                  <div className="flex items-baseline gap-3">
                    <span className="text-5xl font-bold">{stock.close.toLocaleString()}</span>
                    <span className={`text-lg font-semibold ${changeColor}`}>
                      {up ? "▲" : down ? "▼" : "－"} {Math.abs(stock.change)}
                      {stock.changePercent !== null && ` (${stock.changePercent}%)`}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    交易日 {stock.tradeDate}
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-4">
                    <Stat label="開盤" value={stock.open.toLocaleString()} />
                    <Stat label="最高" value={stock.high.toLocaleString()} />
                    <Stat label="最低" value={stock.low.toLocaleString()} />
                    <Stat
                      label="成交量（張）"
                      value={Math.round(stock.volumeShares / 1000).toLocaleString()}
                    />
                  </div>
                  <AiNote text={ai?.stockSummary} />
                  <p className="mt-3 text-xs text-zinc-400">
                    {stock.note}｜資料來源：{stock.source}
                  </p>
                </>
              )}
            </Card>

            {/* 房地產新聞 */}
            <Card title="今日房地產新聞" icon="🏠" error={errors.news} className="md:col-span-2">
              <AiNote text={ai?.newsSummary} />
              {news && news.length > 0 ? (
                <ul className="mt-4 divide-y divide-black/[.06] dark:divide-white/[.08]">
                  {news.map((n) => (
                    <li key={n.link} className="py-3">
                      <a
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium hover:underline"
                      >
                        {n.title}
                      </a>
                      <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {n.source}
                        {n.publishedAt && ` · ${fmtTime(n.publishedAt)}`}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                !errors.news && <p className="mt-4 text-zinc-500">今天還沒有相關新聞</p>
              )}
            </Card>

            {/* 鼓勵的話 */}
            <Card
              title="給你的一段話"
              icon="💪"
              error={errors.ai}
              className="md:col-span-2 bg-gradient-to-br from-amber-50 to-rose-50 dark:from-amber-950/30 dark:to-rose-950/30"
            >
              {ai?.encouragement ? (
                <p className="text-lg leading-8">{ai.encouragement}</p>
              ) : (
                !errors.ai && <p className="text-zinc-500">（沒有產生內容）</p>
              )}
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
