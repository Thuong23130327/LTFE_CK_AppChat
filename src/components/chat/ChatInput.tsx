import React, { useRef, useState } from 'react';
import { IoSend } from 'react-icons/io5';
import { BsEmojiSmile, BsImage } from 'react-icons/bs';
import { ws } from '../../services/websocket';
import { useAppSelector } from '../../hooks/useAppRedux';
import type { ConversationItemType } from '../../types/chat';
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
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <form className="chat-input-bar" onSubmit={handleSubmit}>
      <input
        type="file"
        accept="image/*"
        ref={fileInputRef}
        style={{ display: 'none' }}
        onChange={handleUploadImage}
      /> <button
        type="button"
        className="chat-input-tool-btn"
        title="Gửi hình ảnh"
        aria-label="Gửi hình ảnh"
        disabled={disabled || !activeConversation || uploading}
        onClick={() => fileInputRef.current?.click()}
      >
        <BsImage />
      </button>

      {/* Nút Emoji */}
      <button
        type="button"
        className="chat-input-tool-btn"
        title="Chọn biểu tượng cảm xúc (để sau)"
        aria-label="Biểu tượng cảm xúc (để sau)"
      >
        <BsEmojiSmile />
      </button>

      {/* messageInput */}
      <div className="chat-input-field-wrapper">
        <input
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
          disabled={disabled || !activeConversation}
        />
      </div>

      {/* Nút Gửi */}
      <button
        type="submit"
        className="chat-send-btn"
        disabled={disabled || !activeConversation || !text.trim()}
        title="Gửi tin nhắn"
        aria-label="Gửi tin nhắn"
      >
        <IoSend />
      </button>
    </form>
  );
};
