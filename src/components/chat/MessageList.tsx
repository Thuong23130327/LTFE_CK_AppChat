import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatMessageType, PinnedMessageType } from '../../types/chat';
import { MessageBubble } from './MessageBubble';
import { BiLoaderAlt } from 'react-icons/bi';
import { isSamePinnedMessage } from '../../utils/pinnedMessages';

interface MessageListProps {
  messages: ChatMessageType[];
  currentUsername?: string;
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  unreadCount?: number;
  pinnedMessages?: PinnedMessageType[];
  onTogglePin?: (message: ChatMessageType) => void;
  jumpToPinned?: { pinned: PinnedMessageType; nonce: number } | null;
  onJumpNotFound?: () => void;
}

const getUnreadDividerKey = (msg: ChatMessageType): string => {
  if (msg.id != null) return `id-${msg.id}`;
  return `${msg.name}-${msg.createAt}-${msg.mes}`;
};

const AVATAR_MAP: Record<string, string> = {
  'Nguyễn Hoài Thương': 'https://i.pravatar.cc/150?u=2',
  'Tiểu Yến': 'https://i.pravatar.cc/150?u=3',
  'Tấn Phát': 'https://i.pravatar.cc/150?u=phat',
  'abc': 'https://i.pravatar.cc/150?u=4',
};

export const MessageList: React.FC<MessageListProps> = ({
  messages = [],
  currentUsername = 'Tiểu Yến',
  onLoadMore,
  hasMore = true,
  isLoadingMore = false,
  unreadCount = 0,
  pinnedMessages = [],
  onTogglePin,
  jumpToPinned = null,
  onJumpNotFound,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messageItemRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const messagesRef = useRef<ChatMessageType[]>(messages);
  const onJumpNotFoundRef = useRef(onJumpNotFound);

  useEffect(() => {
    messagesRef.current = messages;
    onJumpNotFoundRef.current = onJumpNotFound;
  }, [messages, onJumpNotFound]);

  const prevScrollHeightRef = useRef<number>(0);
  const prevScrollTopRef = useRef<number>(0);
  const isPrependingRef = useRef<boolean>(false);
  const isInitialLoadRef = useRef<boolean>(true);
  const unreadStartKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (messages.length === 0) {
      isInitialLoadRef.current = true;
      unreadStartKeyRef.current = null;
    }
  }, [messages.length]);

  if (unreadCount <= 0) {
    unreadStartKeyRef.current = null;
  } else if (
    messages.length > 0 &&
    unreadStartKeyRef.current === null &&
    isInitialLoadRef.current
  ) {
    const startIndex = Math.max(0, messages.length - unreadCount);
    unreadStartKeyRef.current = getUnreadDividerKey(messages[startIndex]);
  }

  useEffect(() => {
    if (!isLoadingMore) {
      isPrependingRef.current = false;
    }
  }, [isLoadingMore]);

  const scrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    const container = containerRef.current;
    if (behavior === 'auto' && container) {
      container.scrollTop = container.scrollHeight;
    }
    bottomRef.current?.scrollIntoView({ behavior, block: 'end' });
  };

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || messages.length === 0) return;

    if (isPrependingRef.current) {
      const newScrollHeight = container.scrollHeight;
      const delta = newScrollHeight - prevScrollHeightRef.current;

      container.scrollTop = prevScrollTopRef.current + delta;
      isPrependingRef.current = false;
    } else if (isInitialLoadRef.current) {
      scrollToBottom('auto');

      const t1 = setTimeout(() => {
        scrollToBottom('auto');
        isInitialLoadRef.current = false;
      }, 50);

      const t2 = setTimeout(() => {
        scrollToBottom('auto');
      }, 150);

      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    } else {
      scrollToBottom('smooth');
    }
  }, [messages]);

  useEffect(() => {
    if (!jumpToPinned) return;
    const targetIdx = messagesRef.current.findIndex((msg) =>
      isSamePinnedMessage(msg, jumpToPinned.pinned)
    );
    if (targetIdx === -1) {
      onJumpNotFoundRef.current?.();
      return;
    }

    const targetEl = messageItemRefs.current.get(targetIdx);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedIndex(targetIdx);
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedIndex(null);
      }, 1600);
    }
  }, [jumpToPinned]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleScroll = () => {
    const container = containerRef.current;
    if (!container) return;

    if (isInitialLoadRef.current) return;

    if (container.scrollTop <= 10 && hasMore && !isLoadingMore && onLoadMore) {
      prevScrollHeightRef.current = container.scrollHeight;
      prevScrollTopRef.current = container.scrollTop;
      isPrependingRef.current = true;
      onLoadMore();
    }
  };

  return (
    <div
      ref={containerRef}
      className="message-list-container"
      onScroll={handleScroll}
    >
      {/* hiệu ứng khi tải tn cũ */}
      {isLoadingMore && (
        <div className="loading-older-messages">
          <BiLoaderAlt className="loading-spinner" />
          <span>Đang tải thêm tin nhắn cũ...</span>
        </div>
      )}

      {/* tb khi cuộn tới đầu */}
      {!hasMore && messages.length >= 50 && (
        <div className="no-more-messages">
          <span>Đã hiển thị toàn bộ lịch sử trò chuyện</span>
        </div>
      )}

      {messages.map((msg, index) => {
        const avatarUrl =
          AVATAR_MAP[msg.name] ||
          `https://ui-avatars.com/api/?name=${encodeURIComponent(msg.name)}&background=random`;

        const isMe = currentUsername ? msg.name === currentUsername : false;
        const showUnreadDivider =
          unreadStartKeyRef.current !== null &&
          getUnreadDividerKey(msg) === unreadStartKeyRef.current;
        const isPinned = pinnedMessages.some((p) => isSamePinnedMessage(msg, p));
        const isHighlighted = highlightedIndex === index;

        return (
          <div
            key={msg.id ?? `${msg.name}-${msg.createAt}-${index}`}
            ref={(el) => {
              if (el) {
                messageItemRefs.current.set(index, el);
              } else {
                messageItemRefs.current.delete(index);
              }
            }}
            className="message-item-slot"
          >
            {showUnreadDivider && (
              <div className="unread-divider" role="separator" aria-label="Tin nhắn chưa đọc">
                <span className="unread-divider-line" />
                <span className="unread-divider-text">Tin nhắn chưa đọc</span>
                <span className="unread-divider-line" />
              </div>
            )}
            <MessageBubble
              message={msg}
              avatar={avatarUrl}
              isMe={isMe}
              isPinned={isPinned}
              isHighlighted={isHighlighted}
              onTogglePin={onTogglePin}
            />
          </div>
        );
      })}

      <div ref={bottomRef} />
    </div>
  );
};
