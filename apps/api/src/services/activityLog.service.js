import ActivityLog from '../models/ActivityLog.js';
import logger from '../config/logger.js';

// ─────────────────────────── LOG CREATION ───────────────────────────

export async function logActivity({
  ownerId,
  deviceId = null,
  source = 'user',
  action,
  resourceType = null,
  resourceId = null,
  resourceName = null,
  metadata = {},
  result = 'success',
  errorMessage = null,
  ipAddress = null,
  userAgent = null
}) {
  try {
    const log = await ActivityLog.create({
      ownerId,
      deviceId,
      source,
      action,
      resourceType,
      resourceId,
      resourceName,
      metadata,
      result,
      errorMessage,
      ipAddress,
      userAgent
    });

    logger.debug('Activity logged', {
      logId: log._id.toString(),
      action,
      source
    });

    return log;
  } catch (error) {
    // Never throw — logging failure shouldn't break user action
    logger.error('Failed to log activity', {
      action,
      error: error.message
    });
    return null;
  }
}

// Convenience wrappers

export function logUserAction({
  ownerId,
  deviceId,
  action,
  resourceType,
  resourceId,
  resourceName,
  metadata,
  result,
  errorMessage,
  req
}) {
  return logActivity({
    ownerId,
    deviceId,
    source: 'user',
    action,
    resourceType,
    resourceId,
    resourceName,
    metadata,
    result,
    errorMessage,
    ipAddress: req?.ip || null,
    userAgent: req?.headers?.['user-agent'] || null
  });
}

export function logAgentAction({
  ownerId,
  deviceId,
  action,
  resourceType,
  resourceId,
  resourceName,
  metadata,
  result,
  errorMessage
}) {
  return logActivity({
    ownerId,
    deviceId,
    source: 'agent',
    action,
    resourceType,
    resourceId,
    resourceName,
    metadata,
    result,
    errorMessage
  });
}

export function logSystemAction({
  ownerId,
  deviceId,
  action,
  resourceType,
  resourceId,
  resourceName,
  metadata,
  result,
  errorMessage
}) {
  return logActivity({
    ownerId,
    deviceId,
    source: 'system',
    action,
    resourceType,
    resourceId,
    resourceName,
    metadata,
    result,
    errorMessage
  });
}

// ─────────────────────────── LIST / QUERY ───────────────────────────

export async function listActivities({
  userId,
  source = null,
  action = null,
  resourceType = null,
  deviceId = null,
  from = null,
  to = null,
  limit = 100,
  skip = 0
}) {
  const query = { ownerId: userId };

  if (source) query.source = source;
  if (action) query.action = { $regex: new RegExp(action, 'i') };
  if (resourceType) query.resourceType = resourceType;
  if (deviceId) query.deviceId = deviceId;

  if (from || to) {
    query.createdAt = {};
    if (from) query.createdAt.$gte = new Date(from);
    if (to) query.createdAt.$lte = new Date(to);
  }

  const [items, total] = await Promise.all([
    ActivityLog.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Math.min(limit, 500))
      .lean(),
    ActivityLog.countDocuments(query)
  ]);

  return {
    items: items.map((i) => ({
      id: i._id.toString(),
      deviceId: i.deviceId?.toString() || null,
      source: i.source,
      action: i.action,
      resourceType: i.resourceType,
      resourceId: i.resourceId?.toString() || null,
      resourceName: i.resourceName,
      metadata: i.metadata,
      result: i.result,
      errorMessage: i.errorMessage,
      ipAddress: i.ipAddress,
      userAgent: i.userAgent,
      createdAt: i.createdAt
    })),
    total,
    limit,
    skip
  };
}

// ─────────────────────────── STATS ───────────────────────────

export async function getActivityStats({ userId, days = 7 }) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [bySource, byAction, byResult, recentCount] = await Promise.all([
    ActivityLog.aggregate([
      { $match: { ownerId: userId, createdAt: { $gte: since } } },
      { $group: { _id: '$source', count: { $sum: 1 } } }
    ]),
    ActivityLog.aggregate([
      { $match: { ownerId: userId, createdAt: { $gte: since } } },
      { $group: { _id: '$action', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]),
    ActivityLog.aggregate([
      { $match: { ownerId: userId, createdAt: { $gte: since } } },
      { $group: { _id: '$result', count: { $sum: 1 } } }
    ]),
    ActivityLog.countDocuments({ ownerId: userId, createdAt: { $gte: since } })
  ]);

  return {
    days,
    totalCount: recentCount,
    bySource: Object.fromEntries(bySource.map((s) => [s._id, s.count])),
    byResult: Object.fromEntries(byResult.map((r) => [r._id, r.count])),
    topActions: byAction.map((a) => ({ action: a._id, count: a.count }))
  };
}