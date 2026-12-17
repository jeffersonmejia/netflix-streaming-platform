/**
 * Observer Pattern — EventBus (Subject)
 * Allows decoupled observers (ConsoleJsonObserver, LokiLogObserver, etc.)
 * to subscribe to structured application & security events (OCP).
 */
class EventBus {
  constructor(serviceName) {
    this.serviceName = serviceName;
    this.observers = [];
  }

  subscribe(observer) {
    if (observer && typeof observer.update === 'function') {
      this.observers.push(observer);
    }
    return this;
  }

  emit(event) {
    const normalized = {
      timestamp: new Date().toISOString(),
      level: event.level || 'info',
      service: this.serviceName,
      operation: event.operation || 'SYSTEM_EVENT',
      requestId: event.requestId || 'system',
      result: event.result || 'ok',
      httpStatus: event.httpStatus ?? null,
      durationMs: event.durationMs ?? null,
      method: event.method ?? null,
      path: event.path ?? null,
      userSub: event.userSub ?? null,
      role: event.role ?? null,
      entity: event.entity ?? null,
      entityId: event.entityId != null ? String(event.entityId) : null,
      message: event.message || '',
    };

    for (const observer of this.observers) {
      try {
        const res = observer.update(normalized);
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Observers must never crash business requests
      }
    }
  }
}

module.exports = { EventBus };
