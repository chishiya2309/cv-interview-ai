import mongoose from 'mongoose';

const aiTelemetryLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    taskType: {
      type: String,
      enum: [
        'PDF_PARSE',
        'CV_VALIDATE',
        'CV_ANALYZE',
        'INTERVIEW_INIT',
        'INTERVIEW_TURN',
        'INTERVIEW_SCORE',
      ],
      required: true,
    },
    provider: { type: String, required: true },
    model: { type: String, required: true },
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    estimatedCostUsd: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    status: { type: String, enum: ['SUCCESS', 'FAILED'], required: true },
    errorCode: { type: String, default: null },
    zodFirstPassSuccess: { type: Boolean, default: null },
    retryCount: { type: Number, default: 0 },
    pdfExtractionOutcome: {
      type: String,
      enum: ['text', 'vision', 'rejected', null],
      default: null,
    },
    injectionSuspected: { type: Boolean, default: false },
  },
  {
    collection: 'ai_telemetry_logs',
    timestamps: { createdAt: true, updatedAt: false },
  }
);

aiTelemetryLogSchema.index({ createdAt: -1, taskType: 1, status: 1 });
aiTelemetryLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7776000 }); // 90 days TTL

export const AiTelemetryLog =
  mongoose.models.AiTelemetryLog ||
  mongoose.model('AiTelemetryLog', aiTelemetryLogSchema);
