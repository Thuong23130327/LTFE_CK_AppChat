import React, { useEffect, useRef, useState } from 'react';
import './Chat.css';
import './Modal.css';
import { ChatHeader } from './ChatHeader';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import { ChatPlaceholder } from './ChatPlaceholder';
import { decodeUnsupportedEmojis, formatDisplayTime, isImageMessageUrl } from './MessageBubble';
import { ws } from '../../services/websocket';
import {
  WS_EVENTS,
  type ChatMessageType,
  type ConversationItemType,
  type PinnedMessageType,
  type WsResponse,
} from '../../types/chat';
import { useAppDispatch, useAppSelector } from '../../hooks/useAppRedux';
import {
  markConversationAsRead,
  setActiveRoomMembers,
  setRoomToLeave,
  upsertConversation,
} from '../../store/slices/chatSlice';
import { IoChevronDown, IoChevronUp, IoClose } from 'react-icons/io5';
import { FaUser, FaUsers } from 'react-icons/fa';
import { MdPushPin } from 'react-icons/md';
import {
  MAX_PINNED_MESSAGES,
  getConversationKey,
  getMessagePinKey,
  isSamePinnedMessage,
  loadPinnedMessagesMap,
  savePinnedMessagesMap,
} from '../../utils/pinnedMessages';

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
  const [pinnedMap, setPinnedMap] = useState<Record<string, PinnedMessageType[]>>(() =>
    loadPinnedMessagesMap(activeUser)
  );
  const [isPinnedListOpen, setIsPinnedListOpen] = useState<boolean>(false);
  const [jumpToPinned, setJumpToPinned] = useState<{
    pinned: PinnedMessageType;
    nonce: number;
  } | null>(null);
  const [pinNotice, setPinNotice] = useState<string | null>(null);
  const [pendingPinMessage, setPendingPinMessage] = useState<ChatMessageType | null>(null);
  const [selectedReplacePinKey, setSelectedReplacePinKey] = useState<string>('');
  const pinNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    setPinnedMap(loadPinnedMessagesMap(activeUser));
  }, [activeUser]);

  useEffect(() => {
    return () => {
      if (pinNoticeTimerRef.current) {
        clearTimeout(pinNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    pendingOptimisticIdsRef.current.clear();
    setIsInfoOpen(false);
    setIsPinnedListOpen(false);
    setJumpToPinned(null);
    setPinNotice(null);
    setPendingPinMessage(null);
    setSelectedReplacePinKey('');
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
                  typeof m.id === 'number' &&
                  pendingOptimisticIdsRef.current.has(m.id) &&
                  m.mes === newMsg.mes
              );
              if (optimisticIndex !== -1) {
                const tempId = prev[optimisticIndex].id as number;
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

  const convKey = getConversationKey(activeConversation.type, activeConversation.name);
  const activePinnedMessages = pinnedMap[convKey] ?? [];
  const topPinnedMessage = activePinnedMessages[0] ?? null;

  const updatePinnedForConversation = (nextList: PinnedMessageType[]) => {
    setPinnedMap((prev) => {
      const updated = { ...prev };
      if (nextList.length === 0) {
        delete updated[convKey];
      } else {
        updated[convKey] = nextList;
      }
      savePinnedMessagesMap(activeUser, updated);
      return updated;
    });
  };

  const formatPinnedPreview = (raw: string) =>
    isImageMessageUrl(raw) ? 'Hình ảnh đính kèm' : decodeUnsupportedEmojis(raw);

  const handleTogglePinMessage = (msg: ChatMessageType) => {
    const existingIndex = activePinnedMessages.findIndex((p) =>
      isSamePinnedMessage(msg, p)
    );
    if (existingIndex !== -1) {
      const nextList = activePinnedMessages.filter((_, idx) => idx !== existingIndex);
      updatePinnedForConversation(nextList);
      if (nextList.length <= 1) {
        setIsPinnedListOpen(false);
      }
      return;
    }

    if (activePinnedMessages.length >= MAX_PINNED_MESSAGES) {
      setPendingPinMessage(msg);
      const oldestKey = activePinnedMessages[activePinnedMessages.length - 1]?.key || '';
      setSelectedReplacePinKey(oldestKey);
      return;
    }

    const newPinned: PinnedMessageType = {
      key: `${getMessagePinKey(msg)}-${Date.now()}`,
      id: msg.id,
      name: msg.name,
      mes: msg.mes,
      createAt: msg.createAt,
      pinnedAt: Date.now(),
      pinnedBy: activeUser,
    };
    updatePinnedForConversation([newPinned, ...activePinnedMessages]);
  };

  const handleConfirmReplacePin = () => {
    if (!pendingPinMessage || !selectedReplacePinKey) return;
    const remaining = activePinnedMessages
      .filter((p) => p.key !== selectedReplacePinKey)
      .slice(0, MAX_PINNED_MESSAGES - 1);
    const newPinned: PinnedMessageType = {
      key: `${getMessagePinKey(pendingPinMessage)}-${Date.now()}`,
      id: pendingPinMessage.id,
      name: pendingPinMessage.name,
      mes: pendingPinMessage.mes,
      createAt: pendingPinMessage.createAt,
      pinnedAt: Date.now(),
      pinnedBy: activeUser,
    };
    updatePinnedForConversation([newPinned, ...remaining]);
    setPendingPinMessage(null);
    setSelectedReplacePinKey('');
  };

  const handleUnpinByKey = (key: string) => {
    const nextList = activePinnedMessages.filter((p) => p.key !== key);
    updatePinnedForConversation(nextList);
    if (nextList.length <= 1) {
      setIsPinnedListOpen(false);
    }
  };

  const handleUnpinAll = () => {
    updatePinnedForConversation([]);
    setIsPinnedListOpen(false);
  };

  const handleJumpToPinned = (pinned: PinnedMessageType, closeDrawer = false) => {
    setIsPinnedListOpen(false);
    if (closeDrawer) {
      setIsInfoOpen(false);
    }
    setPinNotice(null);
    setJumpToPinned({ pinned, nonce: Date.now() });
  };

  const handleJumpNotFound = () => {
    setPinNotice('Tin nhắn đã ghim nằm ở lịch sử cũ hơn — hãy cuộn lên để tải thêm.');
    if (pinNoticeTimerRef.current) {
      clearTimeout(pinNoticeTimerRef.current);
    }
    pinNoticeTimerRef.current = setTimeout(() => {
      setPinNotice(null);
    }, 3500);
  };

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

    const previewMessage = isImageMessageUrl(text)
      ? 'Bạn đã gửi 1 ảnh'
      : decodeUnsupportedEmojis(text);

    dispatch(
      upsertConversation({
        name: activeConversation.name,
        type: activeConversation.type,
        lastMessage: previewMessage,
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

      {/* Thanh tin nhắn đã ghim */}
      {topPinnedMessage && (
        <div className="pinned-banner-wrapper">
          <div className="pinned-banner">
            <button
              type="button"
              className="pinned-banner-main"
              onClick={() => handleJumpToPinned(topPinnedMessage)}
              title="Nhấn để đi tới tin nhắn đã ghim"
            >
              <span className="pinned-banner-icon" aria-hidden="true">
                <MdPushPin />
              </span>
              <span className="pinned-banner-content">
                <span className="pinned-banner-label">
                  Tin nhắn đã ghim
                  {activePinnedMessages.length > 1 && (
                    <span className="pinned-count-badge">
                      {activePinnedMessages.length}
                    </span>
                  )}
                </span>
                <span className="pinned-banner-preview">
                  <strong>{topPinnedMessage.name}: </strong>
                  {formatPinnedPreview(topPinnedMessage.mes)}
                </span>
              </span>
            </button>

            <div className="pinned-banner-actions">
              {activePinnedMessages.length > 1 && (
                <button
                  type="button"
                  className="pinned-banner-btn"
                  onClick={() => setIsPinnedListOpen((prev) => !prev)}
                  title={isPinnedListOpen ? 'Thu gọn danh sách ghim' : 'Xem tất cả tin nhắn đã ghim'}
                  aria-label="Xem tất cả tin nhắn đã ghim"
                  aria-expanded={isPinnedListOpen}
                >
                  {isPinnedListOpen ? <IoChevronUp /> : <IoChevronDown />}
                </button>
              )}
              <button
                type="button"
                className="pinned-banner-btn unpin"
                onClick={() => handleUnpinByKey(topPinnedMessage.key)}
                title="Bỏ ghim tin nhắn này"
                aria-label="Bỏ ghim tin nhắn này"
              >
                <IoClose />
              </button>
            </div>
          </div>

          {isPinnedListOpen && activePinnedMessages.length > 1 && (
            <div className="pinned-dropdown" role="region" aria-label="Danh sách tin nhắn đã ghim">
              <div className="pinned-dropdown-header">
                <span>Danh sách ghim ({activePinnedMessages.length})</span>
                <button
                  type="button"
                  className="pinned-unpin-all-btn"
                  onClick={handleUnpinAll}
                >
                  Bỏ ghim tất cả
                </button>
              </div>
              <ul className="pinned-dropdown-list">
                {activePinnedMessages.map((pinned) => (
                  <li key={pinned.key} className="pinned-dropdown-item">
                    <button
                      type="button"
                      className="pinned-dropdown-item-btn"
                      onClick={() => handleJumpToPinned(pinned)}
                    >
                      <span className="pinned-dropdown-item-meta">
                        <strong>{pinned.name}</strong>
                        {pinned.createAt && (
                          <span className="pinned-dropdown-item-time">
                            {formatDisplayTime(pinned.createAt)}
                          </span>
                        )}
                      </span>
                      <span className="pinned-dropdown-item-text">{formatPinnedPreview(pinned.mes)}</span>
                    </button>
                    <button
                      type="button"
                      className="pinned-dropdown-unpin-btn"
                      onClick={() => handleUnpinByKey(pinned.key)}
                      title="Bỏ ghim"
                      aria-label="Bỏ ghim tin nhắn"
                    >
                      <IoClose />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pinNotice && (
            <div className="pinned-notice" role="status">
              {pinNotice}
            </div>
          )}
        </div>
      )}

      {/* MessageList */}
      <MessageList
        key={`${activeConversation.type}-${activeConversation.name}`}
        messages={messages}
        currentUsername={activeUser}
        onLoadMore={handleLoadMore}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        unreadCount={initialUnreadCount}
        pinnedMessages={activePinnedMessages}
        onTogglePin={handleTogglePinMessage}
        jumpToPinned={jumpToPinned}
        onJumpNotFound={handleJumpNotFound}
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

            <div className="chat-info-scroll">
              <div className="chat-info-section">
                <div className="chat-info-section-header">
                  <div className="chat-info-section-title">
                    Tin nhắn đã ghim ({activePinnedMessages.length}/{MAX_PINNED_MESSAGES})
                  </div>
                  {activePinnedMessages.length > 0 && (
                    <button
                      type="button"
                      className="chat-info-unpin-all"
                      onClick={handleUnpinAll}
                    >
                      Bỏ ghim tất cả
                    </button>
                  )}
                </div>
                {activePinnedMessages.length === 0 ? (
                  <p className="chat-info-empty">
                    Chưa có tin nhắn nào được ghim.
                  </p>
                ) : (
                  <ul className="chat-info-pinned-list">
                    {activePinnedMessages.map((pinned) => (
                      <li key={pinned.key} className="chat-info-pinned-item">
                        <button
                          type="button"
                          className="chat-info-pinned-btn"
                          onClick={() => handleJumpToPinned(pinned, true)}
                        >
                          <div className="chat-info-pinned-meta">
                            <strong>{pinned.name}</strong>
                            {pinned.createAt && (
                              <span>{formatDisplayTime(pinned.createAt)}</span>
                            )}
                          </div>
                          <div className="chat-info-pinned-text">{formatPinnedPreview(pinned.mes)}</div>
                        </button>
                        <button
                          type="button"
                          className="chat-info-pinned-remove"
                          onClick={() => handleUnpinByKey(pinned.key)}
                          title="Bỏ ghim"
                          aria-label="Bỏ ghim tin nhắn"
                        >
                          <IoClose />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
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
            </div>
          </aside>
        </>
      )}

      {pendingPinMessage && (
        <div
          className="chat-modal-backdrop"
          onClick={() => setPendingPinMessage(null)}
        >
          <div
            className="chat-modal-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="chat-modal-header">
              <h3 className="chat-modal-title">
                <MdPushPin />
                <span>Đã đạt giới hạn {MAX_PINNED_MESSAGES} tin nhắn ghim</span>
              </h3>
              <button
                type="button"
                className="chat-modal-close-btn"
                onClick={() => setPendingPinMessage(null)}
                aria-label="Đóng"
              >
                <IoClose />
              </button>
            </div>

            <div className="chat-modal-body">
              <p className="pin-replace-desc">
                Chọn 1 tin nhắn đã ghim bên dưới để gỡ ra và chừa chỗ cho tin nhắn mới:
              </p>

              <div className="pin-replace-new-box">
                <span className="pin-replace-new-label">Tin nhắn muốn ghim mới:</span>
                <div className="pin-replace-new-text">
                  <strong>{pendingPinMessage.name}: </strong>
                  {formatPinnedPreview(pendingPinMessage.mes)}
                </div>
              </div>

              <div className="pin-replace-list">
                {activePinnedMessages.map((pinned) => {
                  const isSelected = selectedReplacePinKey === pinned.key;
                  return (
                    <label
                      key={pinned.key}
                      className={`pin-replace-item ${isSelected ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="replace-pinned-msg"
                        checked={isSelected}
                        onChange={() => setSelectedReplacePinKey(pinned.key)}
                      />
                      <div className="pin-replace-item-content">
                        <div className="pin-replace-item-meta">
                          <strong>{pinned.name}</strong>
                          {pinned.createAt && (
                            <span>{formatDisplayTime(pinned.createAt)}</span>
                          )}
                        </div>
                        <div className="pin-replace-item-text">
                          {formatPinnedPreview(pinned.mes)}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="chat-modal-footer">
              <button
                type="button"
                className="chat-modal-btn chat-modal-btn-secondary"
                onClick={() => setPendingPinMessage(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="chat-modal-btn chat-modal-btn-primary"
                disabled={!selectedReplacePinKey}
                onClick={handleConfirmReplacePin}
              >
                Gỡ & Ghim tin mới
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
