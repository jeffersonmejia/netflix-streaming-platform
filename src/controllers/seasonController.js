class SeasonController {
  constructor(seasonService) {
    this.seasonService = seasonService;
  }

  list = async (req, res, next) => {
    try {
      const result = await this.seasonService.list(req.query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  getById = async (req, res, next) => {
    try {
      const season = await this.seasonService.getById(req.params.id);
      res.json(season);
    } catch (err) {
      next(err);
    }
  };

  create = async (req, res, next) => {
    try {
      const created = await this.seasonService.create(req.body, {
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
      const updated = await this.seasonService.update(req.params.id, req.body, {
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
      const deleted = await this.seasonService.remove(req.params.id, {
        authContext: req.authContext,
        requestId: req.requestId,
      });
      res.json({ deleted: true, item: deleted });
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { SeasonController };
