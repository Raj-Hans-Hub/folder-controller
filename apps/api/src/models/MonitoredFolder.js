import mongoose from 'mongoose';

const monitoredFolderSchema = new mongoose.Schema(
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
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    path: {
      type: String,
      required: true,
      trim: true
    },
    normalizedPath: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    status: {
      type: String,
      enum: ['pending', 'active', 'paused', 'removed', 'error'],
      default: 'pending',
      index: true
    },
    statusMessage: {
      type: String,
      default: null
    },
    exclusions: {
      paths: { type: [String], default: [] },
      extensions: { type: [String], default: [] }
    },
    monitoringRules: {
      maxFileSizeMB: { type: Number, default: 100 },
      followSymlinks: { type: Boolean, default: false },
      recursive: { type: Boolean, default: true }
    },
    stats: {
      fileCount: { type: Number, default: 0 },
      folderCount: { type: Number, default: 0 },
      totalSizeBytes: { type: Number, default: 0 },
      lastScanAt: { type: Date, default: null }
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

monitoredFolderSchema.index({ ownerId: 1, deviceId: 1 });
monitoredFolderSchema.index({ ownerId: 1, deviceId: 1, normalizedPath: 1 }, { unique: true });
monitoredFolderSchema.index({ ownerId: 1, status: 1 });

monitoredFolderSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    deviceId: this.deviceId ? this.deviceId.toString() : null,
    label: this.label,
    path: this.path,
    status: this.status,
    statusMessage: this.statusMessage,
    exclusions: this.exclusions,
    monitoringRules: this.monitoringRules,
    stats: this.stats,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};
export default mongoose.model('MonitoredFolder', monitoredFolderSchema);