import mongoose from 'mongoose';

const fileShareSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FileMetadata',
      required: true,
      index: true
    },
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MonitoredFolder',
      required: true
    },
    token: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    permissions: {
      read: { type: Boolean, default: true },
      download: { type: Boolean, default: true }
    },
    expiresAt: {
      type: Date,
      default: null,
      index: true
    },
    passwordHash: {
      type: String,
      default: null,
      select: false
    },
    revokedAt: {
      type: Date,
      default: null
    },
    accessCount: {
      type: Number,
      default: 0
    },
    lastAccessedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true, versionKey: false }
);

fileShareSchema.index({ ownerId: 1, revokedAt: 1, createdAt: -1 });

fileShareSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    fileId: this.fileId.toString(),
    folderId: this.folderId.toString(),
    token: this.token,
    shareUrl: `/s/${this.token}`,
    permissions: this.permissions,
    hasPassword: !!this.passwordHash,
    expiresAt: this.expiresAt,
    revokedAt: this.revokedAt,
    accessCount: this.accessCount,
    lastAccessedAt: this.lastAccessedAt,
    createdAt: this.createdAt
  };
};

fileShareSchema.methods.isValid = function () {
  if (this.revokedAt) return false;
  if (this.expiresAt && this.expiresAt < new Date()) return false;
  return true;
};

export default mongoose.model('FileShare', fileShareSchema);