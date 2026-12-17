const { Pool } = require('pg');

function createDbPool(connectionString) {
  const pool = new Pool({
    connectionString,
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on('error', () => {
    // Handled gracefully by query callers and healthcheck
  });

  return pool;
}

module.exports = { createDbPool };
