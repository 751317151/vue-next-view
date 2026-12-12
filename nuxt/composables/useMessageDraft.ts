export interface MessageDraft {
  name: string;
  text: string;
}

export interface MessageDraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const MESSAGE_DRAFT_KEY = 'message-letter-draft-v1';

const resolveStorage = (provided?: MessageDraftStorage): MessageDraftStorage | undefined => {
  if (provided) return provided;
  if (typeof window === 'undefined') return undefined;
  return window.localStorage;
};

/** Drafts live in this browser only; they are never sent to the message API. */
export const readMessageDraft = (provided?: MessageDraftStorage): MessageDraft | null => {
  try {
    const raw = resolveStorage(provided)?.getItem(MESSAGE_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = parsed as Record<string, unknown>;
    if (typeof candidate.name !== 'string' || typeof candidate.text !== 'string'
      || candidate.name.length > 20 || candidate.text.length > 500 || !candidate.text.trim()) return null;
    return { name: candidate.name, text: candidate.text };
  } catch {
    return null;
  }
};

export const saveMessageDraft = (draft: MessageDraft, provided?: MessageDraftStorage): boolean => {
  try {
    const store = resolveStorage(provided);
    if (!store || draft.name.length > 20 || draft.text.length > 500 || !draft.text.trim()) return false;
    store.setItem(MESSAGE_DRAFT_KEY, JSON.stringify({ name: draft.name, text: draft.text }));
    return true;
  } catch {
    return false;
  }
};

export const clearMessageDraft = (provided?: MessageDraftStorage): boolean => {
  try {
    const store = resolveStorage(provided);
    if (!store) return false;
    store.removeItem(MESSAGE_DRAFT_KEY);
    return true;
  } catch {
    return false;
  }
};
