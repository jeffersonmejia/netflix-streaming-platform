const { NotFoundError } = require('../errors/AppError');
const {
  parsePagination,
  parsePositiveInt,
  validateSeasonPayload,
} = require('../validators/catalogValidator');

class SeasonService {
  constructor({ seasonRepository, tvShowRepository, roleRepository, eventBus }) {
    this.seasonRepository = seasonRepository;
    this.tvShowRepository = tvShowRepository;
    this.roleRepository = roleRepository;
    this.eventBus = eventBus;
  }

  async list(query) {
    const { page, limit, offset, search } = parsePagination(query);
    const tvShowId = query.tv_show_id
      ? parsePositiveInt(query.tv_show_id, 'tv_show_id', { required: false })
      : null;

    const { items, total } = await this.seasonRepository.findAll({
      limit,
      offset,
      search,
      tvShowId,
    });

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
    const season = await this.seasonRepository.findById(id);
    if (!season) {
      throw new NotFoundError(`Temporada con id ${id} no encontrada.`);
    }
    return season;
  }

  async create(body, { authContext, requestId }) {
    const payload = validateSeasonPayload(body);
    const parentShow = await this.tvShowRepository.findById(payload.tv_show_id);
    if (!parentShow) {
      throw new NotFoundError(`La serie asociada (tv_show_id=${payload.tv_show_id}) no existe.`);
    }

    const created = await this.seasonRepository.create(payload);

    this.eventBus.emit({
      level: 'info',
      operation: 'SEASON_CREATED',
      requestId,
      result: 'success',
      httpStatus: 201,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'season',
      entityId: created.id,
      message: `Temporada creada: ${created.title} (serie ${payload.tv_show_id})`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'SEASON_CREATED',
      entity: 'season',
      entityId: created.id,
      result: 'success',
      httpStatus: 201,
      metadata: { title: created.title, tv_show_id: payload.tv_show_id },
    });

    return created;
  }

  async update(rawId, body, { authContext, requestId }) {
    const id = parsePositiveInt(rawId, 'id', { required: true });
    const payload = validateSeasonPayload(body);
    const parentShow = await this.tvShowRepository.findById(payload.tv_show_id);
    if (!parentShow) {
      throw new NotFoundError(`La serie asociada (tv_show_id=${payload.tv_show_id}) no existe.`);
    }

    const updated = await this.seasonRepository.update(id, payload);
    if (!updated) {
      throw new NotFoundError(`Temporada con id ${id} no encontrada.`);
    }

    this.eventBus.emit({
      level: 'info',
      operation: 'SEASON_UPDATED',
      requestId,
      result: 'success',
      httpStatus: 200,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'season',
      entityId: updated.id,
      message: `Temporada actualizada: ${updated.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'SEASON_UPDATED',
      entity: 'season',
      entityId: updated.id,
      result: 'success',
      httpStatus: 200,
      metadata: { title: updated.title, tv_show_id: payload.tv_show_id },
    });

    return updated;
  }

  async remove(rawId, { authContext, requestId }) {
    const id = parsePositiveInt(rawId, 'id', { required: true });
    const deleted = await this.seasonRepository.softDelete(id);
    if (!deleted) {
      throw new NotFoundError(`Temporada con id ${id} no encontrada.`);
    }

    this.eventBus.emit({
      level: 'info',
      operation: 'SEASON_SOFT_DELETED',
      requestId,
      result: 'success',
      httpStatus: 200,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'season',
      entityId: deleted.id,
      message: `Temporada eliminada lógicamente: ${deleted.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'SEASON_SOFT_DELETED',
      entity: 'season',
      entityId: deleted.id,
      result: 'success',
      httpStatus: 200,
      metadata: { title: deleted.title, tv_show_id: deleted.tv_show_id },
    });

    return deleted;
  }
}

module.exports = { SeasonService };
