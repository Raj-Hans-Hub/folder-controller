import mongoose from 'mongoose';

const fileMetadataSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'PCDevice', required: true, index: true },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'MonitoredFolder', required: true, index: true },
    relativePath: { type: String, required: true, trim: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['file', 'folder'], required: true },
    extension: { type: String, default: null, lowercase: true },
    mimeType: { type: String, default: null },
    sizeBytes: { type: Number, default: 0 },
    contentHash: { type: String, default: null },
    modifiedAtFs: { type: Date, default: null },
    status: { type: String, enum: ['active', 'deleted'], default: 'active', index: true },
    isLocked: { type: Boolean, default: false },       // ← YEH
    isHidden: { type: Boolean, default: false },       // ← YEH
    deletedAt: { type: Date, default: null }
  },
  { timestamps: true, versionKey: false }
);

fileMetadataSchema.index({ ownerId: 1, folderId: 1, relativePath: 1 }, { unique: true });
fileMetadataSchema.index({ ownerId: 1, status: 1 });
fileMetadataSchema.index({ ownerId: 1, folderId: 1, modifiedAtFs: -1 });
fileMetadataSchema.index({ ownerId: 1, contentHash: 1 });

fileMetadataSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    deviceId: this.deviceId.toString(),
    folderId: this.folderId.toString(),
    relativePath: this.relativePath,
    name: this.name,
    type: this.type,
    extension: this.extension,
    mimeType: this.mimeType,
    sizeBytes: this.sizeBytes,
    contentHash: this.contentHash,
    modifiedAtFs: this.modifiedAtFs,
    status: this.status,
    isLocked: this.isLocked || false,     // ← YEH (response ke liye)
    isHidden: this.isHidden || false,     // ← YEH (response ke liye)
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

export default mongoose.model('FileMetadata', fileMetadataSchema);