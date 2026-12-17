class MovieRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async findAll({ limit = 12, offset = 0, search = '' }) {
    const params = [];
    let where = 'WHERE m.deleted_at IS NULL';

    if (search) {
      params.push(`%${search}%`);
      where += ` AND (m.title ILIKE $${params.length} OR m.original_title ILIKE $${params.length})`;
    }

    const countSql = `SELECT COUNT(*)::int AS total FROM movie m ${where}`;
    const countRes = await this.pool.query(countSql, params);
    const total = countRes.rows[0].total;

    params.push(limit, offset);
    const dataSql = `
      SELECT
        m.id,
        m.title,
        m.original_title,
        m.release_date,
        m.runtime,
        m.available_globally,
        m.locale,
        m.created_date,
        m.modified_date,
        COALESCE(vs_agg.total_hours_viewed, 0)::bigint AS total_hours_viewed,
        COALESCE(vs_agg.total_views, 0)::bigint AS total_views,
        COALESCE(vs_agg.max_top10_weeks, 0)::int AS max_top10_weeks
      FROM movie m
      LEFT JOIN (
        SELECT
          movie_id,
          SUM(hours_viewed) AS total_hours_viewed,
          SUM(views) AS total_views,
          MAX(cumulative_weeks_in_top10) AS max_top10_weeks
        FROM view_summary
        WHERE movie_id IS NOT NULL
        GROUP BY movie_id
      ) vs_agg ON vs_agg.movie_id = m.id
      ${where}
      ORDER BY vs_agg.total_hours_viewed DESC NULLS LAST, m.id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `;

    const { rows } = await this.pool.query(dataSql, params);
    return { items: rows, total };
  }

  async findById(id) {
    const { rows } = await this.pool.query(
      `
      SELECT
        m.id,
        m.title,
        m.original_title,
        m.release_date,
        m.runtime,
        m.available_globally,
        m.locale,
        m.created_date,
        m.modified_date
      FROM movie m
      WHERE m.id = $1 AND m.deleted_at IS NULL
      `,
      [id]
    );
    if (!rows[0]) return null;

    const metricsRes = await this.pool.query(
      `
      SELECT id, duration, start_date, end_date, hours_viewed, views, view_rank, cumulative_weeks_in_top10
      FROM view_summary
      WHERE movie_id = $1
      ORDER BY hours_viewed DESC
      LIMIT 10
      `,
      [id]
    );

    return {
      ...rows[0],
      view_summaries: metricsRes.rows,
    };
  }

  async create(data) {
    const { rows } = await this.pool.query(
      `
      INSERT INTO movie (
        created_date, modified_date, title, original_title, release_date, runtime, available_globally, locale
      )
      VALUES (NOW(), NOW(), $1, $2, $3, $4, $5, $6)
      RETURNING id, title, original_title, release_date, runtime, available_globally, locale, created_date, modified_date
      `,
      [
        data.title,
        data.original_title,
        data.release_date,
        data.runtime,
        data.available_globally,
        data.locale,
      ]
    );
    return rows[0];
  }

  async update(id, data) {
    const { rows } = await this.pool.query(
      `
      UPDATE movie
      SET
        title = $2,
        original_title = $3,
        release_date = $4,
        runtime = $5,
        available_globally = $6,
        locale = $7,
        modified_date = NOW()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, original_title, release_date, runtime, available_globally, locale, created_date, modified_date
      `,
      [
        id,
        data.title,
        data.original_title,
        data.release_date,
        data.runtime,
        data.available_globally,
        data.locale,
      ]
    );
    return rows[0] || null;
  }

  async softDelete(id) {
    const { rows } = await this.pool.query(
      `
      UPDATE movie
      SET deleted_at = NOW(), modified_date = NOW()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, deleted_at
      `,
      [id]
    );
    return rows[0] || null;
  }
}

module.exports = { MovieRepository };
