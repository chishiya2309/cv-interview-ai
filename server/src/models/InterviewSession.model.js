import mongoose from 'mongoose';

const interviewSessionSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobWorkspace',
      required: true,
    },
    cvVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CVVersion',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetLevel: {
      type: String,
      enum: ['Intern', 'Fresher', 'Junior'],
      required: true,
    },
    status: {
      type: String,
      enum: [
        'CREATED',
        'IN_PROGRESS',
        'PROCESSING_TURN',
        'SCORING',
        'COMPLETED',
        'ABANDONED',
        'EXPIRED',
      ],
      default: 'CREATED',
    },
    isActive: { type: Boolean, default: true },
    lockedAt: { type: Date, default: null },
    currentTurnIndex: { type: Number, default: 0 },
    lastActivityAt: { type: Date, default: Date.now },
    contextSnapshot: {
      cvVersionNumber: Number,
      cvSummary: String,
      jdSummary: String,
    },
    currentTopicIndex: { type: Number, default: 0 },
    interviewPlan: { type: [mongoose.Schema.Types.Mixed], default: [] },
    answeredTopicsCount: { type: Number, default: 0 },
    totalTopicsCount: { type: Number, default: 5 },
    rollingSummary: { type: String, default: '' },
    turns: { type: [mongoose.Schema.Types.Mixed], default: [] },
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EvaluationReport',
      default: null,
    },
  },
  {
    collection: 'interview_sessions',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

interviewSessionSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
interviewSessionSchema.index({ userId: 1, workspaceId: 1, createdAt: -1 });
interviewSessionSchema.index({ workspaceId: 1, isActive: 1 });

export const InterviewSession = mongoose.model(
  'InterviewSession',
  interviewSessionSchema
);
