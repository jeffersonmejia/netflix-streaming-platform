const { validateDuration } = require('../validators/catalogValidator');

class CatalogService {
  constructor({ catalogRepository, eventBus }) {
    this.catalogRepository = catalogRepository;
    this.eventBus = eventBus;
  }

  async getHome({ duration, authContext, requestId }) {
    const validDuration = validateDuration(duration);
    const data = await this.catalogRepository.getHomeCatalog(validDuration);

    this.eventBus.emit({
      level: 'info',
      operation: 'CATALOG_HOME_FETCHED',
      requestId,
      result: 'success',
      httpStatus: 200,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'catalog',
      message: `Home catalog loaded for duration=${validDuration}`,
    });

    return data;
  }

  async getStatsSummary({ duration }) {
    const validDuration = validateDuration(duration);
    return this.catalogRepository.getStatsSummary(validDuration);
  }

  async getTopRanking({ duration, limit = 10, type = 'all' }) {
    const validDuration = validateDuration(duration);
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
    const safeType = ['all', 'movie', 'season', 'tv_show'].includes(type) ? type : 'all';
    return this.catalogRepository.getTopRanking({
      duration: validDuration,
      limit: safeLimit,
      type: safeType,
    });
  }
}

module.exports = { CatalogService };
