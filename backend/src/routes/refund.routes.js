const express = require('express');
const router = express.Router();
const refundController = require('../controllers/refundController');
const { protect } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/role');

router.get('/quote/:bookingId', protect, refundController.getRefundQuote);
router.get('/booking/:bookingId', protect, refundController.getBookingRefunds);
router.post('/', protect, requireAdmin, refundController.createRefund);

module.exports = router;
