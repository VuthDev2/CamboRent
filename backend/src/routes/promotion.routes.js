const express = require('express');
const router = express.Router();
const {
  getPromotions, createPromotion, updatePromotion, deletePromotion, validatePromotion,
} = require('../controllers/promotionController');
const { protect } = require('../middleware/auth');
const { requireVendor } = require('../middleware/role');
const { createPromotionRules, mongoIdRule } = require('../middleware/validate');

router.get('/', protect, requireVendor, getPromotions);
router.post('/', protect, requireVendor, createPromotionRules, createPromotion);
router.post('/validate', protect, validatePromotion);
router.put('/:id', protect, requireVendor, mongoIdRule(), updatePromotion);
router.delete('/:id', protect, requireVendor, mongoIdRule(), deletePromotion);

module.exports = router;
