const { BadRequestError } = require('../errors/AppError');

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parsePositiveInt(value, fieldName, { required = false, defaultValue = null } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new BadRequestError(`El campo '${fieldName}' es obligatorio.`);
    return defaultValue;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new BadRequestError(`El campo '${fieldName}' debe ser un entero positivo.`);
  }
  return num;
}

function parsePagination(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 12));
  const offset = (page - 1) * limit;
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  return { page, limit, offset, search };
}

function parseOptionalDate(value, fieldName) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) {
    throw new BadRequestError(`El campo '${fieldName}' debe tener formato YYYY-MM-DD.`);
  }
  return value;
}

function parseOptionalString(value, fieldName, maxLength = 255) {
  if (value === undefined || value === null || value === '') return null;
  const str = String(value).trim();
  if (str.length > maxLength) {
    throw new BadRequestError(`El campo '${fieldName}' excede la longitud máxima de ${maxLength} caracteres.`);
  }
  return str;
}

function parseRequiredString(value, fieldName, maxLength = 255) {
  const str = parseOptionalString(value, fieldName, maxLength);
  if (!str) {
    throw new BadRequestError(`El campo '${fieldName}' es obligatorio.`);
  }
  return str;
}

function parseOptionalBoolean(value, defaultValue = true) {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new BadRequestError(`Valor booleano inválido: ${value}`);
}

function validateDuration(duration) {
  const normalized = (duration || 'WEEKLY').toUpperCase();
  if (!['WEEKLY', 'SEMI_ANNUALLY'].includes(normalized)) {
    throw new BadRequestError("El parámetro 'duration' debe ser WEEKLY o SEMI_ANNUALLY.");
  }
  return normalized;
}

function validateMoviePayload(body = {}) {
  return {
    title: parseRequiredString(body.title, 'title', 255),
    original_title: parseOptionalString(body.original_title, 'original_title', 255),
    release_date: parseOptionalDate(body.release_date, 'release_date'),
    runtime: parsePositiveInt(body.runtime, 'runtime', { required: false, defaultValue: null }),
    available_globally: parseOptionalBoolean(body.available_globally, true),
    locale: parseOptionalString(body.locale, 'locale', 10),
  };
}

function validateTvShowPayload(body = {}) {
  return {
    title: parseRequiredString(body.title, 'title', 255),
    original_title: parseOptionalString(body.original_title, 'original_title', 255),
    release_date: parseOptionalDate(body.release_date, 'release_date'),
    available_globally: parseOptionalBoolean(body.available_globally, true),
    locale: parseOptionalString(body.locale, 'locale', 10),
  };
}

function validateSeasonPayload(body = {}) {
  return {
    title: parseRequiredString(body.title, 'title', 255),
    original_title: parseOptionalString(body.original_title, 'original_title', 255),
    release_date: parseOptionalDate(body.release_date, 'release_date'),
    runtime: parsePositiveInt(body.runtime, 'runtime', { required: false, defaultValue: null }),
    season_number: parsePositiveInt(body.season_number, 'season_number', { required: true }),
    tv_show_id: parsePositiveInt(body.tv_show_id, 'tv_show_id', { required: true }),
  };
}

function validateTvShowWithFirstSeasonPayload(body = {}) {
  const showSource = body.tvShow || body.tv_show || body;
  const seasonSource = body.firstSeason || body.season || {};

  const tvShow = validateTvShowPayload(showSource);
  const firstSeason = {
    title: parseOptionalString(seasonSource.title, 'firstSeason.title', 255),
    original_title: parseOptionalString(seasonSource.original_title, 'firstSeason.original_title', 255),
    release_date: parseOptionalDate(seasonSource.release_date, 'firstSeason.release_date'),
    runtime: parsePositiveInt(seasonSource.runtime, 'firstSeason.runtime', { required: false, defaultValue: null }),
    season_number: parsePositiveInt(seasonSource.season_number, 'firstSeason.season_number', {
      required: false,
      defaultValue: 1,
    }),
  };

  return {
    tvShow,
    firstSeason,
    simulateFailure: Boolean(body.simulateFailure || body.forceRollback),
  };
}

module.exports = {
  parsePositiveInt,
  parsePagination,
  validateDuration,
  validateMoviePayload,
  validateTvShowPayload,
  validateSeasonPayload,
  validateTvShowWithFirstSeasonPayload,
};
