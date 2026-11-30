import { useEffect, useState } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { io } from "socket.io-client";
import { MessageSocketContext } from "./MessageSocketContext";
import {
  fetchConversations,
  markMessagesRead,
  receiveMessage,
  resetMessages,
} from "@/store/Slices/messagesSlice";

export default function MessageSocketProvider({ children }) {
  const dispatch = useDispatch();
  const store = useStore();
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const [socket, setSocket] = useState(null);
  const userId = user?._id?.toString() || user?.id?.toString();

  useEffect(() => {
    dispatch(resetMessages());

    if (!isAuthenticated) {
      setSocket(null);
      return undefined;
    }

    const messageSocket = io(
      import.meta.env.VITE_SOCKET_URL || "http://localhost:3000",
      { withCredentials: true }
    );
    let hasConnected = false;

    const handleConnect = () => {
      if (hasConnected) dispatch(fetchConversations());
      hasConnected = true;
    };

    const handleNewMessage = (message) => {
      const state = store.getState();
      const selectedConversationId =
        state.messages.selectedConversation?._id || null;
      const conversationId = message.conversationId || message.conversation;

      dispatch(
        receiveMessage({
          message,
          selectedConversationId,
          readerId: userId,
        })
      );

      if (selectedConversationId === conversationId) {
        messageSocket.emit("conversation:read", conversationId);
      }

      const conversationExists = state.messages.conversations.some(
        (conversation) => conversation._id === conversationId
      );
      if (!conversationExists || store.getState().messages.loading) {
        dispatch(fetchConversations());
      }
    };

    const handleMessagesRead = (payload) => {
      dispatch(markMessagesRead({ ...payload, currentUserId: userId }));
      if (store.getState().messages.loading) {
        dispatch(fetchConversations());
      }
    };

    messageSocket.on("connect", handleConnect);
    messageSocket.on("message:new", handleNewMessage);
    messageSocket.on("messages:read", handleMessagesRead);
    setSocket(messageSocket);
    dispatch(fetchConversations());

    return () => {
      messageSocket.off("connect", handleConnect);
      messageSocket.off("message:new", handleNewMessage);
      messageSocket.off("messages:read", handleMessagesRead);
      messageSocket.disconnect();
    };
  }, [dispatch, isAuthenticated, store, userId]);

  return (
    <MessageSocketContext.Provider value={socket}>
      {children}
    </MessageSocketContext.Provider>
  );
}
