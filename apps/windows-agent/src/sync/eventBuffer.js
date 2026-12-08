import { logger } from '../logging/logger.js';

const MAX_BUFFER_SIZE = 100;
const FLUSH_INTERVAL_MS = 2000;

export class EventBuffer {
  constructor({ onFlush }) {
    this.buffer = [];
    this.onFlush = onFlush;
    this.flushTimer = null;
    this.batchCounter = 0;
  }

  push(event) {
    this.buffer.push(event);

    if (this.buffer.length >= MAX_BUFFER_SIZE) {
      this.flush();
      return;
    }

    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flush(), FLUSH_INTERVAL_MS);
    }
  }

  async flush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    if (this.buffer.length === 0) return;

    const events = this.buffer;
    this.buffer = [];
    this.batchCounter++;

    const batchId = `batch-${Date.now()}-${this.batchCounter}`;

    try {
      logger.debug('Flushing events', { batchId, count: events.length });
      await this.onFlush({ batchId, events });
    } catch (error) {
      logger.error('Failed to flush events', { error: error.message });
      // Re-queue on failure (bounded)
      this.buffer.unshift(...events.slice(0, 50));
    }
  }

  async shutdown() {
    await this.flush();
  }
}