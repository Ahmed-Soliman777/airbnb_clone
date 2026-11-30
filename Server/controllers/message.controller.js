const { Message, Conversation } = require('../models/message.model');
const User = require('../models/User.model');
const mongoose = require('mongoose');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const validateMessageContent = (content) => {
    if (typeof content !== 'string') return null;

    const trimmedContent = content.trim();
    return trimmedContent.length > 0 && trimmedContent.length <= 2000
        ? trimmedContent
        : null;
};

const emitToVisibleParticipants = (io, conversation, event, payload) => {
    conversation.participants
        .filter((participantId) =>
            !(conversation.deletedBy || []).some((deletedById) => deletedById.equals(participantId))
        )
        .forEach((participantId) => {
            io.to(participantId.toString()).emit(event, payload);
        });
};

// Get all conversations for a user
const getConversations = async (req, res) => {
    try {
        const userId = req.user._id;

        const conversations = await Conversation.find({
            participants: userId,
            deletedBy: { $ne: userId }
        })
            .populate('participants', 'firstName lastName')
            .populate('lastMessage')
            .populate('listing')
            .sort({ lastMessageAt: -1 });
        const unreadCounts = conversations.length
            ? await Message.aggregate([
                {
                    $match: {
                        conversation: { $in: conversations.map(({ _id }) => _id) },
                        sender: { $ne: userId },
                        readBy: { $ne: userId }
                    }
                },
                {
                    $group: {
                        _id: '$conversation',
                        unreadCount: { $sum: 1 }
                    }
                }
            ])
            : [];
        const unreadCountByConversation = new Map(
            unreadCounts.map(({ _id, unreadCount }) => [_id.toString(), unreadCount])
        );

        res.status(200).json({
            success: true,
            message: 'Conversations retrieved successfully.',
            data: conversations.map((conversation) => ({
                ...conversation.toObject(),
                unreadCount: unreadCountByConversation.get(conversation._id.toString()) || 0
            }))
        });
    } catch (error) {
        console.error('Get conversations error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to retrieve conversations.'
        });
    }
};

// Get messages for a conversation
const getMessages = async (req, res) => {
    try {
        const { conversationId } = req.params;
        const userId = req.user._id;
        const { page = 1, limit = 50 } = req.query;
        const pageNumber = Number(page);
        const pageLimit = Number(limit);

        if (!isValidId(conversationId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid conversation ID.'
            });
        }

        if (!Number.isInteger(pageNumber) || pageNumber < 1 ||
            !Number.isInteger(pageLimit) || pageLimit < 1 || pageLimit > 100) {
            return res.status(400).json({
                success: false,
                message: 'Invalid page or message limit.'
            });
        }

        const conversation = await Conversation.findOne({
            _id: conversationId,
            participants: userId,
            deletedBy: { $ne: userId }
        });

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found'
            });
        }

        const unreadMessages = await Message.find({
            conversation: conversationId,
            sender: { $ne: userId },
            readBy: { $ne: userId }
        }).select('_id').lean();

        if (unreadMessages.length) {
            const updateResult = await Message.updateMany(
                { _id: { $in: unreadMessages.map(({ _id }) => _id) } },
                { $addToSet: { readBy: userId } }
            );
            if (updateResult.modifiedCount > 0) {
                emitToVisibleParticipants(req.app.get('io'), conversation, 'messages:read', {
                    conversationId: conversation._id.toString(),
                    readerId: userId.toString(),
                    messageIds: unreadMessages.map(({ _id }) => _id.toString())
                });
            }
        }

        const messages = await Message.find({ conversation: conversationId })
            .populate('sender', 'firstName lastName')
            .sort({ createdAt: -1 })
            .skip((pageNumber - 1) * pageLimit)
            .limit(pageLimit);

        res.status(200).json({
            success: true,
            message: 'Messages retrieved successfully.',
            data: messages.reverse()
        });
    } catch (error) {
        console.error('Get messages error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to retrieve messages.'
        });
    }
};

// Send a message
const sendMessage = async (req, res) => {
    try {
        const { conversationId, content, recipientId, listingId, listingType } = req.body || {};
        const senderId = req.user._id;
        const messageContent = validateMessageContent(content);

        if (!messageContent) {
            return res.status(400).json({
                success: false,
                message: 'Message content must contain 1 to 2000 characters.'
            });
        }

        let conversation;

        if (conversationId) {
            if (!isValidId(conversationId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid conversation ID.'
                });
            }

            conversation = await Conversation.findOne({
                _id: conversationId,
                participants: senderId
            });

            if (!conversation) {
                return res.status(404).json({
                    success: false,
                    message: 'Conversation not found'
                });
            }

            if (conversation.deletedBy.some((id) => id.equals(senderId))) {
                conversation.deletedBy.pull(senderId);
            }
        } else {
            if (!isValidId(recipientId) || recipientId.toString() === senderId.toString()) {
                return res.status(400).json({
                    success: false,
                    message: 'A valid recipient is required for a new conversation.'
                });
            }

            if (!await User.exists({ _id: recipientId })) {
                return res.status(404).json({
                    success: false,
                    message: 'Recipient not found.'
                });
            }

            conversation = await Conversation.findOne({
                participants: { $all: [senderId, recipientId], $size: 2 }
            });

            if (!conversation) {
                conversation = await Conversation.create({
                    participants: [senderId, recipientId],
                    listing: listingId || null,
                    listingType: listingType || null
                });
            } else {
                conversation.deletedBy.pull(senderId);
            }
        }

        const message = await Message.create({
            conversation: conversation._id,
            sender: senderId,
            content: messageContent,
            readBy: [senderId]
        });

        // Update conversation
        conversation.lastMessage = message._id;
        conversation.lastMessageAt = new Date();
        await conversation.save();

        const populatedMessage = await Message.findById(message._id)
            .populate('sender', 'firstName lastName');
        const io = req.app.get('io');
        const socketMessage = {
            ...populatedMessage.toObject(),
            conversationId: conversation._id.toString()
        };
        emitToVisibleParticipants(io, conversation, 'message:new', socketMessage);
        emitToVisibleParticipants(io, conversation, 'message:notification', {
            conversationId: conversation._id.toString(),
            message: socketMessage
        });

        res.status(201).json({
            success: true,
            message: 'Message sent successfully.',
            data: {
                message: populatedMessage,
                conversationId: conversation._id
            }
        });
    } catch (error) {
        console.error('Send message error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to send the message.'
        });
    }
};

// Get or create conversation
const getOrCreateConversation = async (req, res) => {
    try {
        const { recipientId, listingId, listingType } = req.body || {};
        const userId = req.user._id;

        if (!isValidId(recipientId) || recipientId.toString() === userId.toString()) {
            return res.status(400).json({
                success: false,
                message: 'A valid recipient is required.'
            });
        }

        if (!await User.exists({ _id: recipientId })) {
            return res.status(404).json({
                success: false,
                message: 'Recipient not found.'
            });
        }

        let conversation = await Conversation.findOne({
            participants: { $all: [userId, recipientId], $size: 2 }
        }).populate('participants', 'firstName lastName');

        if (!conversation) {
            conversation = await Conversation.create({
                participants: [userId, recipientId],
                listing: listingId || null,
                listingType: listingType || null
            });
            conversation = await Conversation.findById(conversation._id)
                .populate('participants', 'firstName lastName');
        } else if (conversation.deletedBy.some((id) => id.equals(userId))) {
            conversation.deletedBy.pull(userId);
            await conversation.save();
        }

        res.status(200).json({
            success: true,
            message: 'Conversation retrieved successfully.',
            data: conversation
        });
    } catch (error) {
        console.error('Get or create conversation error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to retrieve the conversation.'
        });
    }
};

// Get unread message count
const getUnreadCount = async (req, res) => {
    try {
        const userId = req.user._id;

        const conversations = await Conversation.find({
            participants: userId,
            deletedBy: { $ne: userId }
        });
        const conversationIds = conversations.map(c => c._id);

        const unreadCount = await Message.countDocuments({
            conversation: { $in: conversationIds },
            sender: { $ne: userId },
            readBy: { $ne: userId }
        });

        res.status(200).json({
            success: true,
            message: 'Unread message count retrieved successfully.',
            data: { unreadCount }
        });
    } catch (error) {
        console.error('Get unread count error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to retrieve unread message count.'
        });
    }
};

const updateMessage = async (req, res) => {
    try {
        const { messageId } = req.params;
        const userId = req.user._id;
        const content = validateMessageContent(req.body?.content);

        if (!isValidId(messageId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid message ID.'
            });
        }

        if (!content) {
            return res.status(400).json({
                success: false,
                message: 'Message content must contain 1 to 2000 characters.'
            });
        }

        const existingMessage = await Message.findOne({
            _id: messageId,
            sender: userId
        });

        const conversation = existingMessage && await Conversation.findOne({
            _id: existingMessage.conversation,
            participants: userId,
            deletedBy: { $ne: userId }
        });

        if (!existingMessage || !conversation) {
            return res.status(404).json({
                success: false,
                message: 'Message not found.'
            });
        }

        existingMessage.content = content;
        await existingMessage.save();

        const updatedMessage = await Message.findById(existingMessage._id)
            .populate('sender', 'firstName lastName');

        const io = req.app.get('io');
        emitToVisibleParticipants(io, conversation, 'message:updated', {
            ...updatedMessage.toObject(),
            conversationId: conversation._id.toString()
        });

        res.status(200).json({
            success: true,
            message: 'Message updated successfully.',
            data: updatedMessage
        });
    } catch (error) {
        console.error('Update message error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to update the message.'
        });
    }
};

const deleteMessage = async (req, res) => {
    try {
        const { messageId } = req.params;
        const userId = req.user._id;

        if (!isValidId(messageId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid message ID.'
            });
        }

        const message = await Message.findOne({
            _id: messageId,
            sender: userId
        });

        if (!message) {
            return res.status(404).json({
                success: false,
                message: 'Message not found.'
            });
        }

        const conversation = await Conversation.findOne({
            _id: message.conversation,
            participants: userId,
            deletedBy: { $ne: userId }
        });

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Message not found.'
            });
        }

        await Message.deleteOne({ _id: message._id });

        const latestMessage = await Message.findOne({ conversation: conversation._id })
            .sort({ createdAt: -1 })
            .populate('sender', 'firstName lastName');

        if (conversation.lastMessage?.equals(message._id)) {
            await Conversation.updateOne(
                { _id: conversation._id, lastMessage: message._id },
                latestMessage
                    ? {
                        $set: {
                            lastMessage: latestMessage._id,
                            lastMessageAt: latestMessage.createdAt
                        }
                    }
                    : {
                        $unset: { lastMessage: 1 },
                        $set: { lastMessageAt: null }
                    }
            );
        }

        const io = req.app.get('io');
        const deletedMessagePayload = {
            conversationId: conversation._id,
            messageId: message._id,
            lastMessage: latestMessage
        };
        emitToVisibleParticipants(io, conversation, 'message:deleted', deletedMessagePayload);

        res.status(200).json({
            success: true,
            message: 'Message deleted successfully.',
            data: {
                messageId: message._id,
                lastMessage: latestMessage
            }
        });
    } catch (error) {
        console.error('Delete message error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to delete the message.'
        });
    }
};

const deleteConversation = async (req, res) => {
    try {
        const { conversationId } = req.params;
        const userId = req.user._id;

        if (!isValidId(conversationId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid conversation ID.'
            });
        }

        const conversation = await Conversation.findOneAndUpdate(
            { _id: conversationId, participants: userId },
            { $addToSet: { deletedBy: userId } },
            { new: true }
        ).select('_id');

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found.'
            });
        }

        req.app.get('io').in(userId.toString())
            .socketsLeave(`conversation:${conversationId}`);

        res.status(200).json({
            success: true,
            message: 'Conversation deleted successfully.',
            data: { conversationId: conversation._id }
        });
    } catch (error) {
        console.error('Delete conversation error:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to delete the conversation.'
        });
    }
};

module.exports = {
    getConversations,
    getMessages,
    sendMessage,
    getOrCreateConversation,
    getUnreadCount,
    updateMessage,
    deleteMessage,
    deleteConversation
};