class SeasonRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async findAll({ limit = 12, offset = 0, search = '', tvShowId = null }) {
    const params = [];
    let where = 'WHERE s.deleted_at IS NULL AND ts.deleted_at IS NULL';

    if (tvShowId) {
      params.push(tvShowId);
      where += ` AND s.tv_show_id = $${params.length}`;
    }

    if (search) {
      params.push(`%${search}%`);
      where += ` AND (s.title ILIKE $${params.length} OR ts.title ILIKE $${params.length})`;
    }

    const countRes = await this.pool.query(
      `SELECT COUNT(*)::int AS total FROM season s INNER JOIN tv_show ts ON ts.id = s.tv_show_id ${where}`,
      params
    );
    const total = countRes.rows[0].total;

    params.push(limit, offset);
    const { rows } = await this.pool.query(
      `
      SELECT
        s.id,
        s.title,
        s.original_title,
        s.season_number,
        s.release_date,
        s.runtime,
        s.tv_show_id,
        ts.title AS tv_show_title,
        s.created_date,
        s.modified_date
      FROM season s
      INNER JOIN tv_show ts ON ts.id = s.tv_show_id
      ${where}
      ORDER BY s.id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
      `,
      params
    );

    return { items: rows, total };
  }

  async findById(id) {
    const { rows } = await this.pool.query(
      `
      SELECT
        s.id,
        s.title,
        s.original_title,
        s.season_number,
        s.release_date,
        s.runtime,
        s.tv_show_id,
        ts.title AS tv_show_title,
        s.created_date,
        s.modified_date
      FROM season s
      LEFT JOIN tv_show ts ON ts.id = s.tv_show_id
      WHERE s.id = $1 AND s.deleted_at IS NULL
      `,
      [id]
    );
    return rows[0] || null;
  }

  async create(data) {
    const { rows } = await this.pool.query(
      `
      INSERT INTO season (
        created_date, modified_date, title, original_title, release_date, runtime, season_number, tv_show_id
      )
      VALUES (NOW(), NOW(), $1, $2, $3, $4, $5, $6)
      RETURNING id, title, original_title, release_date, runtime, season_number, tv_show_id, created_date, modified_date
      `,
      [
        data.title,
        data.original_title,
        data.release_date,
        data.runtime,
        data.season_number,
        data.tv_show_id,
      ]
    );
    return rows[0];
  }

  async update(id, data) {
    const { rows } = await this.pool.query(
      `
      UPDATE season
      SET
        title = $2,
        original_title = $3,
        release_date = $4,
        runtime = $5,
        season_number = $6,
        tv_show_id = $7,
        modified_date = NOW()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, original_title, release_date, runtime, season_number, tv_show_id, created_date, modified_date
      `,
      [
        id,
        data.title,
        data.original_title,
        data.release_date,
        data.runtime,
        data.season_number,
        data.tv_show_id,
      ]
    );
    return rows[0] || null;
  }

  async softDelete(id) {
    const { rows } = await this.pool.query(
      `
      UPDATE season
      SET deleted_at = NOW(), modified_date = NOW()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, tv_show_id, deleted_at
      `,
      [id]
    );
    return rows[0] || null;
  }
}

module.exports = { SeasonRepository };
