/**
 * Observer Pattern — Grafana Loki Structured JSON Push Observer
 * Batches and pushes structured JSON logs to `${lokiUrl}/loki/api/v1/push`
 * with low-cardinality labels (`service`, `level`, `operation`, `result`)
 * and full JSON payload including `requestId` for LogQL querying.
 */
class LokiLogObserver {
  constructor(lokiUrl, options = {}) {
    this.lokiUrl = lokiUrl;
    this.batchSize = options.batchSize || 20;
    this.flushIntervalMs = options.flushIntervalMs || 1500;
    this.queue = [];
    this.timer = setInterval(() => {
      this.flush().catch(() => {});
    }, this.flushIntervalMs);
    if (this.timer.unref) this.timer.unref();
  }

  update(event) {
    if (!this.lokiUrl) return;
    const nsTimestamp = `${Date.now()}000000`;
    this.queue.push({
      stream: {
        service: String(event.service || 'netflix-streaming-api'),
        level: String(event.level || 'info'),
        operation: String(event.operation || 'SYSTEM_EVENT'),
        result: String(event.result || 'ok'),
      },
      value: [nsTimestamp, JSON.stringify(event)],
    });

    if (this.queue.length >= this.batchSize || event.level === 'error' || event.level === 'warn') {
      this.flush().catch(() => {});
    }
  }

  async flush() {
    if (!this.lokiUrl || this.queue.length === 0) return;
    const batch = this.queue.splice(0, this.queue.length);

    const grouped = new Map();
    for (const item of batch) {
      const key = JSON.stringify(item.stream);
      if (!grouped.has(key)) {
        grouped.set(key, { stream: item.stream, values: [] });
      }
      grouped.get(key).values.push(item.value);
    }

    const payload = { streams: Array.from(grouped.values()) };

    try {
      await fetch(`${this.lokiUrl}/loki/api/v1/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // Fail-open: never block application traffic if Loki is temporarily unreachable
    }
  }
}

module.exports = { LokiLogObserver };
