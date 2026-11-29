import { parseArgs } from 'node:util';

const kinds = {
  message: { table: 'messages', columns: 'id, name, text, emoji, created_at AS createdAt, status' },
  comment: { table: 'article_comments', columns: 'id, article_slug AS articleSlug, parent_id AS parentId, name, text, created_at AS createdAt, status, like_count AS likeCount' },
};
const actions = ['list', 'inspect', 'hide', 'restore', 'backup'];
const idPattern = /^[a-z0-9-]{6,80}$/i;
const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const quote = (value) => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
const fail = (message) => { throw new Error(message); };

export const parseCommunityArgs = (args) => {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, strict: true, options: {
    help: { type: 'boolean', short: 'h' },
    local: { type: 'boolean' }, remote: { type: 'boolean' }, apply: { type: 'boolean' },
    config: { type: 'string' }, kind: { type: 'string' }, id: { type: 'string' }, outcome: { type: 'string' },
    article: { type: 'string' }, status: { type: 'string' }, limit: { type: 'string' }, before: { type: 'string' },
  } });
  if (values.help || positionals[0] === 'help') return { help: true };
  const reports = positionals[0] === 'reports';
  const action = reports ? 'reports-' + (positionals[1] ?? '') : positionals[0];
  if (reports ? positionals.length !== 2 || !['reports-list', 'reports-inspect', 'reports-resolve'].includes(action)
    : positionals.length !== 1 || !actions.includes(action)) fail('Choose list, inspect, hide, restore, backup, or reports list|inspect|resolve. Use --help for examples.');
  if (values.local && values.remote) fail('Choose either --local or --remote.');
  if (values.config !== undefined && !values.config.trim()) fail('--config cannot be empty.');
  const allowed = new Set(['config', 'local', 'remote']);
  if (reports) {
    if (action === 'reports-list') ['status', 'limit', 'before'].forEach((key) => allowed.add(key));
    if (['reports-inspect', 'reports-resolve'].includes(action)) allowed.add('id');
    if (action === 'reports-resolve') { allowed.add('outcome'); allowed.add('apply'); }
    for (const key of Object.keys(values)) if (!allowed.has(key)) fail('--' + key + ' is not valid for reports ' + action.slice(8) + '.');
    const options = { action, mode: values.remote ? 'remote' : 'local', config: values.config, apply: values.apply === true };
    if (action === 'reports-list') {
      options.status = values.status ?? 'pending';
      if (!['all', 'pending', 'resolved', 'dismissed'].includes(options.status)) fail('--status must be all, pending, resolved, or dismissed.');
      if (values.limit !== undefined && !/^[1-9]\d?$|^100$/.test(values.limit)) fail('--limit must be an integer from 1 to 100.');
      options.limit = Number(values.limit ?? 20);
      if (values.before !== undefined) options.cursor = decodeReportCursor(values.before, options);
    } else {
      if (!idPattern.test(values.id ?? '')) fail('--id must be an exact report ID (6–80 letters, digits or hyphens).');
      options.id = values.id;
      if (action === 'reports-resolve') {
        options.outcome = values.outcome;
        if (!['resolved', 'dismissed'].includes(options.outcome)) fail('--outcome must be resolved or dismissed.');
      }
    }
    return options;
  }
  if (action !== 'backup') allowed.add('kind');
  if (action === 'list') ['article', 'status', 'limit', 'before'].forEach((key) => allowed.add(key));
  if (['inspect', 'hide', 'restore'].includes(action)) ['article', 'id'].forEach((key) => allowed.add(key));
  if (['hide', 'restore'].includes(action)) allowed.add('apply');
  for (const key of Object.keys(values)) if (!allowed.has(key)) fail('--' + key + ' is not valid for ' + action + '.');
  const options = { action, mode: values.remote ? 'remote' : 'local', config: values.config, apply: values.apply === true };
  if (action === 'backup') return options;
  if (!Object.hasOwn(kinds, values.kind ?? '')) fail('--kind must be message or comment.');
  options.kind = values.kind;
  if (values.article !== undefined) {
    if (options.kind !== 'comment') fail('--article is only valid for comments.');
    if (!values.article || values.article.length > 160 || /[\s/\\\u0000-\u001f\u007f]/.test(values.article)) fail('--article must be an exact article slug.');
    options.article = values.article;
  }
  if (action !== 'list') {
    if (!idPattern.test(values.id ?? '')) fail('--id must be an exact record ID (6–80 letters, digits or hyphens).');
    options.id = values.id;
    if (options.kind === 'comment' && !options.article) fail('Comment inspection and moderation require --article.');
  } else {
    options.status = values.status ?? 'all';
    if (!['all', 'visible', 'hidden'].includes(options.status)) fail('--status must be all, visible, or hidden.');
    if (values.limit !== undefined && !/^[1-9]\d?$|^100$/.test(values.limit)) fail('--limit must be an integer from 1 to 100.');
    options.limit = Number(values.limit ?? 20);
    if (values.before !== undefined) options.cursor = decodeCursor(values.before, options);
  }
  return options;
};

const reportScope = (options) => [1, 'reports', options.status];
export const encodeReportCursor = (options, record) => Buffer.from(JSON.stringify([
  ...reportScope(options), record.createdAt, record.id,
]), 'utf8').toString('base64url');
const decodeReportCursor = (input, options) => {
  try {
    if (typeof input !== 'string' || !/^[A-Za-z0-9_-]{1,2048}$/.test(input)) throw new Error();
    const bytes = Buffer.from(input, 'base64url');
    if (bytes.toString('base64url') !== input) throw new Error();
    const decoded = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(decoded) || decoded.length !== 5 || JSON.stringify(decoded.slice(0, 3)) !== JSON.stringify(reportScope(options))) throw new Error();
    const [, , , createdAt, id] = decoded;
    if (typeof createdAt !== 'string' || !isoPattern.test(createdAt) || !Number.isFinite(Date.parse(createdAt))
      || new Date(createdAt).toISOString() !== createdAt || typeof id !== 'string' || !idPattern.test(id)) throw new Error();
    return { createdAt, id };
  } catch { fail('--before is invalid or belongs to a different report status filter.'); }
};

const reportColumns = 'id, target_kind AS targetKind, target_id AS targetId, article_slug AS articleSlug, reason, created_at AS createdAt, status, resolved_at AS resolvedAt';
export const reportSelect = (options) => {
  const filters = [];
  let columns = reportColumns;
  if (options.action === 'reports-inspect') columns += ', details';
  if (options.action !== 'reports-list') filters.push('id = ' + quote(options.id));
  else {
    if (options.status !== 'all') filters.push('status = ' + quote(options.status));
    if (options.cursor) filters.push('(created_at, id) < (' + quote(options.cursor.createdAt) + ', ' + quote(options.cursor.id) + ')');
  }
  return 'SELECT ' + columns + ' FROM community_reports' + (filters.length ? ' WHERE ' + filters.join(' AND ') : '')
    + ' ORDER BY created_at DESC, id DESC LIMIT ' + (options.action === 'reports-list' ? options.limit + 1 : 1) + ';';
};

export const reportPage = (options, rows) => {
  const records = rows.slice(0, options.limit);
  return { records, nextCursor: rows.length > options.limit ? encodeReportCursor(options, records.at(-1)) : null };
};

/** A pending-only compare-and-set; report details and source hashes are never changed. */
export const reportResolution = (options, record) => {
  if (!record || record.id !== options.id) fail('Report was not found in the selected scope.');
  if (!['pending', 'resolved', 'dismissed'].includes(record.status)) fail('Unknown report status; refusing to replace it.');
  if (record.status !== 'pending') return { changed: false, nextStatus: record.status, sql: null };
  const filters = ['id = ' + quote(options.id), "status = 'pending'", 'created_at = ' + quote(record.createdAt),
    'target_kind = ' + quote(record.targetKind), 'target_id = ' + quote(record.targetId), 'reason = ' + quote(record.reason)];
  if (record.articleSlug == null) filters.push('article_slug IS NULL');
  else filters.push('article_slug = ' + quote(record.articleSlug));
  const sql = 'UPDATE community_reports SET status = ' + quote(options.outcome) + ', resolved_at = ' + quote(new Date().toISOString())
    + ' WHERE ' + filters.join(' AND ') + ' RETURNING ' + reportColumns + ';';
  return { changed: true, nextStatus: options.outcome, sql };
};

const scope = (options) => [1, options.kind, options.status, options.article ?? null];
export const encodeCommunityCursor = (options, record) => Buffer.from(JSON.stringify([
  ...scope(options), record.createdAt, record.id,
]), 'utf8').toString('base64url');
const decodeCursor = (input, options) => {
  try {
    if (typeof input !== 'string' || !/^[A-Za-z0-9_-]{1,2048}$/.test(input)) throw new Error();
    const bytes = Buffer.from(input, 'base64url');
    if (bytes.toString('base64url') !== input) throw new Error();
    const decoded = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(decoded) || decoded.length !== 6 || JSON.stringify(decoded.slice(0, 4)) !== JSON.stringify(scope(options))) throw new Error();
    const [, , , , createdAt, id] = decoded;
    if (typeof createdAt !== 'string' || !isoPattern.test(createdAt) || !Number.isFinite(Date.parse(createdAt))
      || new Date(createdAt).toISOString() !== createdAt || typeof id !== 'string' || !idPattern.test(id)) throw new Error();
    return { createdAt, id };
  } catch { fail('--before is invalid or belongs to different kind/status/article filters.'); }
};

export const communitySelect = (options) => {
  const { table, columns } = kinds[options.kind];
  const filters = [];
  if (options.article) filters.push('article_slug = ' + quote(options.article));
  if (options.action !== 'list') filters.push('id = ' + quote(options.id));
  else {
    if (options.status !== 'all') filters.push('status = ' + quote(options.status));
    if (options.cursor) filters.push('(created_at, id) < (' + quote(options.cursor.createdAt) + ', ' + quote(options.cursor.id) + ')');
  }
  return 'SELECT ' + columns + ' FROM ' + table + (filters.length ? ' WHERE ' + filters.join(' AND ') : '')
    + ' ORDER BY created_at DESC, id DESC LIMIT ' + (options.action === 'list' ? options.limit + 1 : 1) + ';';
};

export const communityPage = (options, rows) => {
  const records = rows.slice(0, options.limit);
  return { records, nextCursor: rows.length > options.limit ? encodeCommunityCursor(options, records.at(-1)) : null };
};

/** A compare-and-set update: a concurrent retraction or moderation never becomes an insert. */
export const communityMutation = (options, record) => {
  if (!record || record.id !== options.id || (options.kind === 'comment' && record.articleSlug !== options.article)) fail('Record was not found in the selected scope.');
  if (!['visible', 'hidden'].includes(record.status)) fail('Unknown record status; refusing to replace it.');
  const nextStatus = options.action === 'hide' ? 'hidden' : options.action === 'restore' ? 'visible' : fail('Not a moderation action.');
  if (record.status === nextStatus) return { changed: false, nextStatus, sql: null };
  const { table, columns } = kinds[options.kind];
  const filters = ['id = ' + quote(options.id), 'status = ' + quote(record.status),
    'created_at = ' + quote(record.createdAt), 'name = ' + quote(record.name), 'text = ' + quote(record.text)];
  if (options.kind === 'comment') filters.push('article_slug = ' + quote(options.article), 'parent_id IS ' + quote(record.parentId));
  else filters.push('emoji = ' + quote(record.emoji));
  return { changed: true, nextStatus, sql: 'UPDATE ' + table + ' SET status = ' + quote(nextStatus) + ' WHERE '
    + filters.join(' AND ') + ' RETURNING ' + columns + ';' };
};

/** Wrangler --json is checked before any operation is reported as successful. */
export const communityQueryResults = (output) => {
  let blocks;
  try { blocks = JSON.parse(output); } catch { fail('Wrangler did not return valid JSON. No success can be confirmed.'); }
  if (!Array.isArray(blocks) || !blocks.length || blocks.some((block) => block.success !== true || !Array.isArray(block.results))) {
    fail('D1 did not confirm a successful query. Reinspect the record before retrying a write.');
  }
  return blocks.flatMap((block) => block.results);
};
