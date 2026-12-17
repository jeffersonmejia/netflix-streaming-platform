const { ConflictError, NotFoundError } = require('../errors/AppError');
const {
  parsePagination,
  parsePositiveInt,
  validateTvShowPayload,
  validateTvShowWithFirstSeasonPayload,
} = require('../validators/catalogValidator');

class TvShowService {
  constructor({ tvShowRepository, roleRepository, eventBus }) {
    this.tvShowRepository = tvShowRepository;
    this.roleRepository = roleRepository;
    this.eventBus = eventBus;
  }

  async list(query) {
    const { page, limit, offset, search } = parsePagination(query);
    const { items, total } = await this.tvShowRepository.findAll({ limit, offset, search });
    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getById(rawId) {
    const id = parsePositiveInt(rawId, 'id', { required: true });
    const show = await this.tvShowRepository.findById(id);
    if (!show) {
      throw new NotFoundError(`Serie con id ${id} no encontrada.`);
    }
    return show;
  }

  async create(body, { authContext, requestId }) {
    const payload = validateTvShowPayload(body);
    const created = await this.tvShowRepository.create(payload);

    this.eventBus.emit({
      level: 'info',
      operation: 'TV_SHOW_CREATED',
      requestId,
      result: 'success',
      httpStatus: 201,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'tv_show',
      entityId: created.id,
      message: `Serie creada: ${created.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'TV_SHOW_CREATED',
      entity: 'tv_show',
      entityId: created.id,
      result: 'success',
      httpStatus: 201,
      metadata: { title: created.title },
    });

    return created;
  }

  async update(rawId, body, { authContext, requestId }) {
    const id = parsePositiveInt(rawId, 'id', { required: true });
    const payload = validateTvShowPayload(body);
    const updated = await this.tvShowRepository.update(id, payload);
    if (!updated) {
      throw new NotFoundError(`Serie con id ${id} no encontrada.`);
    }

    this.eventBus.emit({
      level: 'info',
      operation: 'TV_SHOW_UPDATED',
      requestId,
      result: 'success',
      httpStatus: 200,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'tv_show',
      entityId: updated.id,
      message: `Serie actualizada: ${updated.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'TV_SHOW_UPDATED',
      entity: 'tv_show',
      entityId: updated.id,
      result: 'success',
      httpStatus: 200,
      metadata: { title: updated.title },
    });

    return updated;
  }

  async remove(rawId, { authContext, requestId }) {
    const id = parsePositiveInt(rawId, 'id', { required: true });
    const existing = await this.tvShowRepository.findById(id);
    if (!existing) {
      throw new NotFoundError(`Serie con id ${id} no encontrada.`);
    }

    const activeSeasons = await this.tvShowRepository.countActiveSeasons(id);
    if (activeSeasons > 0) {
      throw new ConflictError(
        `No se puede eliminar la serie '${existing.title}' porque tiene ${activeSeasons} temporada(s) activa(s). Elimina primero sus temporadas.`,
        'TV_SHOW_HAS_ACTIVE_SEASONS'
      );
    }

    const deleted = await this.tvShowRepository.softDelete(id);

    this.eventBus.emit({
      level: 'info',
      operation: 'TV_SHOW_SOFT_DELETED',
      requestId,
      result: 'success',
      httpStatus: 200,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'tv_show',
      entityId: deleted.id,
      message: `Serie eliminada lógicamente: ${deleted.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'TV_SHOW_SOFT_DELETED',
      entity: 'tv_show',
      entityId: deleted.id,
      result: 'success',
      httpStatus: 200,
      metadata: { title: deleted.title },
    });

    return deleted;
  }

  async createWithFirstSeason(body, { authContext, requestId }) {
    const validated = validateTvShowWithFirstSeasonPayload(body);

    try {
      const result = await this.tvShowRepository.createWithFirstSeason(validated);

      this.eventBus.emit({
        level: 'info',
        operation: 'TV_SHOW_ACID_COMMIT',
        requestId,
        result: 'committed',
        httpStatus: 201,
        userSub: authContext?.sub,
        role: authContext?.role,
        entity: 'tv_show',
        entityId: result.tv_show.id,
        message: `Transacción ACID confirmada: serie '${result.tv_show.title}' + temporada '${result.first_season.title}'`,
      });
      await this.roleRepository.recordAuditEvent({
        requestId,
        userSub: authContext?.sub,
        userRole: authContext?.role,
        operation: 'TV_SHOW_ACID_COMMIT',
        entity: 'tv_show',
        entityId: result.tv_show.id,
        result: 'committed',
        httpStatus: 201,
        metadata: {
          tvShowTitle: result.tv_show.title,
          seasonId: result.first_season.id,
        },
      });

      return result;
    } catch (err) {
      this.eventBus.emit({
        level: 'warn',
        operation: 'TV_SHOW_ACID_ROLLBACK',
        requestId,
        result: 'rolled_back',
        httpStatus: err.statusCode || 400,
        userSub: authContext?.sub,
        role: authContext?.role,
        entity: 'tv_show',
        message: `Transacción ACID revertida (ROLLBACK) para serie '${validated.tvShow.title}'`,
      });
      if (validated.simulateFailure) {
        const { BadRequestError } = require('../errors/AppError');
        throw new BadRequestError(
          `ROLLBACK ejecutado: falló la inserción de la temporada y se revirtió '${validated.tvShow.title}'. Ningún registro quedó guardado.`,
          null,
          'ACID_ROLLBACK_EXECUTED'
        );
      }
      throw err;
    }
  }
}

module.exports = { TvShowService };
