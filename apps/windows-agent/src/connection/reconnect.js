import { logger } from '../logging/logger.js';

export class ReconnectStrategy {
  constructor({ minDelay = 1000, maxDelay = 60000, factor = 2, jitter = 0.2 } = {}) {
    this.minDelay = minDelay;
    this.maxDelay = maxDelay;
    this.factor = factor;
    this.jitter = jitter;
    this.attempt = 0;
  }

  reset() {
    this.attempt = 0;
  }

  nextDelay() {
    const base = Math.min(this.minDelay * Math.pow(this.factor, this.attempt), this.maxDelay);
    // Add jitter ±20%
    const jitterAmount = base * this.jitter * (Math.random() * 2 - 1);
    const delay = Math.max(500, Math.round(base + jitterAmount));

    this.attempt++;
    logger.info(`Reconnect attempt #${this.attempt}, waiting ${delay}ms`);
    return delay;
  }
}