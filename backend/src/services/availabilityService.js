const AvailabilityBlock = require('../models/AvailabilityBlock');
const Booking = require('../models/Booking');
const Vehicle = require('../models/Vehicle');

const blockingStatuses = ['pending', 'pending_approval', 'awaiting_payment', 'confirmed', 'active'];

const datesOverlap = (startA, endA, startB, endB) =>
  new Date(startA) <= new Date(endB) && new Date(endA) >= new Date(startB);

// Find vendor blocks that overlap a period for a vehicle.
const getBlocksInRange = async (vehicleId, from, to) => {
  const filter = { vehicleId };
  if (from && to) {
    filter.startDate = { $lte: new Date(to) };
    filter.endDate = { $gte: new Date(from) };
  }
  return AvailabilityBlock.find(filter).sort({ startDate: 1 }).lean();
};

// Count booked quantity for a vehicle in a period.
const getBookedQuantity = async (vehicleId, from, to) => {
  const rows = await Booking.aggregate([
    {
      $match: {
        vehicleId: new (require('mongoose').Types.ObjectId)(String(vehicleId)),
        status: { $in: blockingStatuses },
        startDate: { $lte: new Date(to) },
        endDate: { $gte: new Date(from) },
      },
    },
    { $group: { _id: null, total: { $sum: '$quantity' } } },
  ]);
  return rows.length ? rows[0].total : 0;
};

// Full availability view for a vehicle: stock, booked units and vendor blocks.
const getAvailability = async (vehicleId, from, to) => {
  const vehicle = await Vehicle.findById(vehicleId).select('name stockCount available storeId');
  if (!vehicle) return null;

  const [blocks, bookedQuantity] = await Promise.all([
    getBlocksInRange(vehicleId, from, to),
    from && to ? getBookedQuantity(vehicleId, from, to) : 0,
  ]);

  const stock = vehicle.stockCount || 1;
  const blockedByVendor = blocks.length > 0;

  return {
    vehicleId: vehicle._id,
    stockCount: stock,
    bookedQuantity,
    remaining: Math.max(0, stock - bookedQuantity),
    blockedByVendor,
    blocks,
    availableForPeriod: !blockedByVendor && bookedQuantity < stock,
  };
};

// A vendor cannot block dates that contain an active or upcoming booking.
const assertCanBlock = async (vehicleId, startDate, endDate) => {
  if (new Date(startDate) >= new Date(endDate)) {
    throw new Error('The block end date must be after the start date.');
  }

  const bookingConflict = await Booking.findOne({
    vehicleId,
    status: { $in: blockingStatuses },
    startDate: { $lt: new Date(endDate) },
    endDate: { $gt: new Date(startDate) },
  }).select('_id status startDate endDate');

  if (bookingConflict) {
    throw new Error('These dates contain an existing booking and cannot be blocked.');
  }

  const blockConflict = await AvailabilityBlock.findOne({
    vehicleId,
    startDate: { $lt: new Date(endDate) },
    endDate: { $gt: new Date(startDate) },
  });

  if (blockConflict) {
    throw new Error('These dates are already blocked.');
  }
};

const createBlock = async ({ vehicleId, startDate, endDate, reason, createdBy, storeId }) => {
  await assertCanBlock(vehicleId, startDate, endDate);

  return AvailabilityBlock.create({
    vehicleId,
    storeId: storeId || null,
    startDate,
    endDate,
    reason: reason || 'manual_block',
    createdBy: createdBy || null,
  });
};

const removeBlock = async (blockId, storeId) => {
  const filter = { _id: blockId };
  if (storeId) filter.storeId = storeId;
  return AvailabilityBlock.findOneAndDelete(filter);
};

// Used by booking creation: reject if the vendor closed these dates.
const hasVendorBlock = async (vehicleId, startDate, endDate) => {
  const block = await AvailabilityBlock.findOne({
    vehicleId,
    startDate: { $lt: new Date(endDate) },
    endDate: { $gt: new Date(startDate) },
  }).select('_id');
  return !!block;
};

module.exports = {
  blockingStatuses,
  datesOverlap,
  getBlocksInRange,
  getBookedQuantity,
  getAvailability,
  assertCanBlock,
  createBlock,
  removeBlock,
  hasVendorBlock,
};
