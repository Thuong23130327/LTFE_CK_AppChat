import React from 'react';
import type { ConversationItemType } from '../../types/chat';
import { decodeUnsupportedEmojis, isImageMessageUrl } from './MessageBubble';

interface Props {
    data: ConversationItemType;
    isActive: boolean;
    onClick: () => void;
    onLeaveRoom?: (roomName: string) => void;
}

export const ConversationItem: React.FC<Props> = ({
                                                      data,
                                                      isActive,
                                                      onClick,
                                                      onLeaveRoom,
                                                  }) => {
    const avatarUrl =
        data.avatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(data.name)}&background=random`;
    const messagePreview = data.lastMessage
        ? (isImageMessageUrl(data.lastMessage) ? 'Đã gửi 1 ảnh' : decodeUnsupportedEmojis(data.lastMessage))
        : (data.type === 1 ? 'Nhóm trò chuyện' : 'Nhấn để nhắn tin');

    const formattedTime = data.actionTime?.includes(' ')
        ? data.actionTime.split(' ')[1].slice(0, 5)
        : data.actionTime;

    const hasUnread = Boolean(data.unreadCount && data.unreadCount > 0);

    return (
        <div
            className={`conversation-item ${isActive ? 'active' : ''} ${hasUnread ? 'has-unread' : ''}`}
            onClick={onClick}
        >
            <div className="avatar-container">
                <img src={avatarUrl} alt="avatar" className="avatar" />
                {data.type === 0 && data.isOnline && <div className="online-dot"></div>}
            </div>

            <div className="conversation-info">
                <div className="conversation-header">
                    <span className={`name ${hasUnread ? 'unread-name' : ''}`}>
                        {data.name}
                    </span>
                    <span className={`time ${hasUnread ? 'unread-time' : ''}`}>{formattedTime}</span>
                </div>
                <div
                    className="last-message"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                    <span
                        className={`last-message-text ${hasUnread ? 'unread-message' : ''}`}
                        style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}
                    >
                        {messagePreview}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '6px', flexShrink: 0 }}>
                        {hasUnread && (
                            <span className="unread-badge">
                                {data.unreadCount! > 99 ? '99+' : data.unreadCount}
                            </span>
                        )}
                        {data.type === 1 && onLeaveRoom && (
                            <button
                                type="button"
                                className="leave-room-btn"
                                title="Rời khỏi phòng này"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onLeaveRoom(data.name);
                                }}
                            >
                                Rời
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};