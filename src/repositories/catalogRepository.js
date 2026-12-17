class CatalogRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async getStatsSummary(duration = 'WEEKLY') {
    const [countsRes, metricsRes, latestPeriodRes] = await Promise.all([
      this.pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM movie WHERE deleted_at IS NULL) AS total_movies,
          (SELECT COUNT(*)::int FROM tv_show WHERE deleted_at IS NULL) AS total_tv_shows,
          (SELECT COUNT(*)::int FROM season WHERE deleted_at IS NULL) AS total_seasons,
          (SELECT COUNT(*)::int FROM view_summary WHERE duration = $1) AS total_summaries
      `, [duration]),
      this.pool.query(`
        SELECT
          COALESCE(SUM(hours_viewed), 0)::bigint AS total_hours_viewed,
          COALESCE(SUM(views), 0)::bigint AS total_views,
          COALESCE(MAX(cumulative_weeks_in_top10), 0)::int AS max_weeks_in_top10
        FROM view_summary
        WHERE duration = $1
      `, [duration]),
      this.pool.query(`
        SELECT MAX(start_date) AS latest_start_date, MAX(end_date) AS latest_end_date
        FROM view_summary
        WHERE duration = $1
      `, [duration]),
    ]);

    return {
      duration,
      ...countsRes.rows[0],
      total_hours_viewed: Number(metricsRes.rows[0].total_hours_viewed),
      total_views: Number(metricsRes.rows[0].total_views),
      max_weeks_in_top10: metricsRes.rows[0].max_weeks_in_top10,
      latest_period: latestPeriodRes.rows[0],
    };
  }

  async getTopRanking({ duration = 'WEEKLY', limit = 10, type = 'all' } = {}) {
    const typeFilter =
      type === 'movie'
        ? 'AND vs.movie_id IS NOT NULL'
        : type === 'season' || type === 'tv_show'
          ? 'AND vs.season_id IS NOT NULL'
          : '';

    const query = `
      SELECT
        vs.id AS summary_id,
        vs.duration,
        vs.start_date,
        vs.end_date,
        vs.hours_viewed,
        vs.views,
        vs.view_rank,
        vs.cumulative_weeks_in_top10,
        CASE WHEN vs.movie_id IS NOT NULL THEN 'movie' ELSE 'tv_show' END AS content_type,
        COALESCE(m.id, ts.id) AS entity_id,
        COALESCE(m.title, ts.title) AS title,
        COALESCE(m.original_title, ts.original_title) AS original_title,
        COALESCE(m.release_date, s.release_date, ts.release_date) AS release_date,
        COALESCE(m.runtime, s.runtime) AS runtime,
        COALESCE(m.locale, ts.locale) AS locale,
        COALESCE(m.available_globally, ts.available_globally) AS available_globally,
        s.id AS season_id,
        s.title AS season_title,
        s.season_number
      FROM view_summary vs
      LEFT JOIN movie m ON vs.movie_id = m.id AND m.deleted_at IS NULL
      LEFT JOIN season s ON vs.season_id = s.id AND s.deleted_at IS NULL
      LEFT JOIN tv_show ts ON s.tv_show_id = ts.id AND ts.deleted_at IS NULL
      WHERE vs.duration = $1
        AND (m.id IS NOT NULL OR ts.id IS NOT NULL)
        ${typeFilter}
      ORDER BY vs.hours_viewed DESC, vs.views DESC NULLS LAST, vs.cumulative_weeks_in_top10 DESC NULLS LAST
      LIMIT $2
    `;

    const { rows } = await this.pool.query(query, [duration, limit]);
    return rows;
  }

  async getHomeCatalog(duration = 'WEEKLY') {
    const [summary, topOverall, topMovies, topSeries] = await Promise.all([
      this.getStatsSummary(duration),
      this.getTopRanking({ duration, limit: 10, type: 'all' }),
      this.getTopRanking({ duration, limit: 8, type: 'movie' }),
      this.getTopRanking({ duration, limit: 8, type: 'season' }),
    ]);

    return {
      hero: topOverall[0] || null,
      summary,
      topOverall,
      topMovies,
      topSeries,
    };
  }
}

module.exports = { CatalogRepository };
