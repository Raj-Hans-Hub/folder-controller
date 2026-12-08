import mongoose from 'mongoose';

const trustedDeviceSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true },
    label: { type: String, required: true },
    addedAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name too long']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format']
    },
    phoneE164: {
      type: String,
      required: [true, 'Phone is required'],
      unique: true,
      trim: true,
      index: true,
      match: [/^\+[1-9]\d{9,14}$/, 'Phone must be in E.164 format (+919876543210)']
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false
    },
    emailVerified: {
      type: Boolean,
      default: false
    },
    phoneVerified: {
      type: Boolean,
      default: false
    },
    mfaEnabled: {
      type: Boolean,
      default: true
    },
    trustedDevices: {
      type: [trustedDeviceSchema],
      default: []
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
      index: true
    },
    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);



userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    phoneE164: this.phoneE164,
    emailVerified: this.emailVerified,
    phoneVerified: this.phoneVerified,
    mfaEnabled: this.mfaEnabled,
    status: this.status,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

export default mongoose.model('User', userSchema);