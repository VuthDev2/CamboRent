const availabilityService = require('../services/availabilityService');
const Vehicle = require('../models/Vehicle');

// GET /api/v1/availability/vehicles/:id?from=&to=
const getVehicleAvailability = async (req, res, next) => {
  try {
    const { from, to } = req.query;
    if (from && to && new Date(from) >= new Date(to)) {
      return res.status(400).json({ message: 'The return date must be after the pickup date.' });
    }

    const availability = await availabilityService.getAvailability(req.params.id, from, to);
    if (!availability) return res.status(404).json({ message: 'Vehicle not found.' });

    res.json(availability);
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/availability/blocks
const getBlocks = async (req, res, next) => {
  try {
    const AvailabilityBlock = require('../models/AvailabilityBlock');
    const storeId = req.query.storeId && req.user.role === 'admin'
      ? req.query.storeId
      : req.user.storeId;
    if (!storeId) return res.status(400).json({ message: 'No store found for this account.' });

    const blocks = await AvailabilityBlock.find({ storeId })
      .populate('vehicleId', 'name brand model licensePlate')
      .sort({ startDate: 1 })
      .lean();

    res.json({ blocks });
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/availability/blocks
const createBlock = async (req, res, next) => {
  try {
    const { vehicleId, startDate, endDate, reason, storeId: bodyStoreId } = req.body;
    if (!vehicleId || !startDate || !endDate) {
      return res.status(400).json({ message: 'vehicleId, startDate and endDate are required.' });
    }

    let storeId = req.user.storeId;
    if (req.user.role === 'admin' && bodyStoreId) storeId = bodyStoreId;
    if (!storeId) return res.status(400).json({ message: 'No store found for this account.' });

    const vehicle = await Vehicle.findOne({ _id: vehicleId, storeId });
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found or you do not have permission.' });
    }

    const block = await availabilityService.createBlock({
      vehicleId,
      storeId,
      startDate,
      endDate,
      reason,
      createdBy: req.user._id,
    });

    res.status(201).json({ block });
  } catch (err) {
    if (
      err.message === 'These dates contain an existing booking and cannot be blocked.' ||
      err.message === 'These dates are already blocked.' ||
      err.message === 'The block end date must be after the start date.'
    ) {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

// DELETE /api/v1/availability/blocks/:id
const deleteBlock = async (req, res, next) => {
  try {
    const storeId = req.user.role === 'admin' ? null : req.user.storeId;
    const block = await availabilityService.removeBlock(req.params.id, storeId);
    if (!block) return res.status(404).json({ message: 'Block not found.' });
    res.json({ message: 'Block removed.' });
  } catch (err) {
    next(err);
  }
};

module.exports = { getVehicleAvailability, getBlocks, createBlock, deleteBlock };
