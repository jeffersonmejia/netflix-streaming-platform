/**
 * Observer Pattern — Structured JSON Console Observer
 */
class ConsoleJsonObserver {
  update(event) {
    const line = JSON.stringify(event);
    if (event.level === 'error') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }
}

module.exports = { ConsoleJsonObserver };
