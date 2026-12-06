import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['candidate', 'admin'],
      default: 'candidate',
    },
    status: {
      type: String,
      enum: ['active', 'locked'],
      default: 'active',
    },
    lockReason: {
      type: String,
      default: null,
    },
    customQuotaOverride: {
      dailyCvQuota: { type: Number, default: null },
      dailyInterviewQuota: { type: Number, default: null },
      dailyParseQuota: { type: Number, default: null },
    },
  },
  {
    collection: 'users',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, status: 1, createdAt: -1 });

export const User = mongoose.model('User', userSchema);
