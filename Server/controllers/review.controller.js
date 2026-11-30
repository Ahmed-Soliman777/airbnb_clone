const Review = require("../models/Review.model");

const createReview = async (req, res) => {
  try {
    const review = new Review(req.body);
    await review.save();
    res.status(201).json({
      ...review.toObject(),
      message: "Review created successfully."
    });
  } catch (err) {
    const statusCode = err.name === "ValidationError" || err.name === "CastError" ? 400 : 500;
    res.status(statusCode).json({ message: "Unable to create the review. Check the provided details." });
  }
};

const getReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ listingId: req.params.listingId || req.params.id })
      .populate("author", "firstName lastName avatar createdAt")
      .sort({ createdAt: -1 });
    res.status(200).json(reviews);
  } catch (err) {
    res.status(500).json({ message: "Unable to retrieve reviews." });
  }
};

const deleteReview = async (req, res) => {
  try {
    const review = await Review.findByIdAndDelete(req.params.id);
    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }
    res.status(200).json({ message: "Review deleted successfully." });
  } catch (err) {
    res.status(500).json({ message: "Unable to delete the review." });
  }
};

module.exports = { createReview, getReviews, deleteReview };
