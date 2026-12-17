const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/role');
const { createPaymentRules } = require('../middleware/validate');

// ABA PayWay
router.post('/payway/qr', protect, paymentController.createPaywayQr);
router.post('/payway/create', protect, paymentController.createPaywayForm);
router.post('/payway/confirm', protect, paymentController.confirmPaywayTransaction);
router.post('/payway/callback', paymentController.paywayCallback); // public: server-to-server push from ABA

// markPaywayPaid is a manual/admin override only — never expose to regular users
// as it bypasses actual payment verification entirely.
router.post('/payway/mark-paid', protect, requireAdmin, paymentController.markPaywayPaid);

// Stripe Checkout
router.post('/stripe/create-checkout-session', protect, paymentController.createStripeCheckoutSession);
router.post('/stripe/confirm', protect, paymentController.confirmStripeTransaction);

router.post('/', protect, createPaymentRules, paymentController.createPayment);
router.get('/', protect, paymentController.getPayments);

module.exports = router;

