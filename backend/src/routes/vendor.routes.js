const express = require('express');
const router = express.Router();
const vendorController = require('../controllers/vendorController');
const { protect } = require('../middleware/auth');
const { requireVendor, requireApprovedVendor } = require('../middleware/role');

// All vendor routes are protected and require a vendor account
router.use(protect, requireVendor);

// Vehicles
router.get('/vehicles', vendorController.getVehicles);
router.post('/vehicles', vendorController.createVehicle);
router.put('/vehicles/:id', vendorController.updateVehicle);

// Bookings
router.get('/bookings', vendorController.getBookings);
router.put('/bookings/:id/status', vendorController.updateBookingStatus);

// Customers & Analytics
router.get('/customers', vendorController.getCustomers);
router.get('/analytics', vendorController.getAnalytics);
router.get('/earnings', vendorController.getEarnings);

// Subscription
router.post('/subscribe', requireApprovedVendor, vendorController.subscribe);

module.exports = router;
