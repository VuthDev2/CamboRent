const cron = require('node-cron');
const Booking = require('../models/Booking');
const Vehicle = require('../models/Vehicle');
const User = require('../models/User');

const startCronJobs = () => {
  // Run every hour
  cron.schedule('0 * * * *', async () => {
    try {
      console.log('[CRON] Running vehicle availability check...');
      const now = new Date();

      // 1. Find bookings that have ended and mark them as completed + make vehicle available
      // The requirement changed: it should stay in confirmed until the admin manually marks it as completed when the vehicle is returned.
      // We no longer automatically complete bookings based on endDate.

      // 2. Find confirmed bookings that have started and make vehicle unavailable
      const activeBookings = await Booking.find({
        status: 'confirmed',
        startDate: { $lte: now },
        endDate: { $gt: now }
      });

      for (const booking of activeBookings) {
        await Vehicle.findByIdAndUpdate(booking.vehicleId, { available: false });
      }

      // 3. Find no-show bookings (confirmed, but not picked up, 2 hours past start time)
      const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
      const noShowBookings = await Booking.find({
        status: 'confirmed',
        startDate: { $lte: twoHoursAgo },
        paymentStatus: 'unpaid'
      });

      for (const booking of noShowBookings) {
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { 
              status: 'cancelled', 
              notes: (booking.notes ? booking.notes + '\n' : '') + 'Automatically cancelled due to no-show.' 
            } 
          }
        );
        
        await Vehicle.findByIdAndUpdate(booking.vehicleId, { available: true });

        const user = await User.findById(booking.userId);
        if (user) {
          const newStrikes = (user.strikes || 0) + 1;
          const update = { strikes: newStrikes };
          if (newStrikes >= 3) {
            update.isActive = false;
            console.log(`[CRON] User ${user._id} banned due to 3 strikes.`);
          }
          await User.updateOne({ _id: user._id }, { $set: update });
        }
        console.log(`[CRON] Booking ${booking._id} cancelled for no-show. User ${user ? user._id : 'unknown'} penalized.`);
      }

      // 4. Find pending bookings that are 2 days past their start date (abandoned)
      const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
      const abandonedPendingBookings = await Booking.find({
        status: { $in: ['pending', 'pending_approval'] },
        startDate: { $lte: twoDaysAgo },
        paymentStatus: 'unpaid'
      });

      for (const booking of abandonedPendingBookings) {
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { 
              status: 'cancelled', 
              notes: (booking.notes ? booking.notes + '\n' : '') + 'Automatically cancelled because it was not picked up and paid within 2 days of start date.' 
            } 
          }
        );
        console.log(`[CRON] Pending Booking ${booking._id} cancelled automatically after 2 days.`);
      }

      // 4b. Expire bookings whose payment window has passed.
      // Only bookings with a deadline are touched, so old pending rows are safe.
      const expiredUnpaid = await Booking.find({
        status: { $in: ['awaiting_payment', 'pending'] },
        paymentDeadline: { $lte: now },
        paymentStatus: { $in: ['unpaid', 'partially_paid'] },
      });

      const BookingEvent = require('../models/BookingEvent');
      const Notification = require('../models/Notification');

      for (const booking of expiredUnpaid) {
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { status: 'expired' } }
        );
        await Vehicle.findByIdAndUpdate(booking.vehicleId, { available: true });

        await BookingEvent.create({
          bookingId: booking._id,
          action: 'status_change',
          from: booking.status,
          to: 'expired',
          actorRole: 'system',
          reason: 'Payment window ended.',
        }).catch(() => {});

        await Notification.create({
          userId: booking.userId,
          title: 'Booking Expired',
          message: 'Your booking expired because payment was not completed in time.',
          type: 'booking',
          link: '/customer/bookings',
        }).catch(() => {});
      }

      // 5. Subscription Expiry Check (SaaS Model)
      const expiredStores = await require('../models/Store').find({
        subscriptionStatus: { $in: ['active', 'trial'] },
        subscriptionExpiresAt: { $lte: now }
      });

      for (const store of expiredStores) {
        // Mark store as past_due
        store.subscriptionStatus = 'past_due';
        await store.save();

        // Hide all their vehicles from the public marketplace
        await Vehicle.updateMany(
          { storeId: store._id },
          { $set: { available: false } }
        );
        console.log(`[CRON] Store ${store._id} (${store.name}) subscription expired. Marked as past_due and vehicles hidden.`);
      }

      console.log('[CRON] Vehicle availability check finished.');
    } catch (err) {
      console.error('[CRON] Error running vehicle availability check:', err);
    }
  });

  // Run daily at 2:00 AM for Store Rating Aggregation
  cron.schedule('0 2 * * *', async () => {
    try {
      console.log('[CRON] Running Store Rating Aggregation...');
      const Store = require('../models/Store');
      
      // Get all approved stores
      const stores = await Store.find({ status: 'approved' });
      
      for (const store of stores) {
        // Aggregate ratings from all vehicles belonging to this store
        const result = await Vehicle.aggregate([
          { $match: { storeId: store._id, reviewCount: { $gt: 0 } } },
          { 
            $group: { 
              _id: '$storeId', 
              avgRating: { $avg: '$rating' },
              totalReviews: { $sum: '$reviewCount' }
            } 
          }
        ]);
        
        if (result.length > 0) {
          const { avgRating, totalReviews } = result[0];
          store.rating = Math.round(avgRating * 10) / 10; // Round to 1 decimal
          store.reviewCount = totalReviews;
          await store.save();
        }
      }
      console.log('[CRON] Store Rating Aggregation finished.');
    } catch (err) {
      console.error('[CRON] Error running Store Rating Aggregation:', err);
    }
  });
};

module.exports = startCronJobs;
