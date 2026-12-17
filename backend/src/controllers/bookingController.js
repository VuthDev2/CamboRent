const bookingService = require('../services/bookingService');

// POST /api/bookings
const createBooking = async (req, res, next) => {
  try {
    const booking = await bookingService.createBooking(req.user._id, req.body);
    
    const io = req.app.get('io');
    if (io) {
      io.emit('notification_created', { userId: 'admin', type: 'new_booking' });
    }
    
    res.status(201).json({ booking });
  } catch (err) {
    if (
      err.message === 'Vehicle not found.' ||
      err.message === 'Vehicle is not available.' ||
      err.message === 'The vehicle is not available for the selected dates.' ||
      err.message === 'Vehicle is already booked for the selected period.' ||
      err.message === 'You already have a pending booking. Please complete or cancel it before booking another vehicle.'
    ) {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

// GET /api/bookings
const getBookings = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const data = await bookingService.getBookings(req.user._id, isAdmin, req.query);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

// GET /api/bookings/:id
const getBooking = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const booking = await bookingService.getBookingById(req.params.id, req.user._id, isAdmin);
    res.json({ booking });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    if (err.message === 'Access denied.') return res.status(403).json({ message: err.message });
    next(err);
  }
};

// PATCH /api/bookings/:id/cancel
const cancelBooking = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const booking = await bookingService.cancelBooking(req.params.id, req.user._id, isAdmin, {
      reason: req.body ? req.body.reason : '',
      actorRole: isAdmin ? 'admin' : 'customer',
      cancelledBy: isAdmin ? 'admin' : 'customer',
    });
    
    const io = req.app.get('io');
    if (io) {
      // If customer cancelled, alert admin. If admin cancelled, alert customer.
      const targetUserId = isAdmin ? booking.userId : 'admin';
      io.emit('notification_created', { userId: targetUserId, type: 'cancel_booking' });
    }

    res.json({ booking });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    if (err.message === 'Access denied.') return res.status(403).json({ message: err.message });
    if (err.message === 'Cannot cancel this booking.') return res.status(400).json({ message: err.message });
    next(err);
  }
};

// PATCH /api/bookings/:id/status (admin)
const updateBookingStatus = async (req, res, next) => {
  try {
    const booking = await bookingService.updateBookingStatus(req.params.id, req.body.status, {
      actorId: req.user._id,
      actorRole: 'admin',
      reason: req.body.reason || '',
    });
    
    // Broadcast status change
    const io = req.app.get('io');
    if (io) {
      io.emit('booking_status_changed', { 
        bookingId: booking._id, 
        status: booking.status,
        userId: booking.userId
      });
    }

    res.json({ booking });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    next(err);
  }
};

// PATCH /api/bookings/:id/paid (admin)
const markBalancePaid = async (req, res, next) => {
  try {
    const booking = await bookingService.markBalancePaid(req.params.id);
    res.json({ booking });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    if (err.message === 'Booking cannot be marked as paid from this state.') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

// POST /api/bookings/:id/documents (admin)
const uploadBookingDocuments = async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'No documents provided.' });
    }
    const booking = await bookingService.uploadBookingDocuments(req.params.id, req.files);
    res.json({ booking, message: 'Documents uploaded successfully.' });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    next(err);
  }
};

// POST /api/bookings/:id/handover (admin)
const recordHandover = async (req, res, next) => {
  try {
    const booking = await bookingService.recordHandoverInspection(req.params.id, req.user._id, req.body);
    res.json({ message: 'Handover checklist recorded successfully.', booking });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    next(err);
  }
};

// POST /api/bookings/:id/return-inspection (admin)
const recordReturn = async (req, res, next) => {
  try {
    const booking = await bookingService.recordReturnInspection(req.params.id, req.user._id, req.body);
    res.json({ message: 'Return checklist recorded and deposit settled.', booking });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    next(err);
  }
};

// GET /api/bookings/:id/events
const getBookingEvents = async (req, res, next) => {
  try {
    const events = await bookingService.getBookingEvents(req.params.id, req.user);
    res.json({ events });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    if (err.message === 'Access denied.') return res.status(403).json({ message: err.message });
    next(err);
  }
};

// GET /api/bookings/:id/ledger (store owner or admin)
const getBookingLedger = async (req, res, next) => {
  try {
    const entries = await bookingService.getBookingLedger(req.params.id, req.user);
    res.json({ entries });
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    if (err.message === 'Access denied.') return res.status(403).json({ message: err.message });
    next(err);
  }
};

// GET /api/bookings/:id/agreement (customer or admin)
const getAgreement = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const html = await bookingService.getRentalAgreementHtml(req.params.id, req.user._id, isAdmin);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    if (err.message === 'Booking not found.') return res.status(404).json({ message: err.message });
    if (err.message === 'Access denied.') return res.status(403).json({ message: err.message });
    next(err);
  }
};

module.exports = { 
  createBooking, 
  getBookings, 
  getBooking, 
  cancelBooking, 
  updateBookingStatus, 
  markBalancePaid,
  uploadBookingDocuments,
  recordHandover,
  recordReturn,
  getAgreement,
  getBookingEvents,
  getBookingLedger
};
