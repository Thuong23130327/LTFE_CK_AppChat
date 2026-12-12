import React, { useEffect, useRef, useState } from 'react';
import { IoSend } from 'react-icons/io5';
import { BsEmojiSmile } from 'react-icons/bs';
import { ws } from '../../services/websocket';
import { useAppSelector } from '../../hooks/useAppRedux';
import type { ConversationItemType } from '../../types/chat';

const COMMON_EMOJIS = [
  '😀', '😂', '🤣', '😊', '😍', '🥰', '😘',
  '😎', '🤔', '😅', '😭', '😡', '😱', '🥳',
  '👍', '👎', '👏', '🙏', '🤝', '❤️', '💔',
  '🔥', '✨', '🎉', '💯', '😴', '🤯', '👀',
];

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
  const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);

  const emojiWrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const reduxActiveConversation = useAppSelector(
    (state) => state.chat.activeConversation
  );
  const activeConversation = propActiveConversation ?? reduxActiveConversation;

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

  // chèn emoji vào ô input
  const handleSelectEmoji = (emoji: string) => {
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
      <div className="chat-emoji-wrapper" ref={emojiWrapperRef}>
        {showEmojiPicker && !isInputDisabled && (
          <div className="chat-emoji-popup" role="dialog" aria-label="Chọn emoji">
            <div className="chat-emoji-grid">
              {COMMON_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="chat-emoji-item"
                  onClick={() => handleSelectEmoji(emoji)}
                  title={`Chèn ${emoji}`}
                >
                  {emoji}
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
