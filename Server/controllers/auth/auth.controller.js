const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const User = require('../../models/User.model');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax'
};

const register = async (req, res) => {
  try {
    const { firstName, lastName, email, dob, password } = req.body;
    if (![firstName, lastName, email, dob, password].every(Boolean)) {
      return res.status(400).json({ message: 'First name, last name, email, date of birth, and password are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = new User({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      dob,
      password
    });

    await user.save();

    return res.status(201).json({
      message: 'Account created successfully. Send a verification code to your email to continue.'
    });
  } catch (error) {
    return res.status(400).json({ message: 'Unable to create the account. Check the provided details.' });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() })
      .select('+passwordHash');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    if (!user.isVerified) {
      return res.status(403).json({ message: 'Please verify your email before logging in' });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ message: 'Authentication is not configured' });
    }

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '1d' });
    res.cookie('token', token, COOKIE_OPTIONS);
    return res.status(200).json({
      message: 'Logged in successfully.',
      token,
      user: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        profilePhoto: user.profilePhoto,
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to log in right now.' });
  }
};

const logout = (req, res) => {
  res.clearCookie('token', COOKIE_OPTIONS);
  return res.status(200).json({ message: 'Logged out successfully.' });
};

const sendResetCode = async (req, res) => {
  try {
    const { email } = req.body;
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ message: 'Email is required' });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) return res.status(404).json({ message: 'No account was found with this email.' });
    if (!user.isVerified) return res.status(403).json({ message: 'Verify your email before resetting your password.' });

    const resetCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    user.resetPasswordCode = await bcrypt.hash(resetCode, 10);
    user.resetPasswordExpire = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    const transporter = nodemailer.createTransport({
      host: 'smtp-relay.brevo.com',
      port: 587,
      auth: {
        user: process.env.BREVO_SMTP_USER,
        pass: process.env.BREVO_SMTP_KEY
      }
    });
    await transporter.sendMail({
      from: process.env.BREVO_Email,
      to: user.email,
      subject: 'Password Reset Code',
      text: `Hello ${user.firstName},\n\nYour password reset code is: ${resetCode}\n\nThis code is valid for 30 minutes. If you did not request a reset, ignore this email.\n\nAirbnb Team`
    });

    return res.status(200).json({ message: 'Password reset code sent successfully.' });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to send a password reset code right now.' });
  }
};

const verifyResetCode = async (req, res) => {
  try {
    const { email, code } = req.body;
    if (typeof email !== 'string' || typeof code !== 'string') {
      return res.status(400).json({ message: 'Email and code are required' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() })
      .select('+resetPasswordCode');
    if (!user) return res.status(400).json({ message: 'Invalid or expired code' });
    if (
      !user.resetPasswordCode ||
      !user.resetPasswordExpire ||
      user.resetPasswordExpire < Date.now() ||
      !(await bcrypt.compare(code.trim(), user.resetPasswordCode))
    ) {
      return res.status(400).json({ message: 'Invalid or expired code' });
    }

    return res.status(200).json({ message: 'Reset code verified. You can now set a new password.' });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to verify the reset code right now.' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    if (
      typeof email !== 'string' ||
      typeof code !== 'string' ||
      typeof newPassword !== 'string' ||
      !newPassword
    ) {
      return res.status(400).json({ message: 'Email, reset code, and new password are required.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() })
      .select('+resetPasswordCode');
    if (!user) return res.status(404).json({ message: 'No account was found with this email.' });
    if (
      !user.resetPasswordCode ||
      !user.resetPasswordExpire ||
      user.resetPasswordExpire < Date.now() ||
      !(await bcrypt.compare(code.trim(), user.resetPasswordCode))
    ) {
      return res.status(400).json({ message: 'The reset code is invalid or expired.' });
    }

    user.password = newPassword;
    user.resetPasswordCode = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();
    return res.status(200).json({ message: 'Password reset successfully.' });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to reset the password right now.' });
  }
};

module.exports = { register, login, logout, sendResetCode, verifyResetCode, resetPassword };
