import {
  addDays,
  isBefore,
  isWithinInterval,
  startOfDay,
} from "date-fns";

export const isListingDateAvailable = (day, availability = []) => {
  const date = startOfDay(day);

  return availability.some((range) => {
    const startDate = startOfDay(new Date(range.startDate));
    const endDate = startOfDay(new Date(range.endDate));

    return (
      !Number.isNaN(startDate.getTime()) &&
      !Number.isNaN(endDate.getTime()) &&
      isWithinInterval(date, { start: startDate, end: endDate })
    );
  });
};

export const isListingDateBooked = (day, bookedDates = []) => {
  const date = startOfDay(day);

  return bookedDates.some((booking) => {
    const startDate = startOfDay(new Date(booking.from));
    const endDate = startOfDay(new Date(booking.to));

    return (
      !Number.isNaN(startDate.getTime()) &&
      !Number.isNaN(endDate.getTime()) &&
      !isBefore(date, startDate) &&
      isBefore(date, endDate)
    );
  });
};

export const isListingStayBookable = (
  checkInDate,
  checkOutDate,
  availability,
  bookedDates
) => {
  if (!checkInDate || !checkOutDate) return false;

  const checkIn = startOfDay(checkInDate);
  const checkOut = startOfDay(checkOutDate);
  if (!isBefore(checkIn, checkOut)) return false;

  for (
    let date = checkIn;
    !isBefore(checkOut, date);
    date = addDays(date, 1)
  ) {
    if (!isListingDateAvailable(date, availability)) return false;
    if (isBefore(date, checkOut) && isListingDateBooked(date, bookedDates)) {
      return false;
    }
  }

  return true;
};
