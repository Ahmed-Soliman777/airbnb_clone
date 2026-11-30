const WishlistCollection = require("../models/wishlist.model");
const Listing = require("../models/Listing.model");

// get all wishlists for the logged-in user
const getWishlists = async (req, res) => {
  try {
    const userId = req.user._id;

    const collections = await WishlistCollection.find({ user: userId })
      .populate({
        path: "listings",
        select: "title images pricePerNight ratingAvg address",
      })
      .sort({ createdAt: -1 });

    res.status(200).json({ message: "Wishlists retrieved successfully.", collections });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve wishlists." });
  }
};

// get a specific wishlist collection by ID
const getCollection = async (req, res) => {
  try {
    const userId = req.user._id;
    const { collectionId } = req.params;

    // console.log(userId);

    const collection = await WishlistCollection.findOne({
      _id: collectionId,
      user: userId,
    }).populate({
      path: "listings",
      select:
        "title images pricePerNight ratingAvg address description bedrooms bathrooms maxGuests",
    });

    if (!collection) {
      return res.status(404).json({ message: "Collection not found" });
    }

    res.status(200).json({ message: "Wishlist collection retrieved successfully.", collection });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to retrieve the wishlist collection." });
  }
};

// Toggle listing in wishlist
const toggleListing = async (req, res) => {
  try {
    const userId = req.user._id;
    const { listingId } = req.params;

    const listing = await Listing.findById(listingId);
    if (!listing) {
      return res.status(404).json({ message: "Listing not found" });
    }

    const existingCollections = await WishlistCollection.find({
      user: userId,
      listings: listingId,
    });

    if (existingCollections.length > 0) {
      await WishlistCollection.updateMany(
        { user: userId },
        { $pull: { listings: listingId } }
      );

      return res.status(200).json({
        message: "Listing removed from wishlist successfully.",
        action: "removed",
        isSaved: false,
      });
    }

    const allCollections = await WishlistCollection.find({
      user: userId,
    })
      .populate({
        path: "listings",
        select: "title images pricePerNight ratingAvg address",
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      message: "Select a wishlist collection to save this listing.",
      action: "needCollection",
      isSaved: false,
      collections: allCollections,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to update the wishlist." });
  }
};

//  create a new wishlist collection and add a listing to it
const createWishlist = async (req, res) => {
  try {
    const userId = req.user._id;
    const { name, listingId } = req.body; // name and listing from the request body

    if (!name || name.trim().length === 0) {
      return res.status(400).json({ message: "Collection name is required" });
    }

    const listing = await Listing.findById(listingId);
    if (!listing) {
      return res.status(404).json({ message: "Listing not found" });
    }

    const collection = await WishlistCollection.create({
      user: userId,
      name: name.trim(),
      listings: [listingId],
    });

    res.status(201).json({
      message: "Wishlist collection created and listing added successfully.",
      collection,
      action: "added",
      isSaved: true,
    });
  } catch (err) {
    console.error(err);
    const statusCode = err.name === "ValidationError" || err.name === "CastError" ? 400 : 500;
    res.status(statusCode).json({ message: "Unable to create the wishlist collection." });
  }
  // } catch (err) {
  //   if (err.code === 11000) {
  //     return res
  //       .status(409)
  //       .json({ message: "Collection with this name already exists" });
  //   }
  //   console.error(err);
  //   res.status(500).json({ message: "Server error" });
  // }
};

//  Add listing to an existing collection
const addToWishlist = async (req, res) => {
  try {
    const userId = req.user._id;
    const { collectionId, listingId } = req.params;

    const listing = await Listing.findById(listingId);
    if (!listing) {
      return res.status(404).json({ message: "Listing not found" });
    }

    const collection = await WishlistCollection.findOne({
      _id: collectionId,
      user: userId,
    });

    if (!collection) {
      return res.status(404).json({ message: "Collection not found" });
    }

    if (collection.listings.includes(listingId)) {
      return res
        .status(409)
        .json({ message: "Listing already in this collection" });
    }

    collection.listings.push(listingId);
    await collection.save();

    await collection.populate({
      path: "listings",
      select: "title images pricePerNight ratingAvg address",
    });

    res.status(200).json({
      message: "Listing added to the wishlist collection successfully.",
      collection,
      action: "added",
      isSaved: true,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to add the listing to the wishlist." });
  }
};

//  Remove listing from a collection
const removeFromWishlist = async (req, res) => {
  try {
    const userId = req.user._id;
    const { collectionId, listingId } = req.params;

    const collection = await WishlistCollection.findOne({
      _id: collectionId,
      user: userId,
    });

    if (!collection) {
      return res.status(404).json({ message: "Collection not found" });
    }

    // Remove the listing from the listings array
    collection.listings = collection.listings.filter(
      (id) => id.toString() !== listingId
    );
    await collection.save();

    res.status(200).json({ message: "Listing removed from the wishlist collection successfully." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to remove the listing from the wishlist." });
  }
};

// Delete an entire wishlist collection
const deleteWishlistList = async (req, res) => {
  try {
    const userId = req.user._id;
    const { collectionId } = req.params;

    const collection = await WishlistCollection.findOne({
      _id: collectionId,
      user: userId,
    });

    if (!collection) {
      return res.status(404).json({ message: "Collection not found" });
    }

    await collection.deleteOne();
    res.status(200).json({ message: "Wishlist collection deleted successfully." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to delete the wishlist collection." });
  }
};

// Check which lists contain a listing
const getListsContainingListing = async (req, res) => {
  try {
    const userId = req.user._id;
    const { listingId } = req.params;

    // Search for all collections that contain this listing
    const collections = await WishlistCollection.find({
      user: userId,
      listings: listingId,
    }).select("_id name");

    res.status(200).json({
      message: "Wishlist collections containing the listing were retrieved successfully.",
      isSaved: collections.length > 0,
      collections,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to check saved wishlist collections." });
  }
};

module.exports = {
  getWishlists,
  getCollection,
  toggleListing,
  createWishlist,
  addToWishlist,
  removeFromWishlist,
  deleteWishlistList,
  getListsContainingListing,
};
