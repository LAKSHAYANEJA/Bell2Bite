import { EventEmitter } from 'node:events';

export interface RealtimeEventEnvelope {
  event: string;
  data: unknown;
  timestamp: string;
}

class LiveSyncBus extends EventEmitter {
  private metricObserver: ((category: string) => void) | null = null;

  constructor() {
    super();
    this.setMaxListeners(500);
  }

  setNotificationMetricObserver(fn: ((category: string) => void) | null) {
    this.metricObserver = fn;
  }

  recordNotificationMetric(category: string) {
    try {
      this.metricObserver?.(category);
    } catch {
      // Never block notifications on telemetry observer failure
    }
  }

  emitToUser(userId: string, event: string, data: unknown) {
    const payload: RealtimeEventEnvelope = {
      event,
      data,
      timestamp: new Date().toISOString(),
    };
    this.emit(`user:${userId}`, payload);
  }

  emitToCollege(collegeId: string, event: string, data: unknown) {
    const payload: RealtimeEventEnvelope = {
      event,
      data,
      timestamp: new Date().toISOString(),
    };
    this.emit(`college:${collegeId}`, payload);
  }

  subscribeUser(userId: string, handler: (msg: RealtimeEventEnvelope) => void): () => void {
    const ch = `user:${userId}`;
    this.on(ch, handler);
    return () => this.off(ch, handler);
  }

  subscribeCollege(collegeId: string, handler: (msg: RealtimeEventEnvelope) => void): () => void {
    const ch = `college:${collegeId}`;
    this.on(ch, handler);
    return () => this.off(ch, handler);
  }
}

export const liveSyncBus = new LiveSyncBus();
