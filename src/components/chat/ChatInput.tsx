import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  IoAirplaneOutline,
  IoBulbOutline,
  IoFastFoodOutline,
  IoFlagOutline,
  IoFootballOutline,
  IoHeartOutline,
  IoPawOutline,
  IoSend,
  IoTimeOutline,
} from 'react-icons/io5';
import { BsEmojiSmile, BsImage } from 'react-icons/bs';
import { ws } from '../../services/websocket';
import { useAppSelector } from '../../hooks/useAppRedux';
import type { ConversationItemType } from '../../types/chat';

interface EmojiCategory {
  id: string;
  label: string;
  icon: React.ReactNode;
  emojis: string[];
}

const RECENT_EMOJIS_STORAGE_KEY = 'chat_recent_emojis';
const MAX_RECENT_EMOJIS = 24;

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Cảm xúc',
    icon: <BsEmojiSmile />,
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
      '🙂', '😊', '😇', '😍', '🥰', '😘', '😋', '😜',
      '😎', '🥳', '🤔', '😴', '😢', '😭', '😡', '😱',
    ],
  },
  {
    id: 'animals',
    label: 'Động vật & Thiên nhiên',
    icon: <IoPawOutline />,
    emojis: [
      '🐶', '🐱', '🐭', '🐰', '🦊', '🐻', '🐼', '🐯',
      '🦁', '🐸', '🐵', '🐥', '🦋', '🌸', '🌹', '🌈',
    ],
  },
  {
    id: 'food',
    label: 'Đồ ăn & Thức uống',
    icon: <IoFastFoodOutline />,
    emojis: [
      '🍎', '🍓', '🍉', '🍕', '🍔', '🍟', '🍜', '🍣',
      '🍰', '🍩', '🍦', '🧋', '☕', '🍺', '🥂', '🍫',
    ],
  },
  {
    id: 'activities',
    label: 'Hoạt động & Thể thao',
    icon: <IoFootballOutline />,
    emojis: [
      '⚽', '🏀', '🏸', '🎮', '🎯', '🎲', '🎵', '🎤',
      '🎧', '🎬', '🏆', '🥇',
    ],
  },
  {
    id: 'travel',
    label: 'Du lịch & Địa điểm',
    icon: <IoAirplaneOutline />,
    emojis: [
      '✈️', '🚗', '🛵', '🚀', '🏖️', '🏔️', '🏕️', '🏠',
      '🏫', '☀️', '🌙', '☔',
    ],
  },
  {
    id: 'objects',
    label: 'Đồ vật',
    icon: <IoBulbOutline />,
    emojis: [
      '💡', '💻', '📱', '📷', '📚', '✏️', '🎁', '🎈',
      '⏰', '🔑', '💰', '📌',
    ],
  },
  {
    id: 'symbols',
    label: 'Biểu tượng & Cử chỉ',
    icon: <IoHeartOutline />,
    emojis: [
      '👍', '👎', '👏', '🙏', '🤝', '✌️', '❤️', '🧡',
      '💙', '💔', '🔥', '✨', '🎉', '💯', '✅', '👀',
    ],
  },
  {
    id: 'flags',
    label: 'Cờ',
    icon: <IoFlagOutline />,
    emojis: [
      '🇻🇳', '🇺🇸', '🇬🇧', '🇯🇵', '🇰🇷', '🇫🇷', '🇩🇪', '🇨🇦',
      '🇦🇺', '🇸🇬', '🇹🇭', '🏁',
    ],
  },
];

const loadRecentEmojis = (): string[] => {
  try {
    const raw = localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((e) => typeof e === 'string') : [];
  } catch {
    return [];
  }
};

interface ChatInputProps {
  activeConversation?: ConversationItemType | null;
  onSendMessage?: (messageText: string) => void;
  disabled?: boolean;
}

export const ChatInput: React.FC<ChatInputProps> = ({
  activeConversation: propActiveConversation,
  onSendMessage,
  disabled = false,
}) => {
  const [text, setText] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('smileys');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());

  const emojiWrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const reduxActiveConversation = useAppSelector(
    (state) => state.chat.activeConversation
  );
  const activeConversation = propActiveConversation ?? reduxActiveConversation;
  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConversation) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', 'chat_upload');

      const res = await fetch(
        'https://api.cloudinary.com/v1_1/m97qefo9/image/upload',
        { method: 'POST', body: formData }
      );
      const data = await res.json();

      if (data.secure_url) {
        ws.send('SEND_CHAT', {
          type: activeConversation.type === 1 ? 'room' : 'people',
          to: activeConversation.name,
          mes: data.secure_url,
        });
        if (onSendMessage) {
          onSendMessage(data.secure_url);
        }
      } else {
        alert('Upload ảnh thất bại');
      }
    } catch {
      alert('Lỗi khi tải ảnh lên');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const categories = useMemo<EmojiCategory[]>(
    () => [
      {
        id: 'recent',
        label: 'Sử dụng gần đây',
        icon: <IoTimeOutline />,
        emojis: recentEmojis,
      },
      ...EMOJI_CATEGORIES,
    ],
    [recentEmojis]
  );

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === activeCategoryId) ?? categories[1],
    [categories, activeCategoryId]
  );

  // đóng popup emoji khi đổi cuộc hội thoại
  useEffect(() => {
    setShowEmojiPicker(false);
  }, [activeConversation?.name, activeConversation?.type]);

  // đóng popup emoji khi click ra ngoài
  useEffect(() => {
    if (!showEmojiPicker) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        emojiWrapperRef.current &&
        !emojiWrapperRef.current.contains(e.target as Node)
      ) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showEmojiPicker]);

  // chèn emoji vào ô input và lưu vào danh sách gần đây
  const handleSelectEmoji = (emoji: string) => {
    setRecentEmojis((prev) => {
      const next = [emoji, ...prev.filter((item) => item !== emoji)].slice(
        0,
        MAX_RECENT_EMOJIS
      );
      try {
        localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(next));
      } catch {
      }
      return next;
    });

    const input = inputRef.current;
    if (input && input.selectionStart !== null && input.selectionEnd !== null) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const nextText = text.slice(0, start) + emoji + text.slice(end);
      setText(nextText);
      requestAnimationFrame(() => {
        input.focus();
        const cursorPos = start + emoji.length;
        input.setSelectionRange(cursorPos, cursorPos);
      });
    } else {
      setText((prev) => prev + emoji);
      input?.focus();
    }
  };

  // gửi tn
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled || !activeConversation) return;

    ws.send("SEND_CHAT", {
      type: activeConversation.type === 1 ? "room" : "people",
      to: activeConversation.name,
      mes: trimmed,
    });

    if (onSendMessage) {
      onSendMessage(trimmed);
    }

    // clear sau khi gửi
    setText('');
    setShowEmojiPicker(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const isInputDisabled = disabled || !activeConversation;

  return (
    <form className="chat-input-bar" onSubmit={handleSubmit}>
      <input
        type="file"
        accept="image/*"
        ref={fileInputRef}
        style={{ display: 'none' }}
        onChange={handleUploadImage}
      />
      <button
        type="button"
        className="chat-input-tool-btn"
        title="Gửi hình ảnh"
        aria-label="Gửi hình ảnh"
        disabled={isInputDisabled || uploading}
        onClick={() => fileInputRef.current?.click()}
      >
        <BsImage />
      </button>

      <div className="chat-emoji-wrapper" ref={emojiWrapperRef}>
        {showEmojiPicker && !isInputDisabled && (
          <div className="chat-emoji-popup" role="dialog" aria-label="Chọn emoji">
            <div className="chat-emoji-category-title">
              {activeCategory.label}
            </div>

            <div className="chat-emoji-grid-scroll">
              {activeCategory.emojis.length === 0 ? (
                <div className="chat-emoji-empty">
                  Chưa có emoji nào được dùng gần đây
                </div>
              ) : (
                <div className="chat-emoji-grid">
                  {activeCategory.emojis.map((emoji, idx) => (
                    <button
                      key={`${emoji}-${idx}`}
                      type="button"
                      className="chat-emoji-item"
                      onClick={() => handleSelectEmoji(emoji)}
                      title={`Chèn ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="chat-emoji-tabs" role="tablist" aria-label="Danh mục emoji">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategoryId === cat.id}
                  className={`chat-emoji-tab ${activeCategoryId === cat.id ? 'active' : ''
                    }`}
                  title={cat.label}
                  aria-label={cat.label}
                  onClick={() => setActiveCategoryId(cat.id)}
                >
                  {cat.icon}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          className={`chat-input-tool-btn ${showEmojiPicker ? 'active' : ''}`}
          title="Chọn biểu tượng cảm xúc"
          aria-label="Chọn biểu tượng cảm xúc"
          aria-expanded={showEmojiPicker}
          disabled={isInputDisabled}
          onClick={() => setShowEmojiPicker((prev) => !prev)}
        >
          <BsEmojiSmile />
        </button>
      </div>

      {/* messageInput */}
      <div className="chat-input-field-wrapper">
        <input
          ref={inputRef}
          type="text"
          className="chat-input-control"
          placeholder={
            activeConversation
              ? `Nhắn tin tới ${activeConversation.name}...`
              : 'Nhập tin nhắn...'
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isInputDisabled}
        />
      </div>

      {/* Nút Gửi */}
      <button
        type="submit"
        className="chat-send-btn"
        disabled={isInputDisabled || !text.trim()}
        title="Gửi tin nhắn"
        aria-label="Gửi tin nhắn"
      >
        <IoSend />
      </button>
    </form>
  );
};
