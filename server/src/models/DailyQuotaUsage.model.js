import mongoose from 'mongoose';

const dailyQuotaUsageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    dateKey: {
      type: String,
      required: true, // YYYY-MM-DD in Asia/Ho_Chi_Minh
    },
    cvAnalyzeUsed: { type: Number, default: 0, min: 0 },
    interviewUsed: { type: Number, default: 0, min: 0 },
    pdfParseUsed: { type: Number, default: 0, min: 0 },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: 'daily_quota_usages',
    timestamps: { createdAt: false, updatedAt: true },
  }
);

dailyQuotaUsageSchema.index({ userId: 1, dateKey: 1 }, { unique: true });
dailyQuotaUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DailyQuotaUsage = mongoose.model(
  'DailyQuotaUsage',
  dailyQuotaUsageSchema
);
