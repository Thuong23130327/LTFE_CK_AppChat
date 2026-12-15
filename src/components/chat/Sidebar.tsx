import React, { useEffect, useState, useRef } from 'react';
import './Sidebar.css';
import {
    IoPersonAddOutline,
    IoEnterOutline,
    IoLogOutOutline,
    IoAddCircleOutline,
    IoEllipsisVertical,
    IoMoonOutline,
    IoSunnyOutline,
} from 'react-icons/io5';
import { ConversationItem } from './ConversationItem';
import { isImageMessageUrl } from './MessageBubble';
import { DirectChatModal } from './DirectChatModal';
import { JoinRoomModal } from './JoinRoomModal';
import { LeaveRoomModal } from './LeaveRoomModal';
import { CreateRoomModal } from './CreateRoomModal';
import { ws } from '../../services/websocket';
import { WS_EVENTS, type ConversationItemType, type WsResponse } from '../../types/chat';
import { useAppDispatch, useAppSelector } from '../../hooks/useAppRedux';
import { logout } from '../../store/slices/authSlice';
import {
    resetChatState,
    setActiveConversation,
    setConversations,
    setLoadingList,
    updateUserOnlineStatus,
    upsertConversation,
    removeRoomConversation,
    setRoomToLeave,
} from '../../store/slices/chatSlice';
import { LogoutModal } from '../auth/LogoutModal';
import { ConnectionBadge } from '../auth/ConnectionBadge';
import { ThemeToggle } from "../auth/ThemeToggle";

type FilterTab = 'all' | 'direct' | 'group' | 'unread';




export const Sidebar: React.FC = () => {

    const dispatch = useAppDispatch();
    const { username, isAuthenticated } = useAppSelector((state) => state.auth);
    const { conversations, activeConversation, isLoadingList, roomToLeave } = useAppSelector(
        (state) => state.chat
    );

    const [searchTerm, setSearchTerm] = useState('');
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [isDirectChatModalOpen, setIsDirectChatModalOpen] = useState(false);
    const [isJoinRoomModalOpen, setIsJoinRoomModalOpen] = useState(false);
    const [isCreateRoomModalOpen, setIsCreateRoomModalOpen] = useState(false);
    const [isLeavingRoom, setIsLeavingRoom] = useState(false);
    const [activeTab, setActiveTab] = useState<FilterTab>('all');
    const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
    const checkQueueRef = useRef<string[]>([]);
    const pendingLeaveRoomRef = useRef<string>('');
    const actionsMenuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isActionsMenuOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
                setIsActionsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isActionsMenuOpen]);

    const checkUserOnline = (targetUser: string) => {
        checkQueueRef.current.push(targetUser);
        ws.send(WS_EVENTS.CHECK_USER_ONLINE, { user: targetUser });
    };
    useEffect(() => {
        if (isAuthenticated) {
            dispatch(setLoadingList(true));
            ws.send(WS_EVENTS.GET_USER_LIST);
        }
    }, [isAuthenticated, dispatch]);

    useEffect(() => {
        const handleWsMessage = (res: WsResponse) => {
            switch (res.event) {
                case WS_EVENTS.LOGIN:
                case WS_EVENTS.RE_LOGIN: {
                    if (res.status === 'success') {
                        dispatch(setLoadingList(true));
                        ws.send(WS_EVENTS.GET_USER_LIST);
                    }
                    break;
                }

                case WS_EVENTS.GET_USER_LIST: {
                    if (res.status === 'success' && Array.isArray(res.data)) {
                        const list: ConversationItemType[] = res.data;
                        dispatch(setConversations(list));

                        list.forEach((item) => {
                            if (item.type === 0) {
                                checkUserOnline(item.name);
                            }
                        });
                    } else {
                        dispatch(setLoadingList(false));
                    }
                    break;
                }

                case WS_EVENTS.CHECK_USER_ONLINE: {
                    const targetUser = checkQueueRef.current.shift();
                    if (res.status === 'success' && res.data && targetUser) {
                        dispatch(
                            updateUserOnlineStatus({
                                name: targetUser,
                                isOnline: Boolean(res.data.status),
                            })
                        );
                    }
                    break;
                }

                case WS_EVENTS.SEND_CHAT: {
                    if (res.status === 'success' && res.data) {
                        const msg = res.data;
                        const isRoom = msg.type === 1 || msg.type === '1' || msg.type === 'room';
                        const senderName = String(msg.name || msg.user || msg.from || '').trim();
                        const convName = isRoom
                            ? (msg.to || msg.room || msg.roomName)
                            : senderName === username
                                ? msg.to
                                : senderName;

                        if (convName) {
                            const now = new Date();
                            const formattedTime = msg.createAt
                                ? (msg.createAt.includes(' ') ? msg.createAt.split(' ')[1].slice(0, 5) : msg.createAt.slice(0, 5))
                                : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

                            const convType: 0 | 1 = isRoom ? 1 : 0;
                            const isFromMe = senderName === username;
                            const isCurrentlyActive =
                                activeConversation?.name === convName &&
                                activeConversation?.type === convType;

                            const shouldIncrement = !isFromMe && !isCurrentlyActive;
                            const rawText = msg.mes || msg.message || '';
                            const previewMessage = isImageMessageUrl(rawText)
                                ? (isFromMe ? 'Bạn đã gửi 1 ảnh' : `${senderName || convName} đã gửi 1 ảnh`)
                                : rawText;

                            dispatch(
                                upsertConversation({
                                    name: convName,
                                    type: convType,
                                    lastMessage: previewMessage,
                                    actionTime: formattedTime,
                                    unreadCount: shouldIncrement ? undefined : 0,
                                    _incrementUnread: shouldIncrement,
                                } as any)
                            );
                        }
                    }
                    break;
                }

                case WS_EVENTS.OUT_ROOM: {
                    const targetRoom = pendingLeaveRoomRef.current;
                    setIsLeavingRoom(false);
                    if (res.status === 'success') {
                        if (targetRoom) {
                            dispatch(removeRoomConversation(targetRoom));
                        }
                        ws.send(WS_EVENTS.GET_USER_LIST);
                    } else {
                        const errMsg = res.mes?.includes('owner')
                            ? 'Chủ phòng không thể tự rời khỏi phòng này!'
                            : res.mes || 'Không thể rời phòng chat';
                        alert(errMsg);
                    }
                    pendingLeaveRoomRef.current = '';
                    break;
                }
            }
        };

        ws.addMessageListener(handleWsMessage);
        return () => ws.removeMessageListener(handleWsMessage);
    }, [dispatch, username]);
    useEffect(() => {
        if (!activeConversation || activeConversation.type !== 0) return;

        const timer = setInterval(() => {
            checkUserOnline(activeConversation.name);
        }, 10000);

        return () => clearInterval(timer);
    }, [activeConversation?.name, activeConversation?.type]);
    const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

    const filteredConversations = conversations.filter((conv) => {
        const matchSearch = conv.name.toLowerCase().includes(searchTerm.trim().toLowerCase());
        if (!matchSearch) return false;
        if (activeTab === 'direct') return conv.type === 0;
        if (activeTab === 'group') return conv.type === 1;
        if (activeTab === 'unread') return Boolean(conv.unreadCount && conv.unreadCount > 0);
        return true; // 'all'
    });

    const handleLogout = () => {
        ws.send(WS_EVENTS.LOGOUT);
        dispatch(logout());
        dispatch(resetChatState());
    };

    const handleConfirmLeaveRoom = (targetRoomName: string) => {
        setIsLeavingRoom(true);
        pendingLeaveRoomRef.current = targetRoomName;
        ws.send(WS_EVENTS.OUT_ROOM, { name: targetRoomName });
        dispatch(setRoomToLeave(null));
    };

    const handleToggleThemeFromMenu = () => {
        const nextDark = !document.body.classList.contains('dark');
        document.body.classList.toggle('dark', nextDark);
        localStorage.setItem('darkMode', String(nextDark));
        setIsActionsMenuOpen(false);
    };

    const isDarkNow = typeof document !== 'undefined' && document.body.classList.contains('dark');
    const displayName = username || 'Khách';
    const myAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=0D8ABC&color=fff`;

    const style = { fontWeight: 600 }; return (
        <div className="sidebar-wrapper">
            <div
                className="sidebar-header"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div className="current-user" style={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 }}>
                    <img src={myAvatar} alt="My Avatar" className="avatar-small" />
                    <div style={{ marginLeft: '8px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                        <span
                            className="username"
                            style={{ ...style, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            title={displayName}
                        >
                            {displayName}
                        </span>
                        <ConnectionBadge />
                    </div>
                </div>
                <div className="sidebar-actions">
                    <div className="sidebar-actions-inline">
                        <button
                            type="button"
                            className="sidebar-action-btn"
                            title="Bắt đầu chat 1-1"
                            onClick={() => setIsDirectChatModalOpen(true)}
                            aria-label="Bắt đầu chat 1-1"
                        >
                            <IoPersonAddOutline />
                        </button>
                        <button
                            type="button"
                            className="sidebar-action-btn"
                            title="Tham gia phòng"
                            onClick={() => setIsJoinRoomModalOpen(true)}
                            aria-label="Tham gia phòng"
                        >
                            <IoEnterOutline />
                        </button>
                        <button
                            type="button"
                            className="sidebar-action-btn"
                            title="Tạo phòng mới"
                            onClick={() => setIsCreateRoomModalOpen(true)}
                            aria-label="Tạo phòng mới"
                        >
                            <IoAddCircleOutline />
                        </button>
                        <ThemeToggle />
                        <button
                            type="button"
                            className="sidebar-action-btn logout"
                            title="Đăng xuất"
                            onClick={() => setShowLogoutModal(true)}
                            aria-label="Đăng xuất"
                        >
                            <IoLogOutOutline />
                        </button>
                    </div>

                    {/* Menu 3 chấm khi màn hình hẹp không đủ chỗ cho 5 nút */}
                    <div className="sidebar-actions-more" ref={actionsMenuRef}>
                        <button
                            type="button"
                            className={`sidebar-action-btn ${isActionsMenuOpen ? 'active' : ''}`}
                            title="Menu thao tác"
                            aria-label="Menu thao tác"
                            aria-expanded={isActionsMenuOpen}
                            onClick={() => setIsActionsMenuOpen((prev) => !prev)}
                        >
                            <IoEllipsisVertical />
                        </button>

                        {isActionsMenuOpen && (
                            <div className="sidebar-more-menu" role="menu">
                                <button
                                    type="button"
                                    className="sidebar-more-item"
                                    role="menuitem"
                                    onClick={() => {
                                        setIsActionsMenuOpen(false);
                                        setIsDirectChatModalOpen(true);
                                    }}
                                >
                                    <IoPersonAddOutline />
                                    <span>Nhắn tin mới</span>
                                </button>
                                <button
                                    type="button"
                                    className="sidebar-more-item"
                                    role="menuitem"
                                    onClick={() => {
                                        setIsActionsMenuOpen(false);
                                        setIsJoinRoomModalOpen(true);
                                    }}
                                >
                                    <IoEnterOutline />
                                    <span>Tham gia phòng</span>
                                </button>
                                <button
                                    type="button"
                                    className="sidebar-more-item"
                                    role="menuitem"
                                    onClick={() => {
                                        setIsActionsMenuOpen(false);
                                        setIsCreateRoomModalOpen(true);
                                    }}
                                >
                                    <IoAddCircleOutline />
                                    <span>Tạo phòng mới</span>
                                </button>
                                <button
                                    type="button"
                                    className="sidebar-more-item"
                                    role="menuitem"
                                    onClick={handleToggleThemeFromMenu}
                                >
                                    {isDarkNow ? <IoSunnyOutline /> : <IoMoonOutline />}
                                    <span>{isDarkNow ? 'Chế độ sáng' : 'Chế độ tối'}</span>
                                </button>
                                <button
                                    type="button"
                                    className="sidebar-more-item logout"
                                    role="menuitem"
                                    onClick={() => {
                                        setIsActionsMenuOpen(false);
                                        setShowLogoutModal(true);
                                    }}
                                >
                                    <IoLogOutOutline />
                                    <span>Đăng xuất</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* thanh tìm kiếm hội thoại hiện có trong danh sách */}
            <div className="sidebar-search" style={{ padding: '12px 16px', borderBottom: '1px solid #ddd' }}>
                <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm kiếm bạn bè, nhóm..."
                    style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '20px',
                        border: '1px solid #ccc',
                        outline: 'none',
                        boxSizing: 'border-box',
                    }}
                />
            </div>

            {/* Bộ lọc nhanh */}
            <div className="sidebar-filter-tabs">
                {(['all', 'direct', 'group', 'unread'] as FilterTab[]).map((tab) => {
                    const labels: Record<FilterTab, string> = {
                        all: 'Tất cả',
                        direct: 'Cá nhân',
                        group: 'Nhóm',
                        unread: 'Chưa đọc',
                    };
                    return (
                        <button
                            key={tab}
                            className={`sidebar-filter-tab ${activeTab === tab ? 'active' : ''}`}
                            onClick={() => setActiveTab(tab)}
                        >
                            {labels[tab]}
                            {tab === 'unread' && totalUnread > 0 && (
                                <span className="filter-unread-badge">
                                    {totalUnread > 99 ? '99+' : totalUnread}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* danh sách cuộc trò chuyện */}
            <div className="sidebar-content" style={{ padding: 0 }}>
                {isLoadingList && conversations.length === 0 ? (
                    <p style={{ textAlign: 'center', color: '#888', padding: '16px' }}>
                        Đang tải danh sách trò chuyện...
                    </p>
                ) : filteredConversations.length === 0 ? (
                    <p style={{ textAlign: 'center', color: '#888', padding: '16px', fontSize: '14px' }}>
                        Chưa có cuộc trò chuyện nào
                    </p>
                ) : (
                    <div className="conversation-list">
                        {filteredConversations.map((conv) => {
                            const key = `${conv.type}-${conv.name}`;
                            const isActive =
                                activeConversation?.name === conv.name &&
                                activeConversation?.type === conv.type;

                            return (
                                <ConversationItem
                                    key={key}
                                    data={conv}
                                    isActive={isActive}
                                    onClick={() => {
                                        dispatch(setActiveConversation(conv));
                                        if (conv.type === 0) {
                                            checkUserOnline(conv.name);
                                        }
                                    }}
                                    onLeaveRoom={(roomName) => dispatch(setRoomToLeave(roomName))}
                                />
                            );
                        })}
                    </div>
                )}
            </div>
            <LogoutModal
                isOpen={showLogoutModal}
                onClose={() => setShowLogoutModal(false)}
                onConfirm={() => {
                    setShowLogoutModal(false);
                    handleLogout();
                }} />


            <DirectChatModal
                isOpen={isDirectChatModalOpen}
                onClose={() => setIsDirectChatModalOpen(false)}
            />
            <JoinRoomModal
                isOpen={isJoinRoomModalOpen}
                onClose={() => setIsJoinRoomModalOpen(false)}
            />
            <CreateRoomModal
                isOpen={isCreateRoomModalOpen}
                onClose={() => setIsCreateRoomModalOpen(false)}
            />
            <LeaveRoomModal
                isOpen={Boolean(roomToLeave)}
                roomName={roomToLeave || ''}
                isLoading={isLeavingRoom}
                onClose={() => dispatch(setRoomToLeave(null))}
                onConfirm={handleConfirmLeaveRoom}
            />
        </div>
    );
};