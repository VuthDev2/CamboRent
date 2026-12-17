const express = require('express');
const router = express.Router();
const {
  createUser,
  getUsers,
  getUser,
  updateUser,
  deleteUser,
  uploadIdDocument,
  getPendingKycList,
  reviewUserKyc
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/role');
const { updateUserRules, mongoIdRule } = require('../middleware/validate');
const upload = require('../middleware/upload');

router.post('/upload-id', protect, upload.single('idDocument'), upload.resizeAndSave, uploadIdDocument);

// KYC review endpoints (admin)
router.get('/kyc/pending', protect, requireAdmin, getPendingKycList);
router.put('/:id/kyc-review', protect, requireAdmin, mongoIdRule(), reviewUserKyc);

router.post('/', protect, requireAdmin, createUser);
router.get('/', protect, requireAdmin, getUsers);
router.get('/:id', protect, mongoIdRule(), getUser);
router.put('/:id', protect, mongoIdRule(), updateUserRules, updateUser);
router.delete('/:id', protect, requireAdmin, mongoIdRule(), deleteUser);

module.exports = router;
