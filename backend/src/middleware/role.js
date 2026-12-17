const Store = require('../models/Store');

const requireAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ message: 'Access denied. Admin only.' });
};

const requireVendor = (req, res, next) => {
  if (req.user && (req.user.role === 'store_owner' || req.user.role === 'admin')) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied. Store Owners only.' });
};

const requireApprovedVendor = async (req, res, next) => {
  if (!req.user || req.user.role !== 'store_owner') {
    return res.status(403).json({ message: 'Access denied. Store Owners only.' });
  }
  if (!req.user.storeId) {
    return res.status(403).json({ message: 'No store associated with this account.' });
  }
  try {
    const store = await Store.findById(req.user.storeId);
    if (!store) {
      return res.status(404).json({ message: 'Store not found.' });
    }
    if (store.status !== 'approved') {
      return res.status(403).json({ message: `Access denied. Your store is currently ${store.status}.` });
    }
    // Attach store to request for convenience in controllers
    req.store = store;
    next();
  } catch (error) {
    res.status(500).json({ message: 'Server error validating store status.' });
  }
};

module.exports = { requireAdmin, requireVendor, requireApprovedVendor };
