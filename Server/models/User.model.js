const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const passwordHashCost = process.env.SALT_ROUNDS === undefined
  ? 10
  : Number(process.env.SALT_ROUNDS);

if (!Number.isInteger(passwordHashCost) || passwordHashCost < 4 || passwordHashCost > 31) {
  throw new Error('SALT_ROUNDS must be an integer between 4 and 31');
}

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    trim: true,
    required: true,
    minlength: [3, 'First name must be at least 3 characters long']
  },

  lastName: {
    type: String,
    trim: true,
    required: true,
    minlength: [3, 'Last name must be at least 3 characters long']
  },

  profilePhoto: { type: String, trim: true },

  email: {
    type: String,
    required: true,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
  },

  phone: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    match: [/^\+[1-9]\d{1,14}$/, 'Please enter a valid international phone number']
  },

  verificationCode: { type: String, select: false },
  verificationCodeAttempts: { type: Number, default: 0, min: 0 },
  verificationCodeSentAt: { type: Date, select: false },
  isVerified: { type: Boolean, default: false },

  dob: {
    type: String,
    match: [/^\d{4}-\d{2}-\d{2}$/, 'Please enter dob in YYYY-MM-DD format']
  },

  resetPasswordCode: { type: String, select: false },
  resetPasswordExpire: { type: Date },

  role: { type: String, enum: ['guest', 'admin'], default: 'guest' },

  passwordHash: { type: String, required: true, select: false },
  interests: [{ type: String }],
  aboutMe: { type: String, trim: true, maxlength: 1000 },
  location: {
    type: {
      address: { type: String, trim: true, default: '' },
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null }
    },
    default: {}
  },
  listings: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Listing' }],
  bookings: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Booking' }],
  favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Listing' }],
  reviews: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Review' }],
  recentlyViewed: [{ type: mongoose.Schema.Types.ObjectId, ref: 'RecentlyViewed' }],
  services: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Service' }],
  experiences: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Experience' }]

}, {
  timestamps: true
});



userSchema.virtual('password')
  .set(function (password) {
    this._password = password;
    this.passwordHash = password;
  })
  .get(function () {
    return this._password;
  });



userSchema.pre('save', async function (next) {
  try {
    if (!this.isModified('passwordHash')) return next();

    this.passwordHash = await bcrypt.hash(this.passwordHash, passwordHashCost);

    next();
  } catch (err) {
    next(err);
  }
});

userSchema.pre('findOneAndDelete', async function () {
  const user = await this.model.findOne(this.getFilter()).select('_id').lean();
  if (!user) return;

  const userId = user._id;
  const Listing = require('./Listing.model');
  const Service = require('./Service.model');
  const Experience = require('./Experience.model');
  const Booking = require('./Booking.model');
  const Review = require('./Review.model');
  const RecentlyViewed = require('./RecentlyViewed.model');
  const WishlistCollection = require('./wishlist.model');
  const Report = require('./Report.model');
  const { Message, Conversation } = require('./message.model');
  const UserRegisteration = require('./Payment.model');

  const [listings, services, experiences, conversations, messages] = await Promise.all([
    Listing.find({ hostId: userId }).select('_id').lean(),
    Service.find({ host: userId }).select('_id').lean(),
    Experience.find({ host: userId }).select('_id').lean(),
    Conversation.find({ participants: userId }).select('_id').lean(),
    Message.find({ sender: userId }).select('_id').lean()
  ]);

  const listingIds = listings.map(({ _id }) => _id);
  const serviceIds = services.map(({ _id }) => _id);
  const experienceIds = experiences.map(({ _id }) => _id);
  const contentIds = [...listingIds, ...serviceIds, ...experienceIds];
  const linkedContentConversations = contentIds.length
    ? await Conversation.find({ listing: { $in: contentIds } }).select('_id').lean()
    : [];
  const contentConversationIds = linkedContentConversations.map(({ _id }) => _id);
  const [bookings, reviews, recentlyViewed] = await Promise.all([
    Booking.find({
      $or: [
        { user: userId },
        { listing: { $in: listingIds } },
        { service: { $in: serviceIds } },
        { experience: { $in: experienceIds } }
      ]
    }).select('_id').lean(),
    Review.find({
      $or: [{ author: userId }, { listingId: { $in: listingIds } }]
    }).select('_id').lean(),
    RecentlyViewed.find({
      $or: [{ user: userId }, { listing: { $in: listingIds } }]
    }).select('_id').lean()
  ]);

  const bookingIds = bookings.map(({ _id }) => _id);
  const reviewIds = reviews.map(({ _id }) => _id);
  const recentlyViewedIds = recentlyViewed.map(({ _id }) => _id);
  const conversationIds = [
    ...new Set([
      ...conversations.map(({ _id }) => _id.toString()),
      ...contentConversationIds.map((_id) => _id.toString())
    ])
  ];
  const messageConversationIds = conversations.map(({ _id }) => _id);
  const messageIds = messages.map(({ _id }) => _id);

  await Promise.all([
    Booking.deleteMany({ _id: { $in: bookingIds } }),
    Review.deleteMany({ _id: { $in: reviewIds } }),
    RecentlyViewed.deleteMany({ _id: { $in: recentlyViewedIds } }),
    WishlistCollection.deleteMany({ user: userId }),
    listingIds.length
      ? WishlistCollection.updateMany(
          { listings: { $in: listingIds } },
          { $pull: { listings: { $in: listingIds } } }
        )
      : Promise.resolve(),
    Report.deleteMany({
      $or: [
        { reporterId: userId },
        { reviewedBy: userId },
        { listingId: { $in: listingIds } }
      ]
    }),
    Message.updateMany(
      { conversation: { $in: messageConversationIds }, readBy: userId },
      { $pull: { readBy: userId } }
    ),
    messageIds.length
      ? Conversation.updateMany(
          { lastMessage: { $in: messageIds } },
          { $unset: { lastMessage: 1 } }
        )
      : Promise.resolve(),
    Message.deleteMany({ sender: userId }),
    Conversation.updateMany(
      { _id: { $in: conversationIds } },
      { $pull: { participants: userId } }
    ),
    UserRegisteration.deleteMany({ User: userId }),
    bookingIds.length
      ? UserRegisteration.updateMany(
          { transactions: { $in: bookingIds } },
          { $pull: { transactions: { $in: bookingIds } } }
        )
      : Promise.resolve(),
    listingIds.length ? Listing.deleteMany({ _id: { $in: listingIds } }) : Promise.resolve(),
    serviceIds.length ? Service.deleteMany({ _id: { $in: serviceIds } }) : Promise.resolve(),
    experienceIds.length ? Experience.deleteMany({ _id: { $in: experienceIds } }) : Promise.resolve(),
    bookingIds.length || reviewIds.length || recentlyViewedIds.length ||
    contentIds.length
      ? this.model.updateMany(
          { _id: { $ne: userId } },
          {
            $pull: {
              bookings: { $in: bookingIds },
              reviews: { $in: reviewIds },
              recentlyViewed: { $in: recentlyViewedIds },
              listings: { $in: listingIds },
              favorites: { $in: listingIds },
              services: { $in: serviceIds },
              experiences: { $in: experienceIds }
            }
          }
        )
      : Promise.resolve()
  ]);

  const orphanedConversations = await Conversation.find({
    _id: { $in: conversations.map(({ _id }) => _id) },
    $expr: { $lt: [{ $size: '$participants' }, 2] }
  }).distinct('_id');
  const conversationsToDelete = [
    ...new Set([
      ...orphanedConversations.map((_id) => _id.toString()),
      ...contentConversationIds.map((_id) => _id.toString())
    ])
  ];
  if (conversationsToDelete.length) {
    await Promise.all([
      Message.deleteMany({ conversation: { $in: conversationsToDelete } }),
      Conversation.deleteMany({ _id: { $in: conversationsToDelete } })
    ]);
  }
});



userSchema.methods.comparePassword = async function (plainPassword) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(plainPassword, this.passwordHash);
};


module.exports = mongoose.model('User', userSchema);
