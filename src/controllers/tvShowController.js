class TvShowController {
  constructor(tvShowService) {
    this.tvShowService = tvShowService;
  }

  list = async (req, res, next) => {
    try {
      const result = await this.tvShowService.list(req.query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  getById = async (req, res, next) => {
    try {
      const show = await this.tvShowService.getById(req.params.id);
      res.json(show);
    } catch (err) {
      next(err);
    }
  };

  create = async (req, res, next) => {
    try {
      const created = await this.tvShowService.create(req.body, {
        authContext: req.authContext,
        requestId: req.requestId,
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  };

  update = async (req, res, next) => {
    try {
      const updated = await this.tvShowService.update(req.params.id, req.body, {
        authContext: req.authContext,
        requestId: req.requestId,
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  };

  remove = async (req, res, next) => {
    try {
      const deleted = await this.tvShowService.remove(req.params.id, {
        authContext: req.authContext,
        requestId: req.requestId,
      });
      res.json({ deleted: true, item: deleted });
    } catch (err) {
      next(err);
    }
  };

  createWithFirstSeason = async (req, res, next) => {
    try {
      const result = await this.tvShowService.createWithFirstSeason(req.body, {
        authContext: req.authContext,
        requestId: req.requestId,
      });
      res.status(201).json({
        transaction: 'COMMIT',
        ...result,
      });
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { TvShowController };
