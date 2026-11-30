const Booking = require("../models/Booking.model.js");
const User = require("../models/User.model.js");
const Listing = require("../models/Listing.model.js");
const Service = require("../models/Service.model.js");
const Experience = require("../models/Experience.model.js");
const { validateListingBooking } = require("../services/bookingValidation.js");

const isItemOwner = (item, userId) => {
  const ownerId = item?.hostId || item?.host;
  return ownerId && ownerId.toString() === userId.toString();
};

// create booking
const createBooking = async (req, res) => {
  try {
    const user = req.user._id;
    const { listing, checkInDate, checkOutDate, guestsCount, totalPrice } =
      req.body;

    const validation = await validateListingBooking({
      listingId: listing,
      checkInDate,
      checkOutDate,
      guestsCount,
    });
    if (validation.message) {
      return res.status(validation.status).json({ message: validation.message });
    }

    // create booking
    const booking = await Booking.create({
      user,
      listing,
      checkInDate: validation.checkInDate,
      checkOutDate: validation.checkOutDate,
      guestsCount: validation.guestsCount,
      totalPrice,
      status: "pending",
    });

    res.status(201).json({ success: true, message: "Booking created successfully.", data: booking });
  } catch (error) {
    res.status(500).json({ message: "Unable to create the booking." });
  }
};

// get booking by Id
const getBookingById = async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findById(id).populate(
      "user listing service experience"
    );
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    // check authorization
    const isBookingUser = booking.user._id.toString() === req.user._id.toString();
    const isOwner = isItemOwner(booking.listing || booking.service || booking.experience, req.user._id);
    if (req.user.role !== "admin" && !isBookingUser && !isOwner) {
      return res
        .status(403)
        .json({ message: "Not authorized to view this booking" });
    }

    res.status(200).json({ success: true, message: "Booking retrieved successfully.", data: booking });
  } catch (error) {
    res.status(500).json({ message: "Unable to retrieve the booking." });
  }
};

// get Bookings For User
const getBookingsForUser = async (req, res) => {
  try {
    const userId = req.user._id;

    const bookings = await Booking.find({ user: userId })
      .sort({ createdAt: -1 })
      .populate("listing")
      .populate("service")
      .populate("experience");

    res.status(200).json({ success: true, message: "Your bookings were retrieved successfully.", data: bookings });
  } catch (error) {
    res.status(500).json({ message: "Unable to retrieve your bookings." });
  }
};

// get Bookings For Listing
const getBookingsForListing = async (req, res) => {
  try {
    const { listingId } = req.params;

    const existingListing = await Listing.findById(listingId);
    if (!existingListing)
      return res.status(404).json({ message: "Listing not found" });

    if (req.user.role !== "admin" && existingListing.hostId.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to view bookings for this listing" });
    }

    const bookings = await Booking.find({ listing: listingId }).populate(
      "user"
    );
    res.status(200).json({ success: true, message: "Listing bookings retrieved successfully.", data: bookings });
  } catch (error) {
    res.status(500).json({ message: "Unable to retrieve the listing bookings." });
  }
};

// update Booking Status
const updateBookingStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["pending", "confirmed", "cancelled"].includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }

    const booking = await Booking.findById(id).populate(
      "user listing service experience"
    );
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    const item = booking.listing || booking.service || booking.experience;
    if (req.user.role !== "admin" && !isItemOwner(item, req.user._id)) {
      return res.status(403).json({
        message: "Only the published-content owner or an admin can update this booking."
      });
    }

    booking.status = status;
    await booking.save();
    return res.status(200).json({
      success: true,
      message: "Booking status updated successfully.",
      data: booking
    });
  } catch (error) {
    res.status(500).json({ message: "Unable to update the booking." });
  }
};

// delete booking
const deleteBooking = async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findById(id).populate("listing");
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    // Users can delete their own pending bookings
    if (req.user.role !== "admin") {
      // For non-admin users, check ownership and status
      if (booking.user.toString() !== req.user._id.toString()) {
        return res
          .status(403)
          .json({ message: "Not authorized to delete this booking" });
      }

      // Only pending bookings can be cancelled by users
      if (booking.status !== "pending") {
        return res
          .status(403)
          .json({ message: "Only pending bookings can be cancelled" });
      }
    }

    await booking.deleteOne();
    res.status(200).json({ success: true, message: "Booking deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: "Unable to delete the booking." });
  }
};

// get all bookings for host
const getAllBookingsForHost = async (req, res) => {
  try {
    const hostId = req.user._id;

    // Find all listings, services, and experiences owned by this host
    const hostListings = await Listing.find({ hostId: hostId }).select("_id");
    const hostServices = await Service.find({ host: hostId }).select("_id");
    const hostExperiences = await Experience.find({ host: hostId }).select(
      "_id"
    );

    // Get IDs arrays
    const listingIds = hostListings.map((l) => l._id);
    const serviceIds = hostServices.map((s) => s._id);
    const experienceIds = hostExperiences.map((e) => e._id);

    // Find bookings for any of these listings, services, or experiences
    const bookings = await Booking.find({
      $or: [
        { listing: { $in: listingIds } },
        { service: { $in: serviceIds } },
        { experience: { $in: experienceIds } },
      ],
    })
      .populate("user", "firstName lastName email phone profilePhoto")
      .populate("listing", "title hostId")
      .populate("service", "title host")
      .populate("experience", "title host")
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, message: "Your hosted-content bookings were retrieved successfully.", data: bookings });
  } catch (error) {
    res.status(500).json({ message: "Unable to retrieve your hosted-content bookings." });
  }
};

// ...existing code...

// Get daily payment statistics grouped by date and status (Admin only)
const getDailyPaymentStats = async (req, res) => {
  try {
    const stats = await Booking.aggregate([
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            status: "$status",
          },
          totalAmount: { $sum: "$totalPrice" },
          count: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: "$_id.date",
          statuses: {
            $push: {
              status: "$_id.status",
              totalAmount: "$totalAmount",
              count: "$count",
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          date: "$_id",
          statuses: 1,
        },
      },
      { $sort: { date: 1 } },
    ]);

    res.status(200).json({ success: true, message: "Booking statistics retrieved successfully.", data: stats });
  } catch (error) {
    res.status(500).json({ message: "Unable to retrieve booking statistics." });
  }
};

// Get all bookings for admin with populated user and listing
const getAllBookingsForAdmin = async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate("user", "firstName lastName email")
      .populate("listing", "title")
      .populate("service", "title")
      .populate("experience", "title")
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, message: "Bookings retrieved successfully.", data: bookings });
  } catch (error) {
    res.status(500).json({ message: "Unable to retrieve bookings." });
  }
};

// get booked dates for a listing (Public)
const getBookedDatesForListing = async (req, res) => {
  try {
    const { listingId } = req.params;

    const bookings = await Booking.find({
      listing: listingId,
      status: { $in: ["pending", "confirmed"] },
    }).select("checkInDate checkOutDate");

    const bookedDates = bookings.map((booking) => ({
      from: booking.checkInDate,
      to: booking.checkOutDate,
    }));

    res.status(200).json({ success: true, message: "Booked dates retrieved successfully.", data: bookedDates });
  } catch (error) {
    res.status(500).json({ message: "Unable to retrieve booked dates." });
  }
};

module.exports = {
  createBooking,
  getBookingById,
  getBookingsForUser,
  getBookingsForListing,
  updateBookingStatus,
  deleteBooking,
  getAllBookingsForHost,
  getDailyPaymentStats,
  getAllBookingsForAdmin,
  getBookedDatesForListing,
};
