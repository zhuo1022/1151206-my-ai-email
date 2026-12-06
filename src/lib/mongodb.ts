import mongoose from "mongoose";

// 共用 MongoDB 連線。dev 模式熱重載時會重複載入模組，
// 所以把連線快取在 globalThis，避免每次都開新連線。

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const g = globalThis as typeof globalThis & { _mongoose?: Cache };
const cache: Cache = g._mongoose ?? (g._mongoose = { conn: null, promise: null });

export async function connectDB() {
  if (cache.conn) return cache.conn;

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("缺少環境變數 MONGODB_URI");

  if (!cache.promise) {
    cache.promise = mongoose.connect(uri, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 10000,
    });
  }

  try {
    cache.conn = await cache.promise;
  } catch (e) {
    cache.promise = null; // 失敗就清掉，下次重試
    throw e;
  }
  return cache.conn;
}
