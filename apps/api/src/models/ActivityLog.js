import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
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
      default: null,
      index: true
    },
    source: {
      type: String,
      enum: ['user', 'agent', 'system'],
      required: true,
      index: true
    },
    action: {
      type: String,
      required: true,
      index: true
      // Examples: 'file.create', 'file.delete', 'auth.login', 'agent.connect',
      //           'share.create', 'quarantine.restore'
    },
    resourceType: {
      type: String,
      enum: ['file', 'folder', 'device', 'share', 'user', 'session', 'system'],
      default: null
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true
    },
    resourceName: {
      type: String,
      default: null
    },
    metadata: {
      type: Object,
      default: {}
      // Flexible: { relativePath, oldName, newName, sizeBytes, ... }
    },
    result: {
      type: String,
      enum: ['success', 'failure'],
      default: 'success',
      index: true
    },
    errorMessage: {
      type: String,
      default: null
    },
    ipAddress: {
      type: String,
      default: null
    },
    userAgent: {
      type: String,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false
  }
);

// ── Indexes ──
activityLogSchema.index({ ownerId: 1, createdAt: -1 });
activityLogSchema.index({ ownerId: 1, source: 1, createdAt: -1 });
activityLogSchema.index({ ownerId: 1, action: 1, createdAt: -1 });
activityLogSchema.index({ deviceId: 1, createdAt: -1 });

// ── TTL: Auto-delete logs older than 90 days (optional) ──
// Uncomment to enable:
// activityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

activityLogSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    deviceId: this.deviceId?.toString() || null,
    source: this.source,
    action: this.action,
    resourceType: this.resourceType,
    resourceId: this.resourceId?.toString() || null,
    resourceName: this.resourceName,
    metadata: this.metadata,
    result: this.result,
    errorMessage: this.errorMessage,
    ipAddress: this.ipAddress,
    userAgent: this.userAgent,
    createdAt: this.createdAt
  };
};

export default mongoose.model('ActivityLog', activityLogSchema);