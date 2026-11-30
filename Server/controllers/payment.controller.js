const transactionModel = require("../models/Payment.model");
const Booking = require("../models/Booking.model");
const Listing = require("../models/Listing.model");
const Service = require("../models/Service.model");
const Experience = require("../models/Experience.model");
const { validateListingBooking } = require("../services/bookingValidation.js");
const stripe = require("stripe")(process.env.STRIP_SECRET_KEY);

// CREATE A TRANSACTION PROFILE FOR A USER (if not exists)
async function handleCreateTransactions(req, res) {
  try {
    const userToken = req.headers["authorization"];
    if (!userToken) {
      return res.status(401).json({ message: "ACCESS DENIED" });
    }

    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ message: "Missing userId" });
    }
    if (
      req.user.role !== "admin" &&
      userId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: "You can only create your own transaction profile." });
    }

    // Check if transaction profile already exists for this user
    let transactionProfile = await transactionModel.findOne({ User: userId });
    if (!transactionProfile) {
      transactionProfile = await transactionModel.create({
        User: userId,
        transactions: [],
      });
    }

    res.status(201).json({
      message: "Transaction profile retrieved or created successfully.",
      data: transactionProfile
    });
  } catch (err) {
    res.status(500).json({ message: "Unable to create the transaction profile." });
  }
}

// GET ALL TRANSACTION PROFILES (with reservations)
async function handleGetTransactions(req, res) {
  try {
    const userToken = req.headers["authorization"];
    if (!userToken) {
      return res.status(401).json({ message: "ACCESS DENIED" });
    }

    const transactions = await transactionModel
      .find()
      .populate("User", "name email") // populate user info
      .populate("transactions"); // populate reservations

    res.status(200).json({
      message: "Transactions retrieved successfully.",
      data: transactions
    });
  } catch (err) {
    res.status(500).json({ message: "Unable to retrieve transactions." });
  }
}

// HANDLE STRIPE PAYMENT + RESERVATION CREATION
async function handlePayment(req, res) {
  try {
    const userId = req.user._id;
    const { listing, service, experience, checkInDate, checkOutDate, guestsCount, totalPrice } =
      req.body;

    let validatedBooking = {};
    if (listing) {
      validatedBooking = await validateListingBooking({
        listingId: listing,
        checkInDate,
        checkOutDate,
        guestsCount,
      });
      if (validatedBooking.message) {
        return res
          .status(validatedBooking.status)
          .json({ message: validatedBooking.message });
      }
    }

    //  Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: { name: "Booking Reservation" },
            unit_amount: Math.round(totalPrice * 100), // Ensure integer
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/payment/cancel`,
    });

    // Create Booking entry
    const booking = await Booking.create({
      user: userId,
      listing,
      service,
      experience,
      checkInDate: validatedBooking.checkInDate || checkInDate,
      checkOutDate: validatedBooking.checkOutDate || checkOutDate,
      guestsCount: validatedBooking.guestsCount || guestsCount,
      totalPrice,
      status: "pending",
      stripeSessionId: session.id,
    });

    //Save booking reference in transactions
    let userTransaction = await transactionModel.findOne({ User: userId });
    if (!userTransaction) {
      userTransaction = await transactionModel.create({
        User: userId,
        transactions: [booking._id],
      });
    } else {
      userTransaction.transactions.push(booking._id);
      await userTransaction.save();
    }

    // Send Stripe Checkout link back to frontend
    res.status(200).json({
      message: "Checkout session created successfully.",
      checkoutUrl: session.url,
      bookingId: booking._id,
    });

  } catch (err) {
    res.status(500).json({ message: "Unable to start checkout. Please try again." });
  }
}

// VERIFY STRIPE PAYMENT SESSION
async function verifyPayment(req, res) {
  try {
    const { sessionId } = req.params;

    if (!sessionId) {
      return res.status(400).json({ message: "Session ID is required" });
    }

    // Retrieve the Stripe session
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    // Find the booking by session ID
    const booking = await Booking.findOne({ stripeSessionId: sessionId });

    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    // Update booking status based on payment status
    if (session.payment_status === "paid") {
      booking.status = "pending";
      await booking.save();

      return res.status(200).json({
        success: true,
        status: "pending",
        booking: booking,
        message: "Payment verified successfully",
      });
    } else {
      return res.status(200).json({
        success: false,
        status: session.payment_status,
        message: "Payment not completed",
      });
    }
  } catch (err) {
    res.status(500).json({ message: "Unable to verify the payment right now." });
  }
}

// GET HOST PAYMENTS/PROFITS
async function getHostPayments(req, res) {
  try {
    const hostId = req.user._id;

    // Find all listings, services, and experiences owned by this host
    const hostListings = await Listing.find({ hostId: hostId }).select("_id");
    const hostServices = await Service.find({ host: hostId }).select("_id");
    const hostExperiences = await Experience.find({ host: hostId }).select("_id");

    // Get IDs arrays
    const listingIds = hostListings.map(l => l._id);
    const serviceIds = hostServices.map(s => s._id);
    const experienceIds = hostExperiences.map(e => e._id);

    // Find all bookings (confirmed and pending) for this host's properties
    const bookings = await Booking.find({
      $or: [
        { listing: { $in: listingIds } },
        { service: { $in: serviceIds } },
        { experience: { $in: experienceIds } }
      ]
    })
      .populate("user", "firstName lastName email phone profilePhoto")
      .populate("listing", "title hostId")
      .populate("service", "title host")
      .populate("experience", "title host")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      message: "Your hosted-content payments were retrieved successfully.",
      data: bookings
    });
  } catch (err) {
    res.status(500).json({ message: "Unable to retrieve your hosted-content payments." });
  }
}

module.exports = {
  handleCreateTransactions,
  handleGetTransactions,
  handlePayment,
  verifyPayment,
  getHostPayments,
};
