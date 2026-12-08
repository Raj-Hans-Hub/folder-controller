import mongoose from 'mongoose';

const syncJobSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PCDevice',
      required: true,
      index: true
    },
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MonitoredFolder',
      default: null
    },
    type: {
      type: String,
      required: true,
      // 'file.create', 'file.upload', 'file.rename', 'file.delete',
      // 'file.copy', 'file.move', 'file.lock', 'file.hide', etc.
    },
    payload: {
      type: Object,
      required: true
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed', 'cancelled'],
      default: 'pending',
      index: true
    },
    attempts: {
      type: Number,
      default: 0
    },
    maxAttempts: {
      type: Number,
      default: 3
    },
    lastError: {
      type: String,
      default: null
    },
    result: {
      type: Object,
      default: null
    },
    scheduledAt: {
      type: Date,
      default: Date.now
    },
    startedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    userNotified: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true, versionKey: false }
);

syncJobSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
syncJobSchema.index({ deviceId: 1, status: 1 });

syncJobSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    deviceId: this.deviceId.toString(),
    folderId: this.folderId?.toString() || null,
    type: this.type,
    status: this.status,
    attempts: this.attempts,
    maxAttempts: this.maxAttempts,
    lastError: this.lastError,
    result: this.result,
    scheduledAt: this.scheduledAt,
    startedAt: this.startedAt,
    completedAt: this.completedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

export default mongoose.model('SyncJob', syncJobSchema);