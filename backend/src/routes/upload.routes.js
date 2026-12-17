const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload');
const { protect } = require('../middleware/auth');

// Upload a single file and return the Cloudinary URL
router.post('/', protect, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded' });
  }
  
  // multer-storage-cloudinary attaches the secure URL to `req.file.path`
  res.json({
    success: true,
    url: req.file.path,
    message: 'File uploaded successfully'
  });
});

module.exports = router;
