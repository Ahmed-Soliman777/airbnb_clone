const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { Conversation, Message } = require('./models/message.model');
const User = require('./models/User.model');

const getCookieToken = (cookieHeader) => {
    if (typeof cookieHeader !== 'string') return null;

    const tokenCookie = cookieHeader
        .split(';')
        .map((cookie) => cookie.trim())
        .find((cookie) => cookie.startsWith('token='));
    if (!tokenCookie) return null;

    try {
        return decodeURIComponent(tokenCookie.slice('token='.length));
    } catch (error) {
        return null;
    }
};

const initializeSocket = (server) => {
    const configuredOrigins = [
        process.env.CLIENT_URL_1,
        process.env.CLIENT_URL_2
    ].filter(Boolean);
    const io = new Server(server, {
        cors: {
            origin: configuredOrigins.length
                ? configuredOrigins
                : ['http://localhost:5173'],
            methods: ['GET', 'POST'],
            credentials: true
        }
    });

    // Track online users
    const onlineUsers = new Map();

    // Authentication middleware
    io.use(async (socket, next) => {
        const token = socket.handshake.auth?.token ||
            getCookieToken(socket.handshake.headers.cookie);

        if (!token) {
            return next(new Error('Authentication required'));
        }

        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.userId).select('_id isVerified');
            if (!user || !user.isVerified) {
                return next(new Error('Authentication required'));
            }
            socket.userId = decoded.userId;
            next();
        } catch (error) {
            next(new Error('Invalid token'));
        }
    });

    io.on('connection', (socket) => {
        const userId = socket.userId;
        console.log(`User connected: ${userId}`);

        // Add to online users
        onlineUsers.set(userId, socket.id);
        io.emit('users:online', Array.from(onlineUsers.keys()));

        // Join user's personal room
        socket.join(userId);

        // Join conversation room
        socket.on('conversation:join', async (conversationId) => {
            try {
                if (!mongoose.Types.ObjectId.isValid(conversationId)) {
                    return socket.emit('conversation:error', { message: 'Conversation not found.' });
                }

                const conversation = await Conversation.exists({
                    _id: conversationId,
                    participants: userId,
                    deletedBy: { $ne: userId }
                });
                if (!conversation) {
                    return socket.emit('conversation:error', { message: 'Conversation not found.' });
                }

                socket.join(`conversation:${conversationId}`);
            } catch (error) {
                console.error('Conversation join error:', error);
                socket.emit('conversation:error', { message: 'Unable to join conversation.' });
            }
        });

        // Leave conversation room
        socket.on('conversation:leave', (conversationId) => {
            socket.leave(`conversation:${conversationId}`);
        });

        socket.on('conversation:read', async (conversationId) => {
            try {
                if (typeof conversationId !== 'string' ||
                    !mongoose.Types.ObjectId.isValid(conversationId)) {
                    return socket.emit('conversation:error', { message: 'Conversation not found.' });
                }

                const conversation = await Conversation.findOne({
                    _id: conversationId,
                    participants: userId,
                    deletedBy: { $ne: userId }
                });
                if (!conversation) {
                    return socket.emit('conversation:error', { message: 'Conversation not found.' });
                }

                const unreadMessages = await Message.find({
                    conversation: conversation._id,
                    sender: { $ne: userId },
                    readBy: { $ne: userId }
                }).select('_id').lean();

                if (!unreadMessages.length) return;

                const updateResult = await Message.updateMany(
                    { _id: { $in: unreadMessages.map(({ _id }) => _id) } },
                    { $addToSet: { readBy: userId } }
                );
                if (updateResult.modifiedCount > 0) {
                    const payload = {
                        conversationId: conversation._id.toString(),
                        readerId: userId.toString(),
                        messageIds: unreadMessages.map(({ _id }) => _id.toString())
                    };
                    conversation.participants
                        .filter((participantId) =>
                            !(conversation.deletedBy || []).some((deletedById) => deletedById.equals(participantId))
                        )
                        .forEach((participantId) => {
                            io.to(participantId.toString()).emit('messages:read', payload);
                        });
                }
            } catch (error) {
                console.error('Conversation read update error:', error);
                socket.emit('conversation:error', { message: 'Unable to update read status.' });
            }
        });

        socket.on('typing:start', ({ conversationId } = {}) => {
            if (!socket.rooms.has(`conversation:${conversationId}`)) return;
            socket.to(`conversation:${conversationId}`).emit('typing:start', { userId });
        });

        socket.on('typing:stop', ({ conversationId } = {}) => {
            if (!socket.rooms.has(`conversation:${conversationId}`)) return;
            socket.to(`conversation:${conversationId}`).emit('typing:stop', { userId });
        });

        // Handle disconnect
        socket.on('disconnect', () => {
            console.log(`User disconnected: ${userId}`);
            onlineUsers.delete(userId);
            io.emit('users:online', Array.from(onlineUsers.keys()));
        });
    });

    return io;
};

module.exports = { initializeSocket };
