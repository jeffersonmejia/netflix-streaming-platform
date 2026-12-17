const { createContainer } = require('./container');
const { createApp } = require('./app');

const container = createContainer();
const app = createApp(container);

const server = app.listen(container.env.port, () => {
  container.eventBus.emit({
    level: 'info',
    operation: 'SERVER_STARTED',
    requestId: 'boot',
    result: 'ready',
    httpStatus: 200,
    message: `Netflix Streaming Platform listening on http://localhost:${container.env.port}`,
  });
});

async function shutdown(signal) {
  container.eventBus.emit({
    level: 'info',
    operation: 'SERVER_SHUTDOWN',
    requestId: 'shutdown',
    result: 'closing',
    message: `Received ${signal}, shutting down gracefully...`,
  });
  await container.lokiObserver.flush();
  server.close(async () => {
    await container.pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
