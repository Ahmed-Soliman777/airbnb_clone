import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
// import { getCookie } from "@/utils/cookies";

const API_URL = "http://localhost:3000/api";

// Fetch all conversations
export const fetchConversations = createAsyncThunk(
    "messages/fetchConversations",
    async (_, { rejectWithValue }) => {
        try {
            const response = await axios.get(`${API_URL}/messages/conversations`, {
                withCredentials: true,
            });
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to fetch conversations");
        }
    }
);

// Fetch messages for a conversation
export const fetchMessages = createAsyncThunk(
    "messages/fetchMessages",
    async (conversationId, { rejectWithValue }) => {
        try {
            const response = await axios.get(
                `${API_URL}/messages/conversations/${conversationId}`,
                { withCredentials: true }
            );
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to fetch messages");
        }
    }
);

// Send a message
export const sendMessage = createAsyncThunk(
    "messages/sendMessage",
    async ({ conversationId, content }, { rejectWithValue }) => {
        try {
            const response = await axios.post(
                `${API_URL}/messages/send`,
                { conversationId, content },
                { withCredentials: true }
            );
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to send message");
        }
    }
);

export const updateMessage = createAsyncThunk(
    "messages/updateMessage",
    async ({ messageId, content }, { rejectWithValue }) => {
        try {
            const response = await axios.put(
                `${API_URL}/messages/${messageId}`,
                { content },
                { withCredentials: true }
            );
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to update message");
        }
    }
);

export const deleteMessage = createAsyncThunk(
    "messages/deleteMessage",
    async (messageId, { rejectWithValue }) => {
        try {
            const response = await axios.delete(
                `${API_URL}/messages/${messageId}`,
                { withCredentials: true }
            );
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to delete message");
        }
    }
);

export const deleteConversation = createAsyncThunk(
    "messages/deleteConversation",
    async (conversationId, { rejectWithValue }) => {
        try {
            const response = await axios.delete(
                `${API_URL}/messages/conversations/${conversationId}`,
                { withCredentials: true }
            );
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to delete conversation");
        }
    }
);

// Get or create conversation
export const getOrCreateConversation = createAsyncThunk(
    "messages/getOrCreateConversation",
    async (recipientId, { rejectWithValue }) => {
        try {
            const response = await axios.post(
                `${API_URL}/messages/conversations`,
                { recipientId },
                { withCredentials: true },
            );
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to create conversation");
        }
    }
);

// Get unread count
export const fetchUnreadCount = createAsyncThunk(
    "messages/fetchUnreadCount",
    async (_, { rejectWithValue }) => {
        try {
            const response = await axios.get(`${API_URL}/messages/unread-count`, {
                withCredentials: true
            });
            return response.data.data;
        } catch (error) {
            return rejectWithValue(error.response?.data?.message || "Failed to fetch unread count");
        }
    }
);

const initialState = {
    conversations: [],
    messages: [],
    selectedConversation: null,
    unreadCount: 0,
    receivedMessageIds: [],
    readMessageIds: [],
    messageEventVersion: 0,
    conversationFetchRequestId: null,
    conversationFetchVersion: 0,
    loading: false,
    messagesLoading: false,
    sendingMessage: false,
    error: null
};

const getTotalUnreadCount = (conversations) =>
    conversations.reduce((total, conversation) => total + (conversation.unreadCount || 0), 0);

const getMessageId = (message) => (message?.message || message)?._id;

const messagesSlice = createSlice({
    name: "messages",
    initialState,
    reducers: {
        setSelectedConversation: (state, action) => {
            if (state.selectedConversation?._id !== action.payload?._id) {
                state.messages = [];
            }
            state.selectedConversation = action.payload;
        },
        addMessage: (state, action) => {
            if (!state.messages.some((message) => getMessageId(message) === action.payload._id)) {
                state.messages.push(action.payload);
            }
        },
        receiveMessage: (state, action) => {
            const { message, selectedConversationId, readerId } = action.payload;
            const conversationId = message.conversationId || message.conversation;
            const alreadyReceived = state.receivedMessageIds.includes(message._id);
            const alreadyRead = state.readMessageIds.includes(message._id) ||
                (readerId && (message.readBy || []).some((id) => id.toString() === readerId.toString()));
            const senderId = message.sender?._id || message.sender;
            const isOwnMessage = readerId && senderId?.toString() === readerId.toString();
            if (!alreadyReceived) {
                state.messageEventVersion += 1;
                state.receivedMessageIds.push(message._id);
                if (state.receivedMessageIds.length > 500) {
                    state.receivedMessageIds.shift();
                }
            }

            let conversation = state.conversations.find((item) => item._id === conversationId);
            if (!conversation && conversationId && readerId && !isOwnMessage) {
                conversation = {
                    _id: conversationId,
                    participants: [
                        { _id: readerId },
                        ...(message.sender ? [message.sender] : [])
                    ],
                    lastMessage: message,
                    lastMessageAt: message.createdAt || new Date().toISOString(),
                    unreadCount: 0
                };
                state.conversations.unshift(conversation);
            }

            if (conversation) {
                conversation.lastMessage = message;
                conversation.lastMessageAt = message.createdAt || new Date().toISOString();
                if (!alreadyReceived && !alreadyRead && !isOwnMessage &&
                    selectedConversationId !== conversationId) {
                    conversation.unreadCount = (conversation.unreadCount || 0) + 1;
                }
                if (selectedConversationId === conversationId) {
                    conversation.unreadCount = 0;
                }
            }
            if (state.selectedConversation?._id === conversationId) {
                state.selectedConversation.lastMessage = message;
                state.selectedConversation.lastMessageAt =
                    message.createdAt || new Date().toISOString();
            }

            if (selectedConversationId === conversationId) {
                if (!state.messages.some((item) => getMessageId(item) === message._id)) {
                    state.messages.push({
                        ...message,
                        readBy: readerId
                            ? [...new Set([...(message.readBy || []).map(String), readerId])]
                            : message.readBy
                    });
                }
            }
            state.unreadCount = getTotalUnreadCount(state.conversations);
        },
        markMessagesRead: (state, action) => {
            const { conversationId, readerId, messageIds, currentUserId } = action.payload;
            const messageIdSet = new Set(messageIds);
            const newlyReadIds = messageIds.filter((messageId) =>
                !state.readMessageIds.includes(messageId)
            );
            if (newlyReadIds.length) state.messageEventVersion += 1;
            if (currentUserId === readerId) {
                messageIds.forEach((messageId) => {
                    if (!state.readMessageIds.includes(messageId)) {
                        state.readMessageIds.push(messageId);
                    }
                });
                if (state.readMessageIds.length > 500) {
                    state.readMessageIds = state.readMessageIds.slice(-500);
                }
            }
            state.messages.forEach((item) => {
                const message = item.message || item;
                if (messageIdSet.has(message._id)) {
                    message.readBy = [...new Set([...(message.readBy || []).map(String), readerId])];
                }
            });
            if (currentUserId === readerId) {
                const conversation = state.conversations.find((item) => item._id === conversationId);
                if (conversation) conversation.unreadCount = 0;
            }
            state.unreadCount = getTotalUnreadCount(state.conversations);
        },
        updateConversationLastMessage: (state, action) => {
            const { conversationId, message } = action.payload;
            const lastMessageAt = message?.createdAt || (message ? new Date().toISOString() : null);
            state.conversations = state.conversations.map((conv) =>
                conv._id === conversationId
                    ? {
                        ...conv,
                        lastMessage: message,
                        lastMessageAt
                    }
                    : conv
            );
            if (state.selectedConversation?._id === conversationId) {
                state.selectedConversation = {
                    ...state.selectedConversation,
                    lastMessage: message,
                    lastMessageAt
                };
            }
        },
        updateMessageContent: (state, action) => {
            const { messageId, content } = action.payload;
            const item = state.messages.find((entry) =>
                (entry.message || entry)._id === messageId
            );
            if (item) {
                if (item.message) item.message.content = content;
                else item.content = content;
            }
        },
        removeMessage: (state, action) => {
            state.messages = state.messages.filter((entry) =>
                (entry.message || entry)._id !== action.payload
            );
        },
        restoreMessage: (state, action) => {
            const { message, index } = action.payload;
            const messageId = (message.message || message)._id;
            if (state.messages.some((entry) => (entry.message || entry)._id === messageId)) return;
            state.messages.splice(index, 0, message);
        },
        removeConversation: (state, action) => {
            state.conversations = state.conversations.filter((conversation) =>
                conversation._id !== action.payload
            );
            state.unreadCount = getTotalUnreadCount(state.conversations);
            if (state.selectedConversation?._id === action.payload) {
                state.selectedConversation = null;
                state.messages = [];
            }
        },
        restoreConversation: (state, action) => {
            const { conversation, messages } = action.payload;
            if (!state.conversations.some((item) => item._id === conversation._id)) {
                state.conversations.unshift(conversation);
            }
            state.unreadCount = getTotalUnreadCount(state.conversations);
            if (!state.selectedConversation || state.selectedConversation._id === conversation._id) {
                state.messages = messages;
            }
        },
        clearMessages: (state) => {
            state.messages = [];
            state.selectedConversation = null;
        },
        resetMessages: () => initialState
    },
    extraReducers: (builder) => {
        builder
            // Fetch conversations
            .addCase(fetchConversations.pending, (state, action) => {
                state.loading = true;
                state.error = null;
                state.conversationFetchRequestId = action.meta.requestId;
                state.conversationFetchVersion = state.messageEventVersion;
            })
            .addCase(fetchConversations.fulfilled, (state, action) => {
                if (action.meta.requestId !== state.conversationFetchRequestId) return;
                state.loading = false;
                if (state.conversationFetchVersion !== state.messageEventVersion) return;
                state.conversations = action.payload;
                state.unreadCount = getTotalUnreadCount(state.conversations);
            })
            .addCase(fetchConversations.rejected, (state, action) => {
                if (action.meta.requestId !== state.conversationFetchRequestId) return;
                state.loading = false;
                state.error = action.payload;
            })
            // Fetch messages
            .addCase(fetchMessages.pending, (state) => {
                state.messagesLoading = true;
                state.error = null;
            })
            .addCase(fetchMessages.fulfilled, (state, action) => {
                state.messagesLoading = false;
                if (state.selectedConversation?._id !== action.meta.arg) return;
                const fetchedMessageIds = new Set(action.payload.map(getMessageId));
                const receivedWhileLoading = state.messages.filter((message) =>
                    !fetchedMessageIds.has(getMessageId(message))
                );
                state.messages = [...action.payload, ...receivedWhileLoading]
                    .sort((left, right) =>
                        new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
                    );
                const conversation = state.conversations.find((item) =>
                    item._id === action.meta.arg
                );
                if (conversation) conversation.unreadCount = 0;
                state.unreadCount = getTotalUnreadCount(state.conversations);
            })
            .addCase(fetchMessages.rejected, (state, action) => {
                state.messagesLoading = false;
                state.error = action.payload;
            })
            // Send message
            .addCase(sendMessage.pending, (state) => {
                state.sendingMessage = true;
            })
            .addCase(sendMessage.fulfilled, (state, action) => {
                state.sendingMessage = false;
                if (!state.messages.some((message) =>
                    getMessageId(message) === action.payload.message._id
                )) {
                    state.messages.push(action.payload.message);
                }
            })
            .addCase(sendMessage.rejected, (state, action) => {
                state.sendingMessage = false;
                state.error = action.payload;
            })
            // Get or create conversation
            .addCase(getOrCreateConversation.fulfilled, (state, action) => {
                const index = state.conversations.findIndex((c) => c._id === action.payload._id);
                if (index === -1) {
                    state.conversations.unshift({ unreadCount: 0, ...action.payload });
                } else {
                    state.conversations[index] = {
                        ...state.conversations[index],
                        ...action.payload
                    };
                }
                if (state.selectedConversation?._id !== action.payload._id) {
                    state.messages = [];
                }
                state.selectedConversation = action.payload;
                state.unreadCount = getTotalUnreadCount(state.conversations);
            })
            // Fetch unread count
            .addCase(fetchUnreadCount.fulfilled, (state, action) => {
                state.unreadCount = action.payload.unreadCount;
            });
    }
});

export const {
    setSelectedConversation,
    addMessage,
    updateConversationLastMessage,
    receiveMessage,
    markMessagesRead,
    updateMessageContent,
    removeMessage,
    restoreMessage,
    removeConversation,
    restoreConversation,
    clearMessages,
    resetMessages
} = messagesSlice.actions;

export default messagesSlice.reducer;
