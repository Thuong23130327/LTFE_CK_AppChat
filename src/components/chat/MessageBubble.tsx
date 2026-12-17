import React from 'react';
import type { ChatMessageType } from '../../types/chat';
import { FaUser } from 'react-icons/fa';
import { MdOutlinePushPin, MdPushPin } from 'react-icons/md';

export interface MessageBubbleProps {
  message?: ChatMessageType;
  text?: string;
  time?: string;
  senderName?: string;
  avatar?: string;
  isMe?: boolean;
  isPinned?: boolean;
  isHighlighted?: boolean;
  onTogglePin?: (message: ChatMessageType) => void;
  children?: React.ReactNode;
}

export const encodeUnsupportedEmojis = (text: string): string => {
  return Array.from(text)
    .map((char) => {
      const cp = char.codePointAt(0);
      if (cp !== undefined && cp > 0xffff) {
        return `[e:${cp.toString(16)}]`;
      }
      return char;
    })
    .join('');
};

export const decodeUnsupportedEmojis = (text: string): string => {
  return text.replace(/\[e:([0-9a-fA-F]+)\]/g, (_, hex) => {
    const cp = parseInt(hex, 16);
    if (isNaN(cp) || cp <= 0 || cp > 0x10ffff) return `[e:${hex}]`;
    return String.fromCodePoint(cp);
  });
};

export const isImageMessageUrl = (raw?: string): boolean => {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = decodeUnsupportedEmojis(raw).trim();
  return /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)(\?.*)?$/i.test(trimmed);
};

// xử lý thời gian theo múi giờ VN
export const formatDisplayTime = (rawTime?: string): string => {
  if (!rawTime) return '';
  const str = String(rawTime).trim();
  if (/^\d{1,2}:\d{2}$/.test(str)) {
    return str;
  }
  if (/^\d{1,2}:\d{2}:\d{2}$/.test(str)) {
    return str.slice(0, 5);
  }

  let isoStr = str;
  if (str.includes(' ') && !str.includes('T')) {
    isoStr = str.replace(' ', 'T');
  }

  const dmyMatch = isoStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})T(.*)$/);
  if (dmyMatch) {
    isoStr = `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}T${dmyMatch[4]}`;
  }

  if (!isoStr.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(isoStr)) {
    isoStr += 'Z';
  }

  const d = new Date(isoStr);
  if (!isNaN(d.getTime())) {
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  if (str.includes(' ')) {
    const parts = str.split(' ');
    if (parts[1]) return parts[1].slice(0, 5);
  }

  return str.length > 5 ? str.slice(0, 5) : str;
};

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  text,
  time,
  senderName,
  avatar,
  isMe = false,
  isPinned = false,
  isHighlighted = false,
  onTogglePin,
  children,
}) => {
  const content = children ?? text ?? message?.mes ?? '';
  const rawTime = time ?? message?.createAt ?? '';
  const displayTime = formatDisplayTime(rawTime);
  const displayName = senderName ?? message?.name ?? '';
  const renderMessageContent = () => {
    if (typeof content === 'string') {
      const decoded = decodeUnsupportedEmojis(content);
      const trimmed = decoded.trim();
      if (isImageMessageUrl(trimmed)) {
        return (
          <img
            src={trimmed}
            alt="hinh anh"
            style={{ maxWidth: '220px', borderRadius: '8px', display: 'block', cursor: 'pointer' }}
            onClick={() => window.open(trimmed, '_blank')}
          />
        );
      }
      if (/^https?:\/\/\S+$/i.test(trimmed)) {
        return (
          <a
            href={trimmed}
            target="_blank"
            rel="noreferrer"
            style={{ color: 'inherit', textDecoration: 'underline', wordBreak: 'break-all' }}
          >
            {trimmed}
          </a>
        );
      }
      return decoded;
    }
    return content;
  };

  const pinButton = message && onTogglePin && (
    <button
      type="button"
      className={`message-pin-btn ${isPinned ? 'pinned' : ''}`}
      onClick={() => onTogglePin(message)}
      title={isPinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
      aria-label={isPinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
    >
      {isPinned ? <MdPushPin /> : <MdOutlinePushPin />}
    </button>
  );
  if (isMe) {
    return (
      <div className={`message-row me ${isHighlighted ? 'highlighted' : ''}`}>
        <div className="message-content-group me">
          <div className="message-bubble-line me">
            {pinButton}
            <div className={`message-bubble me ${isPinned ? 'is-pinned' : ''}`}>
              {renderMessageContent()}
            </div>
          </div>

          <div className="message-meta-row me">
            {isPinned && (
              <span className="message-pinned-tag" title="Tin nhắn đã ghim">
                <MdPushPin /> Đã ghim
              </span>
            )}
            {displayTime && (
              <span className="message-time me">{displayTime}</span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`message-row other ${isHighlighted ? 'highlighted' : ''}`}>
      {avatar ? (
        <img
          src={avatar}
          alt={displayName || 'Avatar'}
          className="message-sender-avatar"
        />
      ) : (
        <div className="message-sender-avatar-placeholder">
          <FaUser />
        </div>
      )}

      <div className="message-content-group other">
        {displayName && (
          <span className="message-sender-name">{displayName}</span>
        )}

        <div className="message-bubble-line other">
          <div className={`message-bubble other ${isPinned ? 'is-pinned' : ''}`}>
            {renderMessageContent()}
          </div>
          {pinButton}
        </div>

        <div className="message-meta-row other">
          {displayTime && (
            <span className="message-time other">{displayTime}</span>
          )}
          {isPinned && (
            <span className="message-pinned-tag" title="Tin nhắn đã ghim">
              <MdPushPin /> Đã ghim
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;

