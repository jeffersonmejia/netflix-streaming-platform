const {
  AppError,
  BadRequestError,
  ConflictError,
  InternalServerError,
} = require('../errors/AppError');

/**
 * Adapter Pattern — Translates PostgreSQL SQLSTATE error codes into
 * safe, standardized HTTP AppError instances without leaking SQL internals.
 */
class PgErrorAdapter {
  adapt(err) {
    if (err instanceof AppError) {
      return err;
    }

    const pgCode = err && err.code;
    if (!pgCode) {
      return new InternalServerError('Ha ocurrido un error interno inesperado.');
    }

    switch (pgCode) {
      case '23505': {
        const constraint = err.constraint || '';
        if (constraint === 'idx_tv_show_title') {
          return new ConflictError(
            'Ya existe una serie con ese título (violación de unicidad idx_tv_show_title).',
            'DUPLICATE_TV_SHOW_TITLE'
          );
        }
        return new ConflictError(
          'El registro ya existe o viola una restricción de unicidad.',
          'UNIQUE_VIOLATION'
        );
      }
      case '23503':
        return new ConflictError(
          'Violación de integridad referencial: el recurso relacionado no existe o está en uso.',
          'FOREIGN_KEY_VIOLATION'
        );
      case '22P02':
        return new BadRequestError(
          'Formato de identificador o tipo de dato inválido.',
          null,
          'INVALID_INPUT_SYNTAX'
        );
      case '23502':
        return new BadRequestError(
          'Falta un campo obligatorio requerido por la base de datos.',
          null,
          'NOT_NULL_VIOLATION'
        );
      case '23514':
        return new BadRequestError(
          'Uno o más valores no cumplen con las restricciones permitidas.',
          null,
          'CHECK_VIOLATION'
        );
      default:
        return new InternalServerError('Error al procesar la operación en la base de datos.');
    }
  }
}

module.exports = { PgErrorAdapter };
