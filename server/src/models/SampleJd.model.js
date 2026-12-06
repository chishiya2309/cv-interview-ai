import mongoose from 'mongoose';

const sampleJdSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    roleCategory: {
      type: String,
      enum: ['Backend', 'Frontend', 'Fullstack', 'Mobile', 'QA'],
      required: true,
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
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'sample_jds',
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

sampleJdSchema.index({ isActive: 1, targetLevel: 1, roleCategory: 1 });

export const SampleJd = mongoose.model('SampleJd', sampleJdSchema);
