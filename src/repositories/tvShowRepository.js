const { BadRequestError } = require('../errors/AppError');

class TvShowRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async findAll({ limit = 12, offset = 0, search = '' }) {
    const params = [];
    let where = 'WHERE ts.deleted_at IS NULL';

    if (search) {
      params.push(`%${search}%`);
      where += ` AND (ts.title ILIKE $${params.length} OR ts.original_title ILIKE $${params.length})`;
    }

    const countRes = await this.pool.query(
      `SELECT COUNT(*)::int AS total FROM tv_show ts ${where}`,
      params
    );
    const total = countRes.rows[0].total;

    params.push(limit, offset);
    const { rows } = await this.pool.query(
      `
      SELECT
        ts.id,
        ts.title,
        ts.original_title,
        ts.release_date,
        ts.available_globally,
        ts.locale,
        ts.created_date,
        ts.modified_date,
        COUNT(DISTINCT s.id)::int AS active_seasons_count,
        COALESCE(SUM(vs.hours_viewed), 0)::bigint AS total_hours_viewed
      FROM tv_show ts
      LEFT JOIN season s ON s.tv_show_id = ts.id AND s.deleted_at IS NULL
      LEFT JOIN view_summary vs ON vs.season_id = s.id
      ${where}
      GROUP BY ts.id
      ORDER BY total_hours_viewed DESC, ts.id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
      `,
      params
    );

    return { items: rows, total };
  }

  async findById(id) {
    const { rows } = await this.pool.query(
      `
      SELECT id, title, original_title, release_date, available_globally, locale, created_date, modified_date
      FROM tv_show
      WHERE id = $1 AND deleted_at IS NULL
      `,
      [id]
    );
    if (!rows[0]) return null;

    const seasonsRes = await this.pool.query(
      `
      SELECT
        s.id,
        s.title,
        s.original_title,
        s.season_number,
        s.release_date,
        s.runtime,
        s.tv_show_id,
        s.created_date,
        s.modified_date,
        COALESCE(SUM(vs.hours_viewed), 0)::bigint AS total_hours_viewed,
        COALESCE(SUM(vs.views), 0)::bigint AS total_views
      FROM season s
      LEFT JOIN view_summary vs ON vs.season_id = s.id
      WHERE s.tv_show_id = $1 AND s.deleted_at IS NULL
      GROUP BY s.id
      ORDER BY s.season_number ASC NULLS LAST, s.id ASC
      `,
      [id]
    );

    return {
      ...rows[0],
      active_seasons_count: seasonsRes.rows.length,
      seasons: seasonsRes.rows,
    };
  }

  async countActiveSeasons(tvShowId) {
    const { rows } = await this.pool.query(
      `SELECT COUNT(*)::int AS count FROM season WHERE tv_show_id = $1 AND deleted_at IS NULL`,
      [tvShowId]
    );
    return rows[0].count;
  }

  async create(data) {
    const { rows } = await this.pool.query(
      `
      INSERT INTO tv_show (
        created_date, modified_date, title, original_title, release_date, available_globally, locale
      )
      VALUES (NOW(), NOW(), $1, $2, $3, $4, $5)
      RETURNING id, title, original_title, release_date, available_globally, locale, created_date, modified_date
      `,
      [
        data.title,
        data.original_title,
        data.release_date,
        data.available_globally,
        data.locale,
      ]
    );
    return rows[0];
  }

  async update(id, data) {
    const { rows } = await this.pool.query(
      `
      UPDATE tv_show
      SET
        title = $2,
        original_title = $3,
        release_date = $4,
        available_globally = $5,
        locale = $6,
        modified_date = NOW()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, original_title, release_date, available_globally, locale, created_date, modified_date
      `,
      [
        id,
        data.title,
        data.original_title,
        data.release_date,
        data.available_globally,
        data.locale,
      ]
    );
    return rows[0] || null;
  }

  async softDelete(id) {
    const { rows } = await this.pool.query(
      `
      UPDATE tv_show
      SET deleted_at = NOW(), modified_date = NOW()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, deleted_at
      `,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * ACID Transaction: Creates a tv_show and its first season atomically.
   * Supports controlled failure on the second step (either missing season title or
   * simulateFailure=true) to verify real PostgreSQL ROLLBACK.
   */
  async createWithFirstSeason({ tvShow, firstSeason, simulateFailure = false }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const showRes = await client.query(
        `
        INSERT INTO tv_show (
          created_date, modified_date, title, original_title, release_date, available_globally, locale
        )
        VALUES (NOW(), NOW(), $1, $2, $3, $4, $5)
        RETURNING id, title, original_title, release_date, available_globally, locale, created_date, modified_date
        `,
        [
          tvShow.title,
          tvShow.original_title,
          tvShow.release_date,
          tvShow.available_globally,
          tvShow.locale,
        ]
      );
      const createdShow = showRes.rows[0];

      if (simulateFailure) {
        // Trigger a real PostgreSQL NOT NULL constraint error (23502) on the second INSERT
        // to demonstrate genuine database-level ROLLBACK of the first INSERT.
        await client.query(
          `
          INSERT INTO season (
            created_date, modified_date, title, season_number, tv_show_id
          )
          VALUES (NOW(), NOW(), NULL, $1, $2)
          `,
          [firstSeason.season_number || 1, createdShow.id]
        );
      }

      if (!firstSeason.title) {
        throw new BadRequestError(
          "El campo 'firstSeason.title' es obligatorio para completar la transacción ACID.",
          null,
          'ACID_SECOND_STEP_VALIDATION_FAILED'
        );
      }

      const seasonRes = await client.query(
        `
        INSERT INTO season (
          created_date, modified_date, title, original_title, release_date, runtime, season_number, tv_show_id
        )
        VALUES (NOW(), NOW(), $1, $2, $3, $4, $5, $6)
        RETURNING id, title, original_title, release_date, runtime, season_number, tv_show_id, created_date, modified_date
        `,
        [
          firstSeason.title,
          firstSeason.original_title,
          firstSeason.release_date,
          firstSeason.runtime,
          firstSeason.season_number,
          createdShow.id,
        ]
      );

      await client.query('COMMIT');
      return {
        tv_show: createdShow,
        first_season: seasonRes.rows[0],
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

module.exports = { TvShowRepository };
