import mongoose from 'mongoose';

const evaluationReportSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobWorkspace',
      required: true,
    },
    reportType: {
      type: String,
      enum: ['CV_ANALYSIS', 'INTERVIEW_SCORECARD'],
      required: true,
    },
    targetLevel: {
      type: String,
      enum: ['Intern', 'Fresher', 'Junior'],
      required: true,
    },
    cvVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CVVersion',
      required: true,
    },
    cvVersionNumber: { type: Number, required: true },
    interviewSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InterviewSession',
      default: null,
    },
    rubricSnapshot: {
      rubricVersion: { type: Number, required: true },
      appliedWeights: { type: mongoose.Schema.Types.Mixed, required: true },
    },
    totalScore: { type: Number, required: true },
    cvAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
    interviewScorecard: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  {
    collection: 'evaluation_reports',
    timestamps: { createdAt: true, updatedAt: false },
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

evaluationReportSchema.index({ userId: 1, reportType: 1, workspaceId: 1, createdAt: 1 });
evaluationReportSchema.index({ workspaceId: 1, reportType: 1, cvVersionId: 1 });
evaluationReportSchema.index({
  userId: 1,
  reportType: 1,
  'interviewScorecard.includeInDefaultAvg': 1,
  createdAt: 1,
});

export const EvaluationReport = mongoose.model(
  'EvaluationReport',
  evaluationReportSchema
);
