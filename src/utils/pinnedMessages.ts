import type { ChatMessageType, PinnedMessageType } from '../types/chat';

const STORAGE_PREFIX = 'ltfe_pinned_messages_';
export const MAX_PINNED_MESSAGES = 4;

export const getConversationKey = (type: 0 | 1, name: string): string =>
  `${type}-${name.trim()}`;

export const getMessagePinKey = (msg: Pick<ChatMessageType, 'id' | 'name' | 'mes' | 'createAt'>): string => {
  if (msg.id != null && typeof msg.id === 'number' && msg.id > 0 && msg.id < 1_000_000_000_000) {
    return `id-${msg.id}`;
  }
  return `msg-${msg.name}::${msg.createAt || ''}::${msg.mes}`;
};

export const isSamePinnedMessage = (
  msg: Pick<ChatMessageType, 'id' | 'name' | 'mes' | 'createAt'>,
  pinned: PinnedMessageType
): boolean => {
  if (
    msg.id != null &&
    pinned.id != null &&
    String(msg.id) === String(pinned.id)
  ) {
    return true;
  }
  return (
    msg.name === pinned.name &&
    msg.mes === pinned.mes &&
    (!pinned.createAt || !msg.createAt || msg.createAt === pinned.createAt)
  );
};

export const loadPinnedMessagesMap = (
  username: string
): Record<string, PinnedMessageType[]> => {
  if (!username) return {};
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${username}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const result: Record<string, PinnedMessageType[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        result[k] = (v as PinnedMessageType[]).slice(0, MAX_PINNED_MESSAGES);
      }
    }
    return result;
  } catch {
    return {};
  }
};

export const savePinnedMessagesMap = (
  username: string,
  map: Record<string, PinnedMessageType[]>
): void => {
  if (!username) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${username}`, JSON.stringify(map));
  } catch {
  }
};
