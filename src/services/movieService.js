const { NotFoundError } = require('../errors/AppError');
const {
  parsePagination,
  parsePositiveInt,
  validateMoviePayload,
} = require('../validators/catalogValidator');

class MovieService {
  constructor({ movieRepository, roleRepository, eventBus }) {
    this.movieRepository = movieRepository;
    this.roleRepository = roleRepository;
    this.eventBus = eventBus;
  }

  async list(query) {
    const { page, limit, offset, search } = parsePagination(query);
    const { items, total } = await this.movieRepository.findAll({ limit, offset, search });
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
    const movie = await this.movieRepository.findById(id);
    if (!movie) {
      throw new NotFoundError(`Película con id ${id} no encontrada.`);
    }
    return movie;
  }

  async create(body, { authContext, requestId }) {
    const payload = validateMoviePayload(body);
    const created = await this.movieRepository.create(payload);

    this.eventBus.emit({
      level: 'info',
      operation: 'MOVIE_CREATED',
      requestId,
      result: 'success',
      httpStatus: 201,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'movie',
      entityId: created.id,
      message: `Película creada: ${created.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'MOVIE_CREATED',
      entity: 'movie',
      entityId: created.id,
      result: 'success',
      httpStatus: 201,
      metadata: { title: created.title },
    });

    return created;
  }

  async update(rawId, body, { authContext, requestId }) {
    const id = parsePositiveInt(rawId, 'id', { required: true });
    const payload = validateMoviePayload(body);
    const updated = await this.movieRepository.update(id, payload);
    if (!updated) {
      throw new NotFoundError(`Película con id ${id} no encontrada.`);
    }

    this.eventBus.emit({
      level: 'info',
      operation: 'MOVIE_UPDATED',
      requestId,
      result: 'success',
      httpStatus: 200,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'movie',
      entityId: updated.id,
      message: `Película actualizada: ${updated.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'MOVIE_UPDATED',
      entity: 'movie',
      entityId: updated.id,
      result: 'success',
      httpStatus: 200,
      metadata: { title: updated.title },
    });

    return updated;
  }

  async remove(rawId, { authContext, requestId }) {
    const id = parsePositiveInt(rawId, 'id', { required: true });
    const deleted = await this.movieRepository.softDelete(id);
    if (!deleted) {
      throw new NotFoundError(`Película con id ${id} no encontrada.`);
    }

    this.eventBus.emit({
      level: 'info',
      operation: 'MOVIE_SOFT_DELETED',
      requestId,
      result: 'success',
      httpStatus: 200,
      userSub: authContext?.sub,
      role: authContext?.role,
      entity: 'movie',
      entityId: deleted.id,
      message: `Película eliminada lógicamente: ${deleted.title}`,
    });
    await this.roleRepository.recordAuditEvent({
      requestId,
      userSub: authContext?.sub,
      userRole: authContext?.role,
      operation: 'MOVIE_SOFT_DELETED',
      entity: 'movie',
      entityId: deleted.id,
      result: 'success',
      httpStatus: 200,
      metadata: { title: deleted.title },
    });

    return deleted;
  }
}

module.exports = { MovieService };
