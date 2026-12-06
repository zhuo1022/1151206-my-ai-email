import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// 每次寄信的紀錄：寄件資訊 + 寄出當下的完整晨報資料

const SentEmailSchema = new Schema(
  {
    from: { type: String, required: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    status: { type: String, enum: ["sent", "failed"], required: true },
    resendId: { type: String }, // 成功時 Resend 回傳的 id
    error: { type: String }, // 失敗原因

    // 晨報內容
    briefDate: { type: String, required: true, index: true }, // YYYY-MM-DD
    briefGeneratedAt: { type: Date },
    weather: { type: Schema.Types.Mixed },
    stock: { type: Schema.Types.Mixed },
    news: { type: Schema.Types.Mixed },
    ai: { type: Schema.Types.Mixed },
    briefErrors: { type: Schema.Types.Mixed },
  },
  { timestamps: true, collection: "sent_emails" },
);

export type SentEmailDoc = InferSchemaType<typeof SentEmailSchema>;

// 熱重載時避免重複定義 model
export const SentEmail: Model<SentEmailDoc> =
  (mongoose.models.SentEmail as Model<SentEmailDoc>) ??
  mongoose.model<SentEmailDoc>("SentEmail", SentEmailSchema);
