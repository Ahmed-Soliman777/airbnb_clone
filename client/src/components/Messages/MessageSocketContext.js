import { createContext, useContext } from "react";

export const MessageSocketContext = createContext(null);

export const useMessagesSocket = () => useContext(MessageSocketContext);
