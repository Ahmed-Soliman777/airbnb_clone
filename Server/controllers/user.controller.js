const User = require("../models/User.model.js");
const { isOwnedCloudinaryImage } = require('../config/cloudinary.js');

// (admin فقط)
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find().select('name firstName lastName  email role _id');
    res.status(200).json(users);
  } catch (err) {
    res.status(500).json({ message: 'Unable to retrieve users.' });
  }
};


exports.updateUser = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user._id.toString() !== req.params.id) {
      return res.status(403).json({ message: 'You can only update your own account.' });
    }

    const { firstName, lastName, email, phone, password } = req.body;

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (email) {
      if (email !== user.email) {
        const emailExists = await User.findOne({ email });
        if (emailExists) {
          return res.status(409).json({ message: 'Email is already in use.' });
        }
        user.email = email;
      }
    }

    user.firstName = firstName || user.firstName;
    user.lastName = lastName || user.lastName;
    user.phone = phone || user.phone;

    if (password) {
      user.password = password;
    }

    await user.save();

    res.status(200).json({ message: 'User updated successfully.' });
  } catch (err) {
    const statusCode = err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500;
    res.status(statusCode).json({ message: 'Unable to update the user with the provided details.' });
  }
};


// delete
exports.deleteUser = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user._id.toString() !== req.params.id) {
      return res.status(403).json({ message: 'You can only delete your own account.' });
    }

    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.status(200).json({ message: 'User and related account data deleted successfully.' });
  } catch (err) {
    res.status(500).json({ message: 'Unable to delete the user account right now.' });
  }
};




const FIELDS_TO_RETURN = [
  'firstName', 'lastName', 'email', 'phone', 'dob', 'createdAt', 'isVerified', 'profilePhoto', 'interests', 'aboutMe', 'role', 'reviews',
  'location', 'listings', 'bookings', 'favorites', 'recentlyViewed', 'services',
  'experiences',
].join(' ');

exports.getProfile = async (req, res) => {
  try {
    const userId = req.user._id;
    const userProfile = await User.findById(userId)
      .select(FIELDS_TO_RETURN)
      .populate('reviews', 'rating comment author')
      .populate('services')
      .populate('experiences')
      .populate({
        path: 'recentlyViewed',
        populate: { path: 'listing', select: 'title address' },
      });

    if (!userProfile) {
      return res.status(404).json({ message: "Profile not found." });
    }

    return res.status(200).json({
      ...userProfile.toObject(),
      message: "Profile retrieved successfully."
    });

  } catch (error) {
    console.error("Error fetching profile:", error);
    return res.status(500).json({ message: "Unable to retrieve your profile." });
  }
};


const EDITABLE_FIELDS = [
  'firstName', 'lastName', 'email', 'phone', 'dob', 'interests', 'aboutMe', 'location',
];

exports.updateProfile = async (req, res) => {
  try {
    const updates = {};
    const unset = {};

    for (const key of EDITABLE_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        if ((key === 'phone' || key === 'dob') && req.body[key] === '') {
          unset[key] = 1;
          continue;
        }
        updates[key] = req.body[key];
      }
    }

    if (Object.keys(updates).length === 0 && Object.keys(unset).length === 0) {
      return res.status(400).json({ message: 'No valid fields provided for update.' });
    }

    if (
      typeof updates.email === 'string' &&
      updates.email.trim().toLowerCase() !== req.user.email
    ) {
      updates.email = updates.email.trim().toLowerCase();
      updates.isVerified = false;
      unset.verificationCode = 1;
      unset.verificationCodeSentAt = 1;
      updates.verificationCodeAttempts = 0;
    }

    const updateOperation = {};
    if (Object.keys(updates).length) updateOperation.$set = updates;
    if (Object.keys(unset).length) updateOperation.$unset = unset;

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      updateOperation,
      { new: true, runValidators: true }
    ).select(FIELDS_TO_RETURN);

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found.' });
    }

    res.status(200).json({
      ...updatedUser.toObject(),
      message: 'Profile updated successfully.'
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) {
      return res.status(409).json({ message: 'Email is already in use.' });
    }
    const statusCode = error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500;
    res.status(statusCode).json({ message: 'Unable to update your profile. Check the provided details.' });
  }
};

exports.uploadProfilePhoto = async (req, res) => {
  try {
    const { imageUrl } = req.body;

    if (!isOwnedCloudinaryImage(imageUrl, req.user._id)) {
      return res.status(400).json({ message: "A valid Cloudinary image URL uploaded by you is required." });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { profilePhoto: imageUrl },
      { new: true }
    ).select('profilePhoto');

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json({
      profilePhoto: updatedUser.profilePhoto,
      message: "Profile photo updated successfully."
    });

  } catch (error) {
    console.error("Error saving Cloudinary profile image URL:", error);
    res.status(500).json({ message: "Failed to save profile image." });
  }
};