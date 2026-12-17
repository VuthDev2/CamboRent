const express = require('express');
const router = express.Router();
const storeController = require('../controllers/storeController');
const { protect } = require('../middleware/auth');
const { requireVendor } = require('../middleware/role');
const { applyForStoreRules, updateStoreRules } = require('../middleware/validate');

// Public store listing
router.get('/', storeController.getPublicStores);

// Public store profile (Must be before `router.use(protect)`)
router.get('/profile/:slug', storeController.getStoreProfilePublic);

router.use(protect);

// Apply for a store (any authenticated user)
router.post('/apply', applyForStoreRules, storeController.applyForStore);

// Get & update own store (store owners only)
router.get('/my-store', requireVendor, storeController.getMyStore);
router.put('/my-store', requireVendor, updateStoreRules, storeController.updateMyStore);

// Stripe KYC Onboarding
router.post('/onboarding-link', requireVendor, storeController.generateStripeOnboardingLink);

module.exports = router;
