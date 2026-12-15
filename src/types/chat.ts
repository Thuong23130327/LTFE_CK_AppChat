export interface WsRequest<T = unknown> {
    action: "onchat";
    data: {
        event: string;
        data?: T;
    };
}

export interface WsResponse<T = any> {
    status: "success" | "error";
    event: string;
    data?: T;
    mes?: string;
}

export interface LoginResponseData {
    RE_LOGIN_CODE: string;
}

export interface UserAuthInfo {
    username: string;
    reLoginCode?: string;
    isAuthenticated: boolean;
}

export interface ConversationItemType {
    id?: string;
    name: string;
    type: 0 | 1; // 0: Chat 1-1 (people), 1: Nhóm (room)
    actionTime: string;
    avatar?: string;
    lastMessage?: string;
    isOnline?: boolean;
    unreadCount?: number;
}

export interface RoomMemberType {
    id: number;
    name: string;
}

export interface ChatMessageType {
    id?: number | string;
    name: string;
    to: string;
    mes: string;
    createAt?: string;
    type: 0 | 1;
}

export interface PinnedMessageType {
    key: string;
    id?: number | string;
    name: string;
    mes: string;
    createAt?: string;
    pinnedAt: number;
    pinnedBy: string;
}

export const WS_EVENTS = {
    REGISTER: "REGISTER",
    LOGIN: "LOGIN",
    RE_LOGIN: "RE_LOGIN",
    LOGOUT: "LOGOUT",
    GET_USER_LIST: "GET_USER_LIST",
    CHECK_USER_EXIST: "CHECK_USER_EXIST",
    CHECK_USER_ONLINE: "CHECK_USER_ONLINE",
    CREATE_ROOM: "CREATE_ROOM",
    JOIN_ROOM: "JOIN_ROOM",
    GET_ROOM_CHAT_MES: "GET_ROOM_CHAT_MES",
    OUT_ROOM: "OUT_ROOM",
    GET_PEOPLE_CHAT_MES: "GET_PEOPLE_CHAT_MES",
    SEND_CHAT: "SEND_CHAT",
} as const;