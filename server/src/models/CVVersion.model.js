import mongoose from 'mongoose';

const cvVersionSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobWorkspace',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['DRAFT', 'ANALYZED'],
      default: 'DRAFT',
    },
    versionNumber: {
      type: Number,
      default: null,
    },
    contentHash: {
      type: String,
      required: true,
    },
    extractionMeta: {
      method: {
        type: String,
        enum: ['text', 'vision', 'pasted'],
        required: true,
      },
      originalFileName: { type: String, default: null },
      pageCount: { type: Number, default: null },
      warnings: { type: [String], default: [] },
    },
    piiSignals: {
      hasContactInfo: { type: Boolean, default: false },
      hasGithubLink: { type: Boolean, default: false },
      hasPortfolioLink: { type: Boolean, default: false },
    },
    parsedData: {
      summary: { type: String, default: '' },
      skills: { type: [String], default: [] },
      projects: { type: [mongoose.Schema.Types.Mixed], default: [] },
      experiences: { type: [mongoose.Schema.Types.Mixed], default: [] },
      education: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    cvSummary: { type: String, default: null },
    latestReportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EvaluationReport',
      default: null,
    },
    expiresAt: { type: Date, default: null },
  },
  {
    collection: 'cv_versions',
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

cvVersionSchema.index(
  { workspaceId: 1, versionNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: 'ANALYZED',
      versionNumber: { $exists: true },
    },
  }
);
cvVersionSchema.index({ workspaceId: 1, userId: 1, status: 1, versionNumber: -1 });
cvVersionSchema.index({ workspaceId: 1, contentHash: 1, status: 1 });
cvVersionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const CVVersion = mongoose.model('CVVersion', cvVersionSchema);
