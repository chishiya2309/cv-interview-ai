import mongoose from 'mongoose';

const cvWeightsSchema = new mongoose.Schema(
  {
    C1: { type: Number, required: true, min: 0, max: 100 },
    C2: { type: Number, required: true, min: 0, max: 100 },
    C3: { type: Number, required: true, min: 0, max: 100 },
    C4: { type: Number, required: true, min: 0, max: 100 },
    C5: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false }
);

const interviewWeightsSchema = new mongoose.Schema(
  {
    technical: { type: Number, required: true, min: 0, max: 100 },
    structure: { type: Number, required: true, min: 0, max: 100 },
    practical: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false }
);

const levelRubricSchema = new mongoose.Schema(
  {
    cvWeights: { type: cvWeightsSchema, required: true },
    interviewWeights: { type: interviewWeightsSchema, required: true },
  },
  { _id: false }
);

const systemConfigSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: 'GLOBAL_CONFIG',
    },
    quotas: {
      defaultDailyCvQuota: { type: Number, default: 5, min: 0 },
      defaultDailyInterviewQuota: { type: Number, default: 3, min: 0 },
      defaultDailyParseQuota: { type: Number, default: 15, min: 0 },
      maxTurnsPerInterview: { type: Number, default: 15, min: 5, max: 30 },
    },
    rubricVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    rubrics: {
      Intern: { type: levelRubricSchema, required: true },
      Fresher: { type: levelRubricSchema, required: true },
      Junior: { type: levelRubricSchema, required: true },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'system_configs',
    timestamps: { createdAt: false, updatedAt: true },
  }
);

export const SystemConfig = mongoose.model('SystemConfig', systemConfigSchema);
