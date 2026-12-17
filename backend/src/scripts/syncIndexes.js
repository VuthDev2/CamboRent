const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const User = require('../models/User');
const Store = require('../models/Store');
const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const Promotion = require('../models/Promotion');

const syncDatabaseIndexes = async () => {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected.');

    console.log('Syncing indexes for User...');
    await User.syncIndexes();
    console.log('Syncing indexes for Store...');
    await Store.syncIndexes();
    console.log('Syncing indexes for Vehicle...');
    await Vehicle.syncIndexes();
    console.log('Syncing indexes for Booking...');
    await Booking.syncIndexes();
    console.log('Syncing indexes for Review...');
    await Review.syncIndexes();
    console.log('Syncing indexes for Promotion...');
    await Promotion.syncIndexes();

    console.log('All indexes synchronized successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error synchronizing indexes:', error);
    process.exit(1);
  }
};

syncDatabaseIndexes();
