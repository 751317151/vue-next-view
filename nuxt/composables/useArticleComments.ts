import type { PublicComment } from '../../server/utils/comment-store';

type CommentResponse = { comments: PublicComment[]; shared: boolean; nextCursor: string | null };
type CreatedResponse = { comment: PublicComment; deleteToken: string };

const tokenKey = (slug: string) => 'blackstar-comment-token:' + slug;

export const useArticleComments = (slug: string) => {
  const comments = ref<PublicComment[]>([]);
  const loading = ref(false);
  const loadingMore = ref(false);
  const nextCursor = ref<string | null>(null);
  const pageError = ref('');
  const submitting = ref(false);
  const shared = ref(false);
  const removingIds = ref<string[]>([]);
  const error = ref('');
  // A page can be in flight while a paper is retracted. Keep successful local
  // removals authoritative over that older snapshot, including its replies.
  const retractedIds = new Set<string>();
  const merge = (incoming: PublicComment[]) => {
    const byId = new Map(comments.value.map((comment) => [comment.id, comment]));
    for (const comment of incoming) {
      if (retractedIds.has(comment.id)) continue;
      byId.set(comment.id, comment.parentId && retractedIds.has(comment.parentId)
        ? { ...comment, parentId: null, canReply: true } : comment);
    }
    comments.value = [...byId.values()].sort((a, b) =>
      a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  };

  const load = async () => {
    // A late list response must never replace a just-published comment.
    if (loading.value || loadingMore.value || submitting.value || removingIds.value.length) return;
    loading.value = true; error.value = '';
    try {
      const result = await $fetch<CommentResponse>('/api/articles/' + encodeURIComponent(slug) + '/comments');
      comments.value = result.comments; shared.value = result.shared;
      nextCursor.value = result.nextCursor ?? null;
    } catch {
      shared.value = false;
      error.value = '评论暂时没有接上，请稍后再试。';
    } finally { loading.value = false; }
  };

  const loadMore = async (): Promise<{ added: number } | null> => {
    if (loading.value || loadingMore.value || !shared.value || !nextCursor.value) return null;
    const before = nextCursor.value;
    loadingMore.value = true; pageError.value = '';
    try {
      const result = await $fetch<CommentResponse>('/api/articles/' + encodeURIComponent(slug) + '/comments', { query: { before } });
      if (!result.shared) throw new Error('COMMENTS_UNAVAILABLE');
      const existingIds = new Set(comments.value.map((comment) => comment.id));
      merge(result.comments);
      nextCursor.value = result.nextCursor ?? null;
      return { added: comments.value.filter((comment) => !existingIds.has(comment.id)).length };
    } catch {
      pageError.value = '前面的纸条暂时没有接上，已展开的还在。再翻一次试试。';
      return null;
    } finally { loadingMore.value = false; }
  };

  const submit = async (name: string, text: string, parentId: string | null = null) => {
    if (submitting.value || loading.value || !shared.value || !text.trim()) return null;
    if (parentId && (!comments.value.some((comment) => comment.id === parentId && !comment.parentId && comment.canReply !== false) || removingIds.value.includes(parentId))) {
      error.value = '这张原评论正在收回，请先取消回复再试。';
      return null;
    }
    submitting.value = true; error.value = '';
    try {
      const result = await $fetch<CreatedResponse>('/api/articles/' + encodeURIComponent(slug) + '/comments', {
        method: 'POST', body: { name, text, parentId },
      });
      // The reply may have been promoted by a root deletion while its POST
      // response was travelling back. Keep it visible in the same place as D1.
      const comment = result.comment.parentId && !comments.value.some((candidate) => candidate.id === result.comment.parentId && !candidate.parentId)
        ? { ...result.comment, parentId: null, canReply: retractedIds.has(result.comment.parentId) }
        : result.comment;
      merge([comment]);
      try { localStorage.setItem(tokenKey(slug) + ':' + result.comment.id, result.deleteToken); } catch { /* storage may be blocked */ }
      shared.value = true;
      return comment;
    } catch (cause: unknown) {
      const response = cause as { data?: { statusMessage?: string }; statusMessage?: string };
      error.value = response.data?.statusMessage || response.statusMessage || '评论没能贴上去，请稍后再试。';
      return null;
    } finally { submitting.value = false; }
  };

  const remove = async (id: string): Promise<boolean> => {
    if (removingIds.value.includes(id) || loading.value || !shared.value) return false;
    removingIds.value = [...removingIds.value, id];
    error.value = '';
    try {
      let token = '';
      try { token = localStorage.getItem(tokenKey(slug) + ':' + id) || ''; } catch { /* storage may be blocked */ }
      if (!token) {
        error.value = '这台设备上的收回凭证不见了，纸条还在这里。';
        return false;
      }
      const result = await $fetch<{ ok?: unknown }>('/api/articles/' + encodeURIComponent(slug) + '/comments', { method: 'DELETE', body: { id, token } });
      if (result?.ok !== true) throw new Error('COMMENT_RETRACTION_NOT_CONFIRMED');
      retractedIds.add(id);
      comments.value = comments.value
        .filter((comment) => comment.id !== id)
        .map((comment) => comment.parentId === id ? { ...comment, parentId: null, canReply: true } : comment);
      try { localStorage.removeItem(tokenKey(slug) + ':' + id); } catch { /* storage may be blocked */ }
      return true;
    } catch (cause: unknown) {
      const response = cause as { data?: { statusMessage?: string }; statusMessage?: string };
      error.value = response.data?.statusMessage || response.statusMessage || '这张纸条还收不回来，请稍后再试。';
      return false;
    } finally {
      removingIds.value = removingIds.value.filter((candidate) => candidate !== id);
    }
  };

  const owns = (id: string) => {
    try { return Boolean(localStorage.getItem(tokenKey(slug) + ':' + id)); } catch { return false; }
  };

  return { comments, loading, loadingMore, nextCursor, pageError, submitting, shared, removingIds, error, load, loadMore, submit, remove, owns };
};
