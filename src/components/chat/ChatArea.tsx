import React, { useEffect, useRef, useState } from 'react';
import './Chat.css';
import { ChatHeader } from './ChatHeader';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import { ChatPlaceholder } from './ChatPlaceholder';
import { ws } from '../../services/websocket';
import {
  WS_EVENTS,
  type ChatMessageType,
  type ConversationItemType,
  type WsResponse,
} from '../../types/chat';
import { useAppDispatch, useAppSelector } from '../../hooks/useAppRedux';
import {
  markConversationAsRead,
  setActiveRoomMembers,
  setRoomToLeave,
  upsertConversation,
} from '../../store/slices/chatSlice';
import { IoClose } from 'react-icons/io5';
import { FaUser, FaUsers } from 'react-icons/fa';

interface ChatAreaProps {
  activeConversation?: ConversationItemType | null;
  currentUsername?: string;
}

const parseMsgTimestamp = (createAt?: string, id?: any): number => {
  if (createAt) {
    const str = String(createAt).trim();
    if (str.includes(' ') || str.includes('T')) {
      let iso = str.replace(' ', 'T');
      const dmy = iso.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})T(.*)$/);
      if (dmy) {
        iso = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}T${dmy[4]}`;
      }
      const t = new Date(iso).getTime();
      if (!isNaN(t)) return t;
    }
    const hm = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (hm) {
      return (
        parseInt(hm[1], 10) * 3600 +
        parseInt(hm[2], 10) * 60 +
        (hm[3] ? parseInt(hm[3], 10) : 0)
      );
    }
  }
  if (typeof id === 'number') {
    return id;
  }
  return 0;
};

export const ChatArea: React.FC<ChatAreaProps> = ({
  activeConversation: propConversation,
  currentUsername = 'Tiểu Yến',
}) => {
  const dispatch = useAppDispatch();
  const reduxActiveConversation = useAppSelector((state) => state.chat.activeConversation);
  const activeConversation = propConversation !== undefined ? propConversation : reduxActiveConversation;

  const authUsername = useAppSelector((state) => state.auth.username);
  const activeUser = authUsername || currentUsername;
  const activeRoomMembers = useAppSelector((state) => state.chat.activeRoomMembers);

  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isInfoOpen, setIsInfoOpen] = useState<boolean>(false);
  const [initialUnreadCount, setInitialUnreadCount] = useState<number>(0);

  const pageRef = useRef<number>(1);
  pageRef.current = page;
  const hasMoreRef = useRef<boolean>(true);
  hasMoreRef.current = hasMore;
  const isLoadingMoreRef = useRef<boolean>(false);
  isLoadingMoreRef.current = isLoadingMore;

  const activeConversationRef = useRef<ConversationItemType | null>(activeConversation);
  activeConversationRef.current = activeConversation;
  const activeUserRef = useRef<string>(activeUser);
  activeUserRef.current = activeUser;

  const pendingOptimisticIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    pendingOptimisticIdsRef.current.clear();
    setIsInfoOpen(false);
    const unread = activeConversation?.unreadCount ?? 0;
    setInitialUnreadCount(unread);
    if (!activeConversation) {
      setMessages([]);
      setPage(1);
      setHasMore(true);
      setIsLoadingMore(false);
      return;
    }

    if (unread > 0) {
      dispatch(
        markConversationAsRead({
          type: activeConversation.type,
          name: activeConversation.name,
        })
      );
    }

    setMessages([]);
    setPage(1);
    setHasMore(true);
    setIsLoadingMore(false);

    if (activeConversation.type === 1) {
      ws.send(WS_EVENTS.GET_ROOM_CHAT_MES, {
        name: activeConversation.name,
        page: 1,
      });
    } else {
      ws.send(WS_EVENTS.GET_PEOPLE_CHAT_MES, {
        name: activeConversation.name,
        page: 1,
      });
    }
  }, [activeConversation?.name, activeConversation?.type]);

  const handleLoadMore = () => {
    if (!activeConversation || !hasMoreRef.current || isLoadingMoreRef.current) {
      return;
    }

    const nextPage = pageRef.current + 1;
    setIsLoadingMore(true);
    setPage(nextPage);

    if (activeConversation.type === 1) {
      ws.send(WS_EVENTS.GET_ROOM_CHAT_MES, {
        name: activeConversation.name,
        page: nextPage,
      });
    } else {
      ws.send(WS_EVENTS.GET_PEOPLE_CHAT_MES, {
        name: activeConversation.name,
        page: nextPage,
      });
    }
  };

  useEffect(() => {
    const handleWsMessage = (res: WsResponse) => {
      const currentConv = activeConversationRef.current;
      const currentUser = activeUserRef.current;
      if (!currentConv) return;

      if (
        res.event === WS_EVENTS.GET_ROOM_CHAT_MES ||
        res.event === WS_EVENTS.GET_PEOPLE_CHAT_MES
      ) {
        if (res.event === WS_EVENTS.GET_ROOM_CHAT_MES && currentConv.type !== 1) return;
        if (res.event === WS_EVENTS.GET_PEOPLE_CHAT_MES && currentConv.type !== 0) return;

        if (res.status === 'error') {
          setIsLoadingMore(false);
          setHasMore(false);
          return;
        }

        if (res.status === 'success') {
          console.log(`[WS] ${res.event} response:`, res);

          if (
            res.event === WS_EVENTS.GET_ROOM_CHAT_MES &&
            res.data?.name &&
            String(res.data.name).trim() !== currentConv.name.trim()
          ) {
            return;
          }

          // danh sách thành viên trong phòng chat
          if (res.event === WS_EVENTS.GET_ROOM_CHAT_MES && res.data) {
            const rawMembers = res.data.userList || res.data.users || res.data.members;
            if (Array.isArray(rawMembers)) {
              const normalizedMembers = rawMembers
                .map((m: any, idx: number) =>
                  typeof m === 'string'
                    ? { id: idx, name: m }
                    : { id: m.id ?? idx, name: m.name || m.user || '' }
                )
                .filter((m) => m.name);
              dispatch(setActiveRoomMembers(normalizedMembers));
            }
          }

          let rawList: any[] = [];
          if (Array.isArray(res.data)) {
            rawList = res.data;
          } else if (res.data && Array.isArray(res.data.chatData)) {
            rawList = res.data.chatData;
          } else if (res.data && Array.isArray(res.data.messages)) {
            rawList = res.data.messages;
          } else if (res.data && Array.isArray(res.data.data)) {
            rawList = res.data.data;
          }

          const currentPage = pageRef.current;
          setIsLoadingMore(false);

          if (rawList.length === 0) {
            setHasMore(false);
            return;
          }

          if (rawList.length < 50) {
            setHasMore(false);
          }

          let list: ChatMessageType[] = rawList.map((item: any, idx: number) => ({
            id: item.id ?? (currentPage > 1 ? `old-${currentPage}-${idx}` : idx),
            name: item.name || item.user || '',
            to: item.to || currentConv.name,
            mes: item.mes || item.message || '',
            createAt: item.createAt || item.time || '',
            type: currentConv.type,
          }));

          if (list.length > 1) {
            const tFirst = parseMsgTimestamp(list[0].createAt, list[0].id);
            const tLast = parseMsgTimestamp(list[list.length - 1].createAt, list[list.length - 1].id);
            if (tFirst > tLast) {
              list = list.reverse();
            }
          }

          if (currentPage === 1) {
            // trang 1
            const uniqueList: ChatMessageType[] = [];
            const seenKeys = new Set<string>();
            for (const item of list) {
              const key = item.id != null ? `id-${item.id}` : `${item.name}-${item.createAt}-${item.mes}`;
              if (!seenKeys.has(key)) {
                seenKeys.add(key);
                uniqueList.push(item);
              }
            }
            setMessages(uniqueList);
          } else {
            // trang>1
            setMessages((prev) => {
              const existingKeys = new Set<string>();
              for (const m of prev) {
                const key = m.id != null ? `id-${m.id}` : `${m.name}-${m.createAt}-${m.mes}`;
                existingKeys.add(key);
              }

              const olderUnique: ChatMessageType[] = [];
              for (const item of list) {
                const key = item.id != null ? `id-${item.id}` : `${item.name}-${item.createAt}-${item.mes}`;
                if (!existingKeys.has(key)) {
                  existingKeys.add(key);
                  olderUnique.push(item);
                }
              }

              if (olderUnique.length === 0) {
                setHasMore(false);
                return prev;
              }

              return [...olderUnique, ...prev];
            });
          }
        }
      }

      if (res.event === WS_EVENTS.SEND_CHAT && res.status === 'success' && res.data) {
        const incoming = res.data;

        const targetRoom = (incoming.to || incoming.room || incoming.roomName || '').trim();
        const sender = (incoming.name || incoming.user || incoming.from || '').trim();
        const receiver = (incoming.to || '').trim();
        const convName = currentConv.name.trim();
        const me = currentUser.trim();

        const isIncomingRoom =
          incoming.type === undefined ||
          incoming.type === 1 ||
          incoming.type === '1' ||
          incoming.type === 'room';
        const isIncomingPeople =
          incoming.type === undefined ||
          incoming.type === 0 ||
          incoming.type === '0' ||
          incoming.type === 'people';

        const isMatchRoom =
          currentConv.type === 1 && isIncomingRoom && targetRoom === convName;
        const isMatchPeople =
          currentConv.type === 0 &&
          isIncomingPeople &&
          ((sender === convName && receiver === me) ||
            (sender === me && receiver === convName));

        if (isMatchRoom || isMatchPeople) {
          const serverId =
            typeof incoming.id === 'number' && incoming.id > 0 ? incoming.id : undefined;
          const newMsg: ChatMessageType = {
            id: serverId,
            name: sender,
            to: receiver || currentConv.name,
            mes: incoming.mes || incoming.message || '',
            createAt:
              incoming.createAt ||
              incoming.time ||
              new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            type: currentConv.type,
          };

          // Chống trùng lặp tn khi nhận
          setMessages((prev) => {
            const sameIdIndex = newMsg.id != null
              ? prev.findIndex((m) => m.id != null && m.id === newMsg.id)
              : -1;
            if (sameIdIndex !== -1) {
              return prev;
            }

            if (sender === me) {
              const optimisticIndex = prev.findIndex(
                (m) =>
                  m.id != null &&
                  pendingOptimisticIdsRef.current.has(m.id) &&
                  m.mes === newMsg.mes
              );
              if (optimisticIndex !== -1) {
                const tempId = prev[optimisticIndex].id!;
                pendingOptimisticIdsRef.current.delete(tempId);
                const updated = [...prev];
                updated[optimisticIndex] = {
                  ...updated[optimisticIndex],
                  id: newMsg.id ?? tempId,
                  createAt: newMsg.createAt || updated[optimisticIndex].createAt,
                };
                return updated;
              }
            }

            if (incoming.createAt || incoming.time) {
              const isDuplicateExact = prev.some(
                (m) =>
                  m.name === newMsg.name &&
                  m.mes === newMsg.mes &&
                  m.createAt === newMsg.createAt
              );
              if (isDuplicateExact) return prev;
            }

            return [...prev, newMsg];
          });
        }
      }
    };

    ws.addMessageListener(handleWsMessage);
    return () => {
      ws.removeMessageListener(handleWsMessage);
    };
  }, [dispatch]);

  if (!activeConversation) {
    return <ChatPlaceholder />;
  }

  const handleSendMessage = (text: string) => {
    const now = new Date();
    const formattedLocalTime = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const tempId = Date.now();
    pendingOptimisticIdsRef.current.add(tempId);

    const newMessage: ChatMessageType = {
      id: tempId,
      name: activeUser,
      to: activeConversation.name,
      mes: text,
      createAt: formattedLocalTime,
      type: activeConversation.type,
    };

    setMessages((prev) => [...prev, newMessage]);
    setInitialUnreadCount(0);

    dispatch(
      upsertConversation({
        name: activeConversation.name,
        type: activeConversation.type,
        lastMessage: text,
        actionTime: formattedLocalTime,
        avatar: activeConversation.avatar,
        isOnline: activeConversation.isOnline,
      })
    );
  };

  return (
    <section className="chat-area">
      {/* ChatHeader */}
      <ChatHeader
        name={activeConversation.name}
        type={activeConversation.type}
        avatar={activeConversation.avatar}
        isOnline={activeConversation.isOnline}
        onLeaveRoom={() => dispatch(setRoomToLeave(activeConversation.name))}
        isInfoOpen={isInfoOpen}
        onToggleInfo={() => setIsInfoOpen((prev) => !prev)}
      />

      {/* MessageList */}
      <MessageList
        key={`${activeConversation.type}-${activeConversation.name}`}
        messages={messages}
        currentUsername={activeUser}
        onLoadMore={handleLoadMore}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        unreadCount={initialUnreadCount}
      />

      {/* ChatInput */}
      <ChatInput
        activeConversation={activeConversation}
        onSendMessage={handleSendMessage}
      />

      {/* thông tin đoạn chat & ds tv trong phòng chat */}
      {isInfoOpen && (
        <>
          <div
            className="chat-info-backdrop"
            onClick={() => setIsInfoOpen(false)}
          />
          <aside className="chat-info-drawer" aria-label="Thông tin đoạn chat">
            <div className="chat-info-header">
              <h4>Thông tin đoạn chat</h4>
              <button
                type="button"
                className="chat-info-close-btn"
                onClick={() => setIsInfoOpen(false)}
                aria-label="Đóng thông tin"
              >
                <IoClose />
              </button>
            </div>

            <div className="chat-info-profile">
              {activeConversation.avatar ? (
                <img
                  src={activeConversation.avatar}
                  alt={activeConversation.name}
                  className="chat-info-avatar"
                />
              ) : (
                <div className="chat-info-avatar-fallback">
                  {activeConversation.type === 1 ? <FaUsers /> : <FaUser />}
                </div>
              )}
              <div className="chat-info-name">{activeConversation.name}</div>
              <div className="chat-info-subtitle">
                {activeConversation.type === 1
                  ? `Nhóm chat • ${activeRoomMembers.length} thành viên`
                  : activeConversation.isOnline
                    ? 'Đang hoạt động'
                    : 'Offline'}
              </div>
            </div>

            {activeConversation.type === 1 && (
              <div className="chat-info-section">
                <div className="chat-info-section-title">
                  Thành viên phòng ({activeRoomMembers.length})
                </div>
                {activeRoomMembers.length === 0 ? (
                  <p className="chat-info-empty">
                    Chưa có danh sách thành viên.
                  </p>
                ) : (
                  <ul className="chat-info-member-list">
                    {activeRoomMembers.map((member) => (
                      <li
                        key={`${member.id}-${member.name}`}
                        className="chat-info-member-item"
                      >
                        <div className="chat-info-member-avatar">
                          <FaUser />
                        </div>
                        <span className="chat-info-member-name">
                          {member.name}
                          {member.name === activeUser && (
                            <span className="chat-info-member-you"> (Bạn)</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </aside>
        </>
      )}
    </section>
  );
};
