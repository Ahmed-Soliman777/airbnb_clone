const express = require('express');
const router = express.Router();
const auth = require('../middleware/userMiddleware');
const {
    getConversations,
    getMessages,
    sendMessage,
    getOrCreateConversation,
    getUnreadCount,
    updateMessage,
    deleteMessage,
    deleteConversation
} = require('../controllers/message.controller');

// All routes require authentication
router.use(auth);

/**
 * @swagger
 * /messages/conversations:
 *   get:
 *     summary: Get the authenticated user's conversations and unread counts
 *     tags: [Messages]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Conversations, each including its unread message count
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       unreadCount:
 *                         type: integer
 *                         minimum: 0
 */
router.get('/conversations', getConversations);

// Get unread message count
router.get('/unread-count', getUnreadCount);

// Get or create conversation
router.post('/conversations', getOrCreateConversation);

/**
 * @swagger
 * /messages/conversations/{conversationId}:
 *   get:
 *     summary: Get a conversation's messages and mark them as read
 *     tags: [Messages]
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *     responses:
 *       200:
 *         description: Messages retrieved and read status synchronized to conversation participants
 *       404:
 *         description: Conversation not found or user is not a participant
 */
router.get('/conversations/:conversationId', getMessages);

// Delete a conversation from the authenticated user's inbox only
/**
 * @swagger
 * /messages/conversations/{conversationId}:
 *   delete:
 *     summary: Hide a conversation from the authenticated user's inbox
 *     tags: [Messages]
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Conversation hidden for the authenticated user
 *       404:
 *         description: Conversation not found or user is not a participant
 */
router.delete('/conversations/:conversationId', deleteConversation);

// Send a message
router.post('/send', sendMessage);

// Update or delete a message sent by the authenticated user
/**
 * @swagger
 * /messages/{messageId}:
 *   put:
 *     summary: Update a message sent by the authenticated user
 *     tags: [Messages]
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: messageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [content]
 *             properties:
 *               content:
 *                 type: string
 *                 maxLength: 2000
 *     responses:
 *       200:
 *         description: Message updated
 *       404:
 *         description: Message not found or user is not authorized
 *   delete:
 *     summary: Delete a message sent by the authenticated user
 *     tags: [Messages]
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: messageId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Message deleted
 *       404:
 *         description: Message not found or user is not authorized
 */
router.put('/:messageId', updateMessage);
router.delete('/:messageId', deleteMessage);

module.exports = router;
