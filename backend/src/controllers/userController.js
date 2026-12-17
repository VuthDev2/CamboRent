const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');
const telegramService = require('../services/telegramService');

// Escape user-supplied strings before using them in a MongoDB $regex to prevent ReDoS.
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// POST /api/users (admin)
const createUser = async (req, res, next) => {
  try {
    const { name, email, password, phone, role, isActive } = req.body;

    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password is required and must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ message: 'Email already registered.' });
    }

    const user = await User.create({
      name,
      email,
      phone: phone || '',
      passwordHash: password,
      role: role || 'customer',
      isActive: isActive !== undefined ? isActive : true,
    });

    if (req.user && req.user.role === 'admin') {
      await ActivityLog.create({
        adminId: req.user._id,
        adminName: req.user.name,
        action: 'Create User',
        resource: 'User',
        resourceId: user._id,
        details: `Created user ${user.email}`,
        ip: req.ip
      });
    }

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
};

// GET /api/users (admin)
const getUsers = async (req, res, next) => {
  try {
    // Default to excluding admins so they don't show up in the customer management list
    const filter = { role: { $ne: 'admin' } };
    if (req.query.role) filter.role = req.query.role;
    if (req.query.query) {
      const safe = escapeRegex(req.query.query);
      filter.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { email: { $regex: safe, $options: 'i' } },
      ];
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    res.json({ users, total, page, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
};

// GET /api/users/:id
const getUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    if (req.user.role !== 'admin' && req.user._id.toString() !== req.params.id) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
};

// PUT /api/users/:id
const updateUser = async (req, res, next) => {
  try {
    if (req.user.role !== 'admin' && req.user._id.toString() !== req.params.id) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const allowed = ['name', 'phone', 'avatar'];
    if (req.user.role === 'admin') allowed.push('role', 'isActive');

    const updates = {};
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    });

    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ message: 'User not found.' });

    if (req.user.role === 'admin') {
      await ActivityLog.create({
        adminId: req.user._id,
        adminName: req.user.name,
        action: 'Update User',
        resource: 'User',
        resourceId: user._id,
        details: `Updated fields: ${Object.keys(updates).join(', ')}`,
        ip: req.ip
      });
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/users/:id (admin)
const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    await ActivityLog.create({
      adminId: req.user._id,
      adminName: req.user.name,
      action: 'Delete User',
      resource: 'User',
      resourceId: user._id,
      details: `Deleted user ${user.email}`,
      ip: req.ip
    });

    res.json({ message: 'User deleted.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/users/upload-id
const uploadIdDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded.' });
    }

    const relativePath = req.file.path;
    const idType = req.body.idType || 'national_id';

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        idDocumentUrl: relativePath,
        idType,
        idStatus: 'pending',
        idVerified: false,
        idRejectionReason: ''
      },
      { new: true }
    );

    if (!user) return res.status(404).json({ message: 'User not found.' });

    // Notify Admin via in-app notification
    await Notification.create({
      userId: null,
      title: 'New KYC Verification Request',
      message: `${user.name} submitted their ${idType.replace('_', ' ')} for verification.`,
      type: 'account',
      link: '/admin/users'
    });

    // Notify Admin via Telegram Channel/Group
    telegramService.notifyKycSubmitted({ user, idType }).catch(() => {});

    res.json({
      message: 'ID Document uploaded successfully. Awaiting admin review.',
      user
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/users/kyc/pending (admin)
const getPendingKycList = async (req, res, next) => {
  try {
    const pendingUsers = await User.find({ idStatus: 'pending' })
      .select('name email phone idDocumentUrl idType idStatus createdAt')
      .sort({ updatedAt: -1 });

    res.json({ users: pendingUsers, total: pendingUsers.length });
  } catch (err) {
    next(err);
  }
};

// PUT /api/users/:id/kyc-review (admin)
const reviewUserKyc = async (req, res, next) => {
  try {
    const { action, reason } = req.body; // action: 'approve' | 'reject'
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ message: "Action must be either 'approve' or 'reject'." });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    if (action === 'approve') {
      user.idStatus = 'verified';
      user.idVerified = true;
      user.idVerifiedAt = new Date();
      user.idVerifiedBy = req.user._id;
      user.idRejectionReason = '';

      await Notification.create({
        userId: user._id,
        title: 'Identity Verified Successfully',
        message: 'Your identity document has been approved! You are now authorized to book and drive our vehicles.',
        type: 'account',
        link: '/customer/profile'
      });
    } else {
      user.idStatus = 'rejected';
      user.idVerified = false;
      user.idRejectionReason = reason || 'Document was unclear or expired. Please upload a clear photo.';

      await Notification.create({
        userId: user._id,
        title: 'Identity Verification Rejected',
        message: `Your ID verification could not be approved: ${user.idRejectionReason}. Please re-upload a clear document.`,
        type: 'account',
        link: '/customer/profile'
      });
    }

    await user.save();

    await ActivityLog.create({
      adminId: req.user._id,
      adminName: req.user.name,
      action: action === 'approve' ? 'Approve KYC' : 'Reject KYC',
      resource: 'User',
      resourceId: user._id,
      details: `${action === 'approve' ? 'Approved' : 'Rejected'} KYC for ${user.email} (${reason || 'OK'})`,
      ip: req.ip
    });

    res.json({ message: `User KYC ${action}d successfully.`, user });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createUser,
  getUsers,
  getUser,
  updateUser,
  deleteUser,
  uploadIdDocument,
  getPendingKycList,
  reviewUserKyc
};
