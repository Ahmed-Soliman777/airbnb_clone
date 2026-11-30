import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { useMessagesSocket } from "@/components/Messages/MessageSocketContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { MessageCircle, Send, ArrowLeft, MoreHorizontal, MoreVertical, Pencil, Trash2 } from "lucide-react";
import {
    fetchMessages,
    sendMessage as sendMessageAction,
    updateMessage as updateMessageAction,
    deleteMessage as deleteMessageAction,
    deleteConversation as deleteConversationAction,
    getOrCreateConversation,
    setSelectedConversation,
    updateConversationLastMessage,
    updateMessageContent,
    removeMessage,
    restoreMessage,
    removeConversation,
    restoreConversation,
    clearMessages
} from "../store/Slices/messagesSlice";

const MessagesPage = () => {
    const [searchParams] = useSearchParams();
    const dispatch = useDispatch();
    const socket = useMessagesSocket();
    const [newMessage, setNewMessage] = useState("");
    const [typingUser, setTypingUser] = useState(null);
    const [editingMessageId, setEditingMessageId] = useState(null);
    const [editedContent, setEditedContent] = useState("");
    const messagesEndRef = useRef(null);
    const typingTimeoutRef = useRef(null);
    const selectedConversationRef = useRef(null);

    // Redux state
    const {
        conversations,
        messages,
        selectedConversation,
        loading,
        messagesLoading,
        sendingMessage
    } = useSelector((state) => state.messages);
    const user = useSelector((state) => state.auth.user);
    const currentUserId = user?._id?.toString() || user?.id?.toString() || null;

    useEffect(() => {
        selectedConversationRef.current = selectedConversation?._id;
    }, [selectedConversation]);

    // Keep page-specific typing listeners attached to the shared socket.
    useEffect(() => {
        if (!socket) return undefined;

        const handleTypingStart = ({ userId }) => {
            setTypingUser(userId);
        };
        const handleTypingStop = () => {
            setTypingUser(null);
        };
        const handleMessageUpdated = (message) => {
            dispatch(updateMessageContent({
                messageId: message._id,
                content: message.content
            }));
            dispatch(updateConversationLastMessage({
                conversationId: message.conversationId,
                message
            }));
        };
        const handleMessageDeleted = (data) => {
            dispatch(removeMessage(data.messageId));
            dispatch(updateConversationLastMessage({
                conversationId: data.conversationId,
                message: data.lastMessage
            }));
        };

        socket.on("typing:start", handleTypingStart);
        socket.on("typing:stop", handleTypingStop);
        socket.on("message:updated", handleMessageUpdated);
        socket.on("message:deleted", handleMessageDeleted);

        return () => {
            socket.off("typing:start", handleTypingStart);
            socket.off("typing:stop", handleTypingStop);
            socket.off("message:updated", handleMessageUpdated);
            socket.off("message:deleted", handleMessageDeleted);
        };
    }, [dispatch, socket]);


    // Handle URL params for starting a conversation
    useEffect(() => {
        const recipientId = searchParams.get("recipientId");
        if (recipientId) {
            dispatch(getOrCreateConversation(recipientId))
                .unwrap()
                .then((conversation) => dispatch(fetchMessages(conversation._id)))
                .catch((error) => toast.error(error || "Failed to open conversation."));
        }
    }, [searchParams, dispatch]);

    useEffect(() => () => {
        dispatch(clearMessages());
    }, [dispatch]);

    // Scroll to bottom when messages change
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    // Join conversation room when selected
    useEffect(() => {
        const conversationId = selectedConversation?._id;
        if (socket && conversationId) {
            socket.emit("conversation:join", conversationId);
            return () => {
                socket.emit("conversation:leave", conversationId);
            };
        }
    }, [socket, selectedConversation?._id]);

    const selectConversation = (conversation) => {
        dispatch(setSelectedConversation(conversation));
        dispatch(fetchMessages(conversation._id));
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!newMessage.trim() || !selectedConversation) return;

        const messageContent = newMessage.trim();

        try {
            const result = await dispatch(sendMessageAction({
                conversationId: selectedConversation._id,
                content: messageContent
            })).unwrap();

            setNewMessage("");
            dispatch(updateConversationLastMessage({
                conversationId: selectedConversation._id,
                message: result.message
            }));
        } catch (error) {
            toast.error(error || "Failed to send message.");
        }
    };

    const handleEditMessage = async (message) => {
        const content = editedContent.trim();
        if (!content || content === message.content || !selectedConversation) return;

        const previousContent = message.content;
        const conversationId = selectedConversation._id;
        const isLastMessage = selectedConversation.lastMessage?._id === message._id;
        dispatch(updateMessageContent({ messageId: message._id, content }));
        if (isLastMessage) {
            dispatch(updateConversationLastMessage({
                conversationId,
                message: { ...selectedConversation.lastMessage, content }
            }));
        }
        setEditingMessageId(null);

        try {
            const updatedMessage = await dispatch(updateMessageAction({
                messageId: message._id,
                content
            })).unwrap();
            if (isLastMessage) {
                dispatch(updateConversationLastMessage({
                    conversationId,
                    message: updatedMessage
                }));
            }
        } catch (error) {
            dispatch(updateMessageContent({
                messageId: message._id,
                content: previousContent
            }));
            if (isLastMessage) {
                dispatch(updateConversationLastMessage({
                    conversationId,
                    message: { ...selectedConversation.lastMessage, content: previousContent }
                }));
            }
            toast.error(error || "Failed to update message.");
        }
    };

    const handleDeleteMessage = async (message, index) => {
        if (!selectedConversation) return;

        const conversationId = selectedConversation._id;
        const previousLastMessage = selectedConversation.lastMessage;
        const isLastMessage = previousLastMessage?._id === message._id;
        const previousMessage = messages
            .slice(0, index)
            .reverse()
            .map((item) => item.message || item)[0] || null;

        dispatch(removeMessage(message._id));
        if (isLastMessage) {
            dispatch(updateConversationLastMessage({
                conversationId,
                message: previousMessage
            }));
        }

        try {
            const result = await dispatch(deleteMessageAction(message._id)).unwrap();
            if (isLastMessage) {
                dispatch(updateConversationLastMessage({
                    conversationId,
                    message: result.lastMessage
                }));
            }
        } catch (error) {
            if (selectedConversationRef.current === conversationId) {
                dispatch(restoreMessage({ message, index }));
            }
            if (isLastMessage) {
                dispatch(updateConversationLastMessage({
                    conversationId,
                    message: previousLastMessage
                }));
            }
            toast.error(error || "Failed to delete message.");
        }
    };

    const handleDeleteConversation = async () => {
        if (!selectedConversation) return;

        const conversation = selectedConversation;
        const previousMessages = messages;
        dispatch(removeConversation(conversation._id));

        try {
            await dispatch(deleteConversationAction(conversation._id)).unwrap();
        } catch (error) {
            dispatch(restoreConversation({ conversation, messages: previousMessages }));
            if (!selectedConversationRef.current) {
                dispatch(setSelectedConversation(conversation));
            }
            toast.error(error || "Failed to delete conversation.");
        }
    };

    const handleTyping = () => {
        if (!socket || !selectedConversation) return;

        socket.emit("typing:start", { conversationId: selectedConversation._id });

        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }

        typingTimeoutRef.current = setTimeout(() => {
            socket.emit("typing:stop", { conversationId: selectedConversation._id });
        }, 1000);
    };

    const getOtherParticipant = (conversation) => {
        return conversation.participants.find((participant) =>
            (participant?._id || participant)?.toString() !== currentUserId
        );
    };

    const formatTime = (date) => {
        const d = new Date(date);
        if (isNaN(d)) return "";
        return d.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
        });
    };

    if (loading) {
        return (
            <div className="container mx-auto max-w-6xl px-2 py-4 sm:px-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-0 h-[calc(100dvh-8rem)] min-h-[480px] max-h-[800px] bg-card rounded-lg border overflow-hidden shadow-lg">
                    <div className="space-y-2 p-4">
                        {[...Array(5)].map((_, i) => (
                            <Skeleton key={i} className="h-16 w-full" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="container mx-auto max-w-6xl px-2 py-4 sm:px-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-0 h-[calc(100dvh-8rem)] min-h-[480px] max-h-[800px] bg-card rounded-lg border overflow-hidden shadow-lg">
                {/* Conversations List */}
                <div
                    className={`min-h-0 flex-col border-r ${selectedConversation ? "hidden md:flex" : "flex"}`}
                >
                    <div className="p-3 border-b border-[#ff385c]/20 bg-[#ff385c]/5">
                        <h2 className="text-base font-semibold flex items-center gap-2">
                            <MessageCircle className="w-5 h-5" />
                            Messages
                        </h2>
                    </div>
                    <ScrollArea className="flex-1 min-h-0">
                        {conversations.length === 0 ? (
                            <div className="p-4 text-center text-muted-foreground">
                                <MessageCircle className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                <p>No conversations yet</p>
                            </div>
                        ) : (
                            conversations.map((conversation) => {
                                const other = getOtherParticipant(conversation);
                                return (
                                    <button
                                        key={conversation._id}
                                        onClick={() => selectConversation(conversation)}
                                        className={`w-full p-3 text-left hover:bg-accent transition-colors border-b ${selectedConversation?._id === conversation._id
                                            ? "bg-[#ff385c]/10"
                                            : ""
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <Avatar className="h-9 w-9">
                                                <AvatarFallback className="text-xs font-semibold">
                                                    {other?.firstName?.[0]}
                                                    {other?.lastName?.[0]}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-semibold text-sm truncate">
                                                    {other?.firstName} {other?.lastName}
                                                </p>
                                                <p className="text-xs text-muted-foreground truncate">
                                                    {conversation.lastMessage?.content || "No messages"}
                                                </p>
                                            </div>
                                            {conversation.unreadCount > 0 && (
                                                <span
                                                    aria-label={`${conversation.unreadCount} unread messages`}
                                                    className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#ff385c] px-1.5 py-0.5 text-xs font-semibold text-white"
                                                >
                                                    {conversation.unreadCount}
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </ScrollArea>
                </div>

                {/* Messages Area */}
                <div
                    className={`min-h-0 flex-col md:col-span-2 ${selectedConversation ? "flex" : "hidden md:flex"}`}
                >
                    {selectedConversation ? (
                        <>
                            {/* Chat Header */}
                            <div className="p-3 border-b border-[#ff385c]/20 flex items-center gap-3 bg-[#ff385c]/5">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="md:hidden"
                                    onClick={() => dispatch(setSelectedConversation(null))}
                                >
                                    <ArrowLeft className="w-5 h-5" />
                                </Button>
                                <Avatar className="h-10 w-10">
                                    <AvatarFallback className="text-sm font-semibold">
                                        {getOtherParticipant(selectedConversation)?.firstName?.[0]}
                                        {getOtherParticipant(selectedConversation)?.lastName?.[0]}
                                    </AvatarFallback>
                                </Avatar>
                                <div>
                                    <p className="font-semibold text-base">
                                        {getOtherParticipant(selectedConversation)?.firstName}{" "}
                                        {getOtherParticipant(selectedConversation)?.lastName}
                                    </p>
                                    {typingUser && (
                                        <p className="text-sm text-muted-foreground">Typing...</p>
                                    )}
                                </div>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="ml-auto"
                                            aria-label="Conversation options"
                                        >
                                            <MoreVertical className="w-5 h-5" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={handleDeleteConversation}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                            Delete conversation
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            {/* Messages */}
                            <ScrollArea className="flex-1 min-h-0 p-3 sm:p-4">
                                {messagesLoading ? (
                                    <div className="space-y-4">
                                        {[...Array(5)].map((_, i) => (
                                            <Skeleton
                                                key={i}
                                                className={`h-12 w-48 ${i % 2 === 0 ? "" : "ml-auto"
                                                    }`}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {messages.map((item, id) => {
                                            const message = item.message || item;
                                            const isOwn = message?.sender?._id === currentUserId;
                                            return (
                                                <div
                                                    key={message._id || id}
                                                    className={`group flex items-start gap-1 ${isOwn ? "justify-end" : "justify-start"}`}
                                                >
                                                    {isOwn && (
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon-sm"
                                                                    aria-label="Message options"
                                                                    className="mt-1 shrink-0 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                                                                >
                                                                    <MoreHorizontal className="w-4 h-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuItem
                                                                    onSelect={() => {
                                                                        setEditingMessageId(message._id);
                                                                        setEditedContent(message.content);
                                                                    }}
                                                                >
                                                                    <Pencil className="w-4 h-4" />
                                                                    Edit message
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    variant="destructive"
                                                                    onSelect={() => handleDeleteMessage(message, id)}
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                    Delete message
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    )}
                                                    {editingMessageId === message._id ? (
                                                        <div className="w-full max-w-[85%] space-y-2 rounded-lg bg-[#ff385c] p-3 text-white sm:max-w-[70%]">
                                                            <Input
                                                                value={editedContent}
                                                                onChange={(event) => setEditedContent(event.target.value)}
                                                                aria-label="Edit message"
                                                                autoFocus
                                                                maxLength={2000}
                                                                className="border-white/40 bg-white text-foreground"
                                                            />
                                                            <div className="flex justify-end gap-2">
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="text-white hover:bg-white/20 hover:text-white"
                                                                    onClick={() => setEditingMessageId(null)}
                                                                >
                                                                    Cancel
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    className="bg-white text-[#ff385c] hover:bg-white/90"
                                                                    disabled={!editedContent.trim() || editedContent.trim() === message.content}
                                                                    onClick={() => handleEditMessage(message)}
                                                                >
                                                                    Edit
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div
                                                            className={`max-w-[85%] min-w-0 break-words [overflow-wrap:anywhere] rounded-lg px-3 py-2 sm:max-w-[70%] sm:px-4 ${isOwn
                                                                ? "bg-[#ff385c] text-white"
                                                                : "bg-[#ff385c]/10 text-foreground"
                                                                }`}
                                                        >
                                                            <p>{message.content}</p>
                                                            <p
                                                                className={`text-xs mt-1 ${isOwn
                                                                    ? "text-white/80"
                                                                    : "text-muted-foreground"
                                                                    }`}
                                                            >
                                                                {message.createdAt ? formatTime(message.createdAt) : ""}
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}

                                        <div ref={messagesEndRef} />
                                    </div>
                                )}
                            </ScrollArea>

                            {/* Message Input */}
                            <form onSubmit={handleSendMessage} className="border-t bg-muted/30 p-3 sm:p-4">
                                <div className="flex min-w-0 items-center gap-2">
                                    <Input
                                        value={newMessage}
                                        onChange={(e) => {
                                            setNewMessage(e.target.value);
                                            handleTyping();
                                        }}
                                        placeholder="Type a message..."
                                        aria-label="Type a message"
                                        className="h-11 min-w-0 flex-1 text-base"
                                        autoComplete="off"
                                    />
                                    <Button
                                        type="submit"
                                        disabled={!newMessage.trim() || sendingMessage}
                                        size="lg"
                                        aria-label="Send message"
                                        className="h-11 shrink-0 bg-[#ff385c] px-3 text-white hover:bg-[#e61e4d] sm:px-6"
                                    >
                                        <Send className="w-5 h-5 sm:mr-2" />
                                        <span className="hidden sm:inline">Send</span>
                                    </Button>
                                </div>
                            </form>
                        </>
                    ) : (
                        <div className="flex-1 flex items-center justify-center text-muted-foreground">
                            <div className="text-center">
                                <MessageCircle className="w-16 h-16 mx-auto mb-4 opacity-50" />
                                <p className="text-lg">Select a conversation to start messaging</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default MessagesPage;