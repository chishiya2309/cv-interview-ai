import { Router } from 'express';
import { SampleJd } from '../../models/SampleJd.model.js';
import { SystemConfig } from '../../models/SystemConfig.model.js';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { DEFAULT_SYSTEM_CONFIG } from '../../seeds/seedInitialData.js';

export function createReferenceRouter() {
  const router = Router();
  router.use(requireAuth, requireActiveAccount);

  router.get('/sample-jds', async (req, res, next) => {
    try {
      const filter = { isActive: true };
      if (req.query.targetLevel) {
        filter.targetLevel = req.query.targetLevel;
      }
      if (req.query.roleCategory) {
        filter.roleCategory = req.query.roleCategory;
      }

      const items = await SampleJd.find(filter)
        .sort({ targetLevel: 1, title: 1 })
        .lean();

      return sendSuccess(res, 200, {
        items: items.map((item) => ({
          id: item._id.toString(),
          title: item.title,
          roleCategory: item.roleCategory,
          targetLevel: item.targetLevel,
          jdText: item.jdText,
        })),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/rubrics/active', async (_req, res, next) => {
    try {
      const config = await SystemConfig.findById('GLOBAL_CONFIG').lean();
      return sendSuccess(res, 200, {
        rubricVersion: config?.rubricVersion || DEFAULT_SYSTEM_CONFIG.rubricVersion,
        rubrics: config?.rubrics || DEFAULT_SYSTEM_CONFIG.rubrics,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
