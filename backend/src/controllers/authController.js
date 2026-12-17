const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const { sendPasswordResetEmail, sendVerificationEmail, sendNewLoginAlertEmail } = require('../utils/emailService');
const UAParser = require('ua-parser-js');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });

const signRefreshToken = (id) =>
  jwt.sign({ id }, process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN });

const sendTokenResponse = async (user, statusCode, res, extraData = {}) => {
  const token = signToken(user._id);
  const refreshToken = signRefreshToken(user._id);

  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });

  user.passwordHash = undefined;
  user.refreshToken = undefined;

  const cookieOptions = {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    httpOnly: true,
    secure: true,
    sameSite: 'none',
  };

  res.cookie('refreshToken', refreshToken, cookieOptions);
  res.status(statusCode).json({ token, user, ...extraData });
};

const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

/** Generate a 6-digit code plus its sha256 hash for storage. */
const generateVerificationCode = () => {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  return {
    code,
    hash: crypto.createHash('sha256').update(code).digest('hex'),
  };
};

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!email || !email.endsWith('@gmail.com')) {
      return res.status(400).json({ message: 'Only @gmail.com emails are allowed to register.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ message: 'Email already registered.' });
    }

    const user = await User.create({ name, email, phone, passwordHash: password, emailVerified: true });

    await sendTokenResponse(user, 201, res);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !email.endsWith('@gmail.com')) {
      return res.status(400).json({ message: 'Only @gmail.com emails are allowed to login.' });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const adminEmails = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(e => e.trim());
    if (adminEmails.includes(user.email.toLowerCase()) && user.role !== 'admin') {
      user.role = 'admin';
      await user.save({ validateBeforeSave: false });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is disabled.' });
    }

    // Send New Login Alert asynchronously
    const parser = new UAParser(req.headers['user-agent']);
    const os = parser.getOS().name || 'Unknown OS';
    const browser = parser.getBrowser().name || 'Unknown Browser';
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Unknown IP';
    sendNewLoginAlertEmail(user.email, user.name, os, browser, ip).catch(err => console.error('Failed to send login alert:', err));

    await sendTokenResponse(user, 200, res);
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  res.json({ user: req.user });
};

// POST /api/auth/verify-email
const verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.body;

    if (!token) return res.status(400).json({ message: 'Missing token.' });
    const hash = crypto.createHash('sha256').update(String(token)).digest('hex');

    const user = await User.findOne({ emailVerificationToken: hash });
    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification link.' });
    }
    if (user.emailVerified) {
      return res.json({ message: 'Email already verified.', user });
    }

    if (user.emailVerificationExpires && user.emailVerificationExpires < Date.now()) {
      return res
        .status(400)
        .json({ message: 'Verification link has expired. Please request a new one.' });
    }

    user.emailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save({ validateBeforeSave: false });

    // Automatically log the user in
    await sendTokenResponse(user, 200, res, { message: 'Email verified successfully.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/resend-verification
const resendVerification = async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (user && !user.emailVerified) {
      const token = crypto.randomBytes(32).toString('hex');
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      user.emailVerificationToken = hash;
      user.emailVerificationExpires = Date.now() + VERIFICATION_CODE_TTL_MS;
      await user.save({ validateBeforeSave: false });
      const mailResult = await sendVerificationEmail(user.email, user.name, token);

      if (!mailResult.sent) {
        return res.json({ message: 'Verification link sent.', devCode: token });
      }
    }

    // Generic response avoids leaking whether the account exists.
    res.json({ message: 'If that email exists and is unverified, a new code has been sent.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/forgot-password
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ message: 'If that email exists, a reset link has been sent.' });
    }

    const { code, hash } = generateVerificationCode();

    user.resetPasswordToken = hash;
    user.resetPasswordExpires = Date.now() + 15 * 60 * 1000; // 15 mins
    await user.save({ validateBeforeSave: false });

    const result = await sendPasswordResetEmail(user.email, user.name, code);

    res.json({
      message: 'If that email exists, a reset code has been sent.',
      ...(result.sent ? {} : { notice: 'Email service not configured. Use the reset code directly in development.' }),
      ...(result.sent ? {} : { devToken: code }),
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/verify-reset-otp
const verifyResetOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    
    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and OTP are required.' });
    }

    const resetHash = crypto.createHash('sha256').update(String(otp)).digest('hex');

    const user = await User.findOne({
      email,
      resetPasswordToken: resetHash,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired reset code.' });
    }

    res.json({ message: 'OTP verified successfully.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/reset-password
const resetPassword = async (req, res, next) => {
  try {
    const { email, otp, password } = req.body;
    
    if (!email || !otp || !password) {
      return res.status(400).json({ message: 'Email, OTP, and new password are required.' });
    }

    const resetHash = crypto.createHash('sha256').update(String(otp)).digest('hex');

    const user = await User.findOne({
      email,
      resetPasswordToken: resetHash,
      resetPasswordExpires: { $gt: Date.now() },
    }).select('+passwordHash');

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired reset code.' });
    }

    user.passwordHash = req.body.password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    await sendTokenResponse(user, 200, res, { message: 'Password reset successful.' });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/change-password
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found.' });
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    user.passwordHash = newPassword;
    await user.save();
    user.passwordHash = undefined;

    res.json({ message: 'Password updated successfully.', user });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/google
const googleLogin = async (req, res, next) => {
  try {
    const { idToken } = req.body;
    if (!idToken) return res.status(400).json({ message: 'Google ID token is required.' });

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    
    if (!payload || !payload.email) {
      return res.status(400).json({ message: 'Invalid Google token payload.' });
    }

    const { email, name, picture, sub: googleId } = payload;

    if (!email || !email.endsWith('@gmail.com')) {
      return res.status(400).json({ message: 'Only @gmail.com emails are allowed.' });
    }

    let user = await User.findOne({ email });
    const adminEmails = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(e => e.trim());
    const isAdminEmail = adminEmails.includes(email.toLowerCase());

    if (user) {
      let modified = false;
      if (user.authProvider !== 'google') {
        user.googleId = googleId;
        user.authProvider = 'google';
        user.emailVerified = true;
        if (!user.avatar && picture) user.avatar = picture;
        modified = true;
      }
      if (isAdminEmail && user.role !== 'admin') {
        user.role = 'admin';
        modified = true;
      }
      if (modified) {
        await user.save({ validateBeforeSave: false });
      }
    } else {
      user = await User.create({
        name,
        email,
        googleId,
        authProvider: 'google',
        role: isAdminEmail ? 'admin' : 'customer',
        emailVerified: true,
        avatar: picture || '',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is disabled.' });
    }

    // Send New Login Alert asynchronously
    const parser = new UAParser(req.headers['user-agent']);
    const os = parser.getOS().name || 'Unknown OS';
    const browser = parser.getBrowser().name || 'Unknown Browser';
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Unknown IP';
    sendNewLoginAlertEmail(user.email, user.name, os, browser, ip).catch(err => console.error('Failed to send login alert:', err));

    await sendTokenResponse(user, 200, res);
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/refresh
const refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies.refreshToken;
    if (!token) {
      return res.status(401).json({ message: 'Not authenticated. No refresh token.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    } catch (err) {
      return res.status(401).json({ message: 'Invalid or expired refresh token.' });
    }

    const user = await User.findById(decoded.id).select('+refreshToken');
    if (!user || user.refreshToken !== token) {
      return res.status(401).json({ message: 'Invalid refresh token.' });
    }
    
    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is disabled.' });
    }

    await sendTokenResponse(user, 200, res);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/logout
const logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.cookies;
    
    if (refreshToken) {
      const decoded = jwt.decode(refreshToken);
      if (decoded && decoded.id) {
         await User.findByIdAndUpdate(decoded.id, { refreshToken: undefined });
      }
    }

    res.cookie('refreshToken', 'loggedout', {
      expires: new Date(Date.now() + 10 * 1000),
      httpOnly: true,
    });
    res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
};

module.exports = { register, login, getMe, verifyEmail, resendVerification, forgotPassword, verifyResetOtp, resetPassword, changePassword, googleLogin, refreshToken, logout };
