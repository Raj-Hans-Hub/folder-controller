import mongoose from 'mongoose';

const pcDeviceSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    deviceName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    deviceFingerprint: {
      type: String,
      required: true,
      index: true
    },
    agentVersion: {
      type: String,
      default: '1.0.0'
    },
    osInfo: {
      name: { type: String, default: null },
      version: { type: String, default: null },
      arch: { type: String, default: null },
      hostname: { type: String, default: null }
    },
    deviceSecretHash: {
      type: String,
      required: true,
      select: false
    },
    status: {
      type: String,
      enum: ['online', 'offline', 'disabled'],
      default: 'offline',
      index: true
    },
    lastSeenAt: {
      type: Date,
      default: null
    },
    lastSyncAt: {
      type: Date,
      default: null
    },
    socketId: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

pcDeviceSchema.index({ ownerId: 1, deviceFingerprint: 1 }, { unique: true });
pcDeviceSchema.index({ ownerId: 1, status: 1 });

pcDeviceSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    deviceName: this.deviceName,
    deviceFingerprint: this.deviceFingerprint,
    agentVersion: this.agentVersion,
    osInfo: this.osInfo,
    status: this.status,
    lastSeenAt: this.lastSeenAt,
    lastSyncAt: this.lastSyncAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

export default mongoose.model('PCDevice', pcDeviceSchema);