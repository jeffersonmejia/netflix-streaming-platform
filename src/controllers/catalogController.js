class CatalogController {
  constructor(catalogService) {
    this.catalogService = catalogService;
  }

  getHome = async (req, res, next) => {
    try {
      const data = await this.catalogService.getHome({
        duration: req.query.duration,
        authContext: req.authContext,
        requestId: req.requestId,
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  getStatsSummary = async (req, res, next) => {
    try {
      const data = await this.catalogService.getStatsSummary({
        duration: req.query.duration,
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  getTopRanking = async (req, res, next) => {
    try {
      const items = await this.catalogService.getTopRanking({
        duration: req.query.duration,
        limit: req.query.limit,
        type: req.query.type,
      });
      res.json({
        duration: (req.query.duration || 'WEEKLY').toUpperCase(),
        items,
      });
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { CatalogController };
