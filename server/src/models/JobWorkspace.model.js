import mongoose from 'mongoose';

const jobWorkspaceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 100,
    },
    targetLevel: {
      type: String,
      enum: ['Intern', 'Fresher', 'Junior'],
      required: true,
    },
    jdText: {
      type: String,
      required: true,
      minlength: 100,
      maxlength: 15000,
    },
    jdSummary: {
      type: String,
      default: null,
    },
    isJdLocked: {
      type: Boolean,
      default: false,
    },
    latestCvVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    collection: 'job_workspaces',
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

jobWorkspaceSchema.index({ userId: 1, updatedAt: -1 });

export const JobWorkspace = mongoose.model('JobWorkspace', jobWorkspaceSchema);
