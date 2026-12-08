import crypto from 'node:crypto';
import SyncJob from '../models/SyncJob.js';
import PCDevice from '../models/PCDevice.js';
import { sendAgentCommand } from './folder.service.js';
import logger from '../config/logger.js';
import FileMetadata from '../models/FileMetadata.js'; // ⭐ Import add karo
// ─────────────────────────── ENQUEUE ───────────────────────────

export async function enqueueJob({
  ownerId,
  deviceId,
  folderId = null,
  type,
  payload,
  idempotencyKey = null
}) {
  const key = idempotencyKey || `${type}:${crypto.randomBytes(16).toString('hex')}`;

  // Idempotency check
  const existing = await SyncJob.findOne({ idempotencyKey: key });
  if (existing) {
    logger.info('Sync job already exists (idempotent)', {
      jobId: existing._id.toString(),
      idempotencyKey: key
    });
    return existing;
  }

  const job = await SyncJob.create({
    ownerId,
    deviceId,
    folderId,
    type,
    payload,
    idempotencyKey: key,
    status: 'pending'
  });

  logger.info('Sync job queued', {
    jobId: job._id.toString(),
    type,
    deviceId: deviceId.toString()
  });

  return job;
}

// ─────────────────────────── GET PENDING JOBS ───────────────────────────

export async function getPendingJobsForDevice({ deviceId }) {
  return await SyncJob.find({
    deviceId,
    status: { $in: ['pending', 'failed'] },
    attempts: { $lt: 3 }
  })
    .sort({ scheduledAt: 1, createdAt: 1 })
    .limit(50);
}

// ─────────────────────────── PROCESS QUEUE ───────────────────────────

export async function processPendingJobs({ io, deviceId, userId }) {
  // ⭐ Small buffer to ensure agent watchers are fully ready
  // even after 'folders:ready' signal (some initialization may lag)
  await new Promise((resolve) => setTimeout(resolve, 500));

  const jobs = await getPendingJobsForDevice({ deviceId });

  if (jobs.length === 0) {
    logger.info('No pending jobs', { deviceId: deviceId.toString() });
    return { processed: 0, failed: 0 };
  }

  logger.info('Processing pending jobs', {
    deviceId: deviceId.toString(),
    count: jobs.length
  });

  let processed = 0;
  let failed = 0;

  for (const job of jobs) {
    try {
      // Mark as processing
      await SyncJob.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'processing',
            startedAt: new Date(),
            lastError: null
          },
          $inc: { attempts: 1 }
        }
      );

      // Send to agent
      const result = await sendAgentCommand({
        io,
        deviceId,
        commandType: job.type,
        args: job.payload,
        timeoutMs: 60000
      });

      // Success
      await SyncJob.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'completed',
            completedAt: new Date(),
            result,
            userNotified: false
          }
        }
      );

      processed++;
      logger.info('Sync job completed', {
        jobId: job._id.toString(),
        type: job.type
      });

      // Emit real-time notification to user
      if (userId) {
        io.of('/client')
          .to(`user:${userId}`)
          .emit('sync:job:completed', {
            jobId: job._id.toString(),
            type: job.type
          });
      }
    } catch (error) {
      failed++;
      logger.error('Sync job failed', {
        jobId: job._id.toString(),
        type: job.type,
        error: error.message,
        attempt: job.attempts + 1
      });

      const newAttempts = job.attempts + 1;
      const canRetry = newAttempts < job.maxAttempts;

      const update = {
        $set: {
          status: canRetry ? 'pending' : 'failed',
          lastError: error.message
        }
      };

      if (canRetry) {
        // Exponential backoff: 2^attempts seconds
        update.$set.scheduledAt = new Date(
          Date.now() + Math.pow(2, newAttempts) * 1000
        );
      }

      await SyncJob.updateOne({ _id: job._id }, update);

      if (userId) {
        io.of('/client')
          .to(`user:${userId}`)
          .emit('sync:job:failed', {
            jobId: job._id.toString(),
            type: job.type,
            error: error.message,
            willRetry: canRetry
          });
      }
    }
  }

  return { processed, failed };
}

// ─────────────────────────── LIST JOBS ───────────────────────────



export async function listJobs({ userId, status = null, limit = 50 }) {
  const query = { ownerId: userId };
  if (status) query.status = status;

  const jobs = await SyncJob.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  // Fetch file names for jobs that have fileId in payload
  const fileIds = jobs
    .map((j) => j.payload?.fileId)
    .filter(Boolean)
    .map((id) => {
      try {
        return new mongoose.Types.ObjectId(id);
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  const files = fileIds.length > 0
    ? await FileMetadata.find({ _id: { $in: fileIds } }).select('name relativePath').lean()
    : [];

  const fileMap = new Map(files.map((f) => [f._id.toString(), f]));

  return jobs.map((j) => {
    const fileInfo = j.payload?.fileId ? fileMap.get(j.payload.fileId) : null;
    
    // Get display name from various sources
    let displayName = fileInfo?.name || 'Unknown';
    let displayPath = fileInfo?.relativePath || '';
    
    // Fallbacks from payload (for queued jobs where file doesn't exist yet)
    if (!fileInfo) {
      if (j.payload?.name) displayName = j.payload.name;
      else if (j.payload?.fileName) displayName = j.payload.fileName;
      else if (j.payload?.relativePath) {
        displayName = j.payload.relativePath.split(/[\\/]/).pop();
      }
      displayPath = j.payload?.relativePath || j.payload?.parentRelativePath || '';
    }

    return {
      id: j._id.toString(),
      type: j.type,
      fileName: displayName,
      filePath: displayPath,
      status: j.status,
      attempts: j.attempts,
      maxAttempts: j.maxAttempts,
      lastError: j.lastError,
      result: j.result,
      createdAt: j.createdAt,
      completedAt: j.completedAt
    };
  });
}

// ─────────────────────────── CANCEL ───────────────────────────
export async function cancelJob({ userId, jobId }) {
  const job = await SyncJob.findOne({
    _id: jobId,
    ownerId: userId
  });

  if (!job) {
    throw new Error('Job not found');
  }

  // Cannot cancel currently processing jobs
  if (job.status === 'processing') {
    throw new Error('Cannot cancel a job that is currently processing');
  }

  // For completed/failed/cancelled — allow delete (remove from DB)
  if (['completed', 'failed', 'cancelled'].includes(job.status)) {
    await SyncJob.deleteOne({ _id: job._id });
    logger.info('Sync job deleted', { jobId, status: job.status });
    return { deleted: true };
  }

  // For pending — cancel it
  job.status = 'cancelled';
  await job.save();

  logger.info('Sync job cancelled', { jobId });
  return { cancelled: true, job: job.toSafeJSON() };
}

// ─────────────────────────── RESET STUCK JOBS (startup recovery) ───────────────────────────

export async function resetStuckJobs() {
  const result = await SyncJob.updateMany(
    {
      status: 'processing',
      startedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) } // 5 min ago
    },
    {
      $set: { status: 'pending' }
    }
  );

  if (result.modifiedCount > 0) {
    logger.warn('Reset stuck sync jobs', {
      count: result.modifiedCount
    });
  }

  return result.modifiedCount;
}