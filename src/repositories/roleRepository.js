class RoleRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async findRoleBySubOrEmail(sub, email) {
    try {
      const { rows } = await this.pool.query(
        `
        SELECT role
        FROM app_user_roles
        WHERE ($1::varchar IS NOT NULL AND user_sub = $1)
           OR ($2::varchar IS NOT NULL AND LOWER(email) = LOWER($2))
        LIMIT 1
        `,
        [sub || null, email || null]
      );
      return rows[0] ? rows[0].role : null;
    } catch {
      return null;
    }
  }

  async recordAuditEvent({
    requestId,
    userSub,
    userRole,
    operation,
    entity = null,
    entityId = null,
    result = 'success',
    httpStatus = 200,
    metadata = {},
  }) {
    try {
      await this.pool.query(
        `
        INSERT INTO audit_event (
          request_id, user_sub, user_role, operation, entity, entity_id, result, http_status, metadata
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
        `,
        [
          requestId || null,
          userSub || null,
          userRole || null,
          operation,
          entity,
          entityId != null ? String(entityId) : null,
          result,
          httpStatus,
          JSON.stringify(metadata || {}),
        ]
      );
    } catch {
      // Audit persistence failures must not break user requests
    }
  }
}

module.exports = { RoleRepository };
