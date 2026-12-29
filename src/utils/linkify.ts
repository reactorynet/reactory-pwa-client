/**
 * URL auto-linking (pure text tokeniser).
 * ======================================
 *
 * Shared by the rich-content pipelines in `useContentRender` and by plain-text
 * surfaces such as the Workflow Task Queue titles, where bare URLs are common.
 *
 * The helpers below detect URLs in *text* only and leave everything that is
 * already a link alone.
 */
export interface TextLinkPart {
  type: 'text' | 'link';
  /** Literal text to display; for links this is the URL as authored. */
  value: string;
  /** Fully qualified destination (only set for `link` parts). */
  href?: string;
}

/**
 * Bare URLs accepted by the auto-linker.
 *
 * `http(s)://` and `www.` are the two forms that are unambiguous in prose.
 * The character class stops at whitespace, markup delimiters and quotes so a
 * URL inside an attribute or a code span can never be picked up from here.
 */
const URL_AUTOLINK_PATTERN = /(?:\bhttps?:\/\/|\bwww\.)[^\s<>"'`]+/gi;

/**
 * Removes sentence punctuation and unbalanced closing brackets that the URL
 * character class happily swallows: `see https://example.com.` must link only
 * `https://example.com`, and `(https://example.com/a_(b))` must keep the inner
 * bracket pair while dropping the wrapper.
 */
export const trimUrlToken = (raw: string): string => {
  let url = raw || '';
  for (;;) {
    const before = url;
    url = url.replace(/[.,;:!?*]+$/, '');

    const last = url[url.length - 1];
    const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
    if (last && pairs[last]) {
      const open = pairs[last];
      const opened = url.split(open).length - 1;
      const closed = url.split(last).length - 1;
      if (closed > opened) url = url.slice(0, -1);
    }

    if (url === before) return url;
  }
};

/**
 * Resolves a matched token to a usable href, or `null` when it is not a real
 * URL (e.g. a lone `https://`).
 */
const resolveHref = (token: string): string | null => {
  const href = /^www\./i.test(token) ? `https://${token}` : token;
  try {
    const parsed = new URL(href);
    if (!parsed.hostname) return null;
    return href;
  } catch {
    return null;
  }
};

/** True when the text contains at least one bare URL. */
export const hasTextLinks = (text: string): boolean =>
  Boolean(text) && /(?:\bhttps?:\/\/|\bwww\.)/i.test(text);

/**
 * Splits a plain-text run into literal text and link parts.
 *
 * Always returns at least one part for non-empty input, so callers can use
 * `parts.some(type === 'link')` to decide whether anything changed.
 */
export const splitTextLinks = (text: string): TextLinkPart[] => {
  if (!text) return [];

  const parts: TextLinkPart[] = [];
  const pattern = new RegExp(URL_AUTOLINK_PATTERN.source, 'gi');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const token = trimUrlToken(match[0]);
    const href = resolveHref(token);

    // Not a usable URL — leave the token in the surrounding text run.
    if (!href || !token) continue;

    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    parts.push({ type: 'link', value: token, href });
    lastIndex = match.index + token.length;
    // Continue after the consumed token; any trimmed punctuation is treated as
    // trailing text rather than being skipped or linked.
    pattern.lastIndex = lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return parts.length > 0 ? parts : [{ type: 'text', value: text }];
};
