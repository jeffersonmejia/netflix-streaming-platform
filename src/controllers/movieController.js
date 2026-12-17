class MovieController {
  constructor(movieService) {
    this.movieService = movieService;
  }

  list = async (req, res, next) => {
    try {
      const result = await this.movieService.list(req.query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  };

  getById = async (req, res, next) => {
    try {
      const movie = await this.movieService.getById(req.params.id);
      res.json(movie);
    } catch (err) {
      next(err);
    }
  };

  create = async (req, res, next) => {
    try {
      const created = await this.movieService.create(req.body, {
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
      const updated = await this.movieService.update(req.params.id, req.body, {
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
      const deleted = await this.movieService.remove(req.params.id, {
        authContext: req.authContext,
        requestId: req.requestId,
      });
      res.json({ deleted: true, item: deleted });
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { MovieController };
