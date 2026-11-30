const mongoose = require("mongoose");
const Booking = require("../models/Booking.model.js");
const Listing = require("../models/Listing.model.js");

const getDate = (value) => {
  if (value === undefined || value === null || value === "") return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getDateKey = (date) => date.toISOString().slice(0, 10);

const getNextDateKey = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + 1);
  return getDateKey(date);
};

const isDateRangeAvailable = (checkInDate, checkOutDate, availability) => {
  const endDateKey = getDateKey(checkOutDate);
  let nextDateKey = getDateKey(checkInDate);
  const ranges = availability
    .map((range) => {
      const rangeStart = getDate(range.startDate);
      const rangeEnd = getDate(range.endDate);
      return rangeStart && rangeEnd
        ? { start: getDateKey(rangeStart), end: getDateKey(rangeEnd) }
        : null;
    })
    .filter(Boolean)
    .sort((left, right) => left.start.localeCompare(right.start));

  for (const range of ranges) {
    if (range.end < nextDateKey) continue;
    if (range.start > nextDateKey) return false;
    if (range.end >= endDateKey) return true;
    nextDateKey = getNextDateKey(range.end);
  }

  return false;
};

const validateListingBooking = async ({
  listingId,
  checkInDate: checkInValue,
  checkOutDate: checkOutValue,
  guestsCount: guestsValue,
}) => {
  if (!mongoose.isValidObjectId(listingId)) {
    return { status: 400, message: "A valid listing is required." };
  }

  const checkInDate = getDate(checkInValue);
  const checkOutDate = getDate(checkOutValue);
  if (
    !checkInDate ||
    !checkOutDate ||
    checkOutDate <= checkInDate ||
    getDateKey(checkOutDate) <= getDateKey(checkInDate)
  ) {
    return {
      status: 400,
      message: "Please provide valid check-in and check-out dates.",
    };
  }

  const guestsCount = Number(guestsValue);
  if (!Number.isInteger(guestsCount) || guestsCount < 1) {
    return { status: 400, message: "Please select a valid number of guests." };
  }

  const listing = await Listing.findById(listingId);
  if (!listing) return { status: 404, message: "Listing not found." };

  if (guestsCount > listing.maxGuests) {
    return {
      status: 400,
      message: `This home accommodates up to ${listing.maxGuests} guests.`,
    };
  }

  if (
    !isDateRangeAvailable(
      checkInDate,
      checkOutDate,
      listing.availability || []
    )
  ) {
    return {
      status: 409,
      message: "This home is not available for the selected dates.",
    };
  }

  const overlappingBooking = await Booking.findOne({
    listing: listingId,
    status: { $in: ["pending", "confirmed"] },
    checkInDate: { $lt: checkOutDate },
    checkOutDate: { $gt: checkInDate },
  });

  if (overlappingBooking) {
    return {
      status: 409,
      message: "This home is already booked for the selected dates.",
    };
  }

  return { listing, checkInDate, checkOutDate, guestsCount };
};

module.exports = { validateListingBooking };
