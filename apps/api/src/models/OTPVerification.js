import mongoose from 'mongoose';

const otpVerificationSchema = new mongoose.Schema(
  {
    identifier: {
      type: String,
      required: true,
      index: true,
      trim: true
    },
    channel: {
      type: String,
      enum: ['email', 'whatsapp', 'sms'],
      required: true
    },
    purpose: {
      type: String,
      enum: ['signup', 'login', 'password_reset'],
      required: true,
      index: true
    },
    otpHash: {
      type: String,
      required: true
    },
    salt: {
      type: String,
      required: true
    },
    attempts: {
      type: Number,
      default: 0
    },
    maxAttempts: {
      type: Number,
      default: 5
    },
    expiresAt: {
      type: Date,
      required: true
    },
    consumedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false
  }
);

otpVerificationSchema.index({ identifier: 1, purpose: 1 });
otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('OTPVerification', otpVerificationSchema);