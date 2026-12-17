const express = require('express');
const router = express.Router();
const {
  getActivityLog,
  setMaintenanceMode,
  getHealth,
  getFleetUtilization,
  getCustomerSegments,
  getRevenueBreakdown,
  getPaymentMethods,
  exportData,
  clearCache,
  listStores,
  getStore,
  approveStore,
  rejectStore,
  suspendStore,
  updateStore,
} = require('../controllers/adminController');
const { mongoIdRule } = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/role');

router.use(protect, requireAdmin);

router.get('/activity-log', getActivityLog);
router.put('/maintenance-mode', setMaintenanceMode);
router.get('/health', getHealth);
router.get('/fleet-utilization', getFleetUtilization);
router.get('/customer-segments', getCustomerSegments);
router.get('/revenue-breakdown', getRevenueBreakdown);
router.get('/payment-methods', getPaymentMethods);
router.post('/data/export', exportData);
router.post('/data/clear-cache', clearCache);

// Store management
router.get('/stores', listStores);
router.get('/stores/:id', mongoIdRule('id'), getStore);
router.put('/stores/:id/approve', mongoIdRule('id'), approveStore);
router.put('/stores/:id/reject', mongoIdRule('id'), rejectStore);
router.put('/stores/:id/suspend', mongoIdRule('id'), suspendStore);
router.put('/stores/:id', mongoIdRule('id'), updateStore);

module.exports = router;
