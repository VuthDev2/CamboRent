const express = require('express');
const router = express.Router();
const availabilityController = require('../controllers/availabilityController');
const { protect } = require('../middleware/auth');
const { requireVendor } = require('../middleware/role');

// Public availability check for a vehicle and period.
router.get('/vehicles/:id', availabilityController.getVehicleAvailability);

// Vendor date blocks.
router.get('/blocks', protect, requireVendor, availabilityController.getBlocks);
router.post('/blocks', protect, requireVendor, availabilityController.createBlock);
router.delete('/blocks/:id', protect, requireVendor, availabilityController.deleteBlock);

module.exports = router;
