/**
 * Zero-dependency scholarly HTML sanitizer for Al-Wahyain (SEC-02).
 *
 * Strips executable / active content (<script>, <iframe>, <object>, <embed>,
 * <form>, <link>, <meta>, <style>, <svg>, <math>, etc.), inline event handlers
 * (on*), inline styles, and dangerous URI schemes (javascript:, vbscript:, data:)
 * while preserving safe formatting tags, attributes, and QCF glyph codes.
 */

const BLOCK_STRIP_TAGS = [
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'svg',
  'math',
  'noscript',
  'template',
  'head',
  'title',
  'textarea',
  'xmp',
  'noembed',
  'noframes',
  'plaintext',
];

const VOID_TAGS = new Set(['br', 'hr']);

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'hr',
  'span',
  'div',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'small',
  'mark',
  'sup',
  'sub',
  'code',
  'pre',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'a',
  'button',
]);

const GLOBAL_ALLOWED_ATTRS = new Set([
  'class',
  'dir',
  'lang',
  'title',
  'id',
  'role',
  'aria-label',
  'aria-hidden',
]);

/**
 * Escapes HTML special characters for safe interpolation into attributes or text.
 */
export function escapeHtml(value: string): string {
  if (!value) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Decodes HTML character references and strips control/whitespace characters
 * solely for inspecting URI schemes against obfuscated javascript:/data:/vbscript: payloads.
 */
function normalizeUriForSchemeCheck(rawUri: string): string {
  return rawUri
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '')
    .replace(/&newline;/gi, '')
    .replace(/[\u0000-\u0020\u007f\s]+/g, '')
    .toLowerCase();
}

/**
 * Validates that a link href uses a safe scheme (https:, http:, mailto:, or #anchor).
 */
function isSafeHref(rawHref: string): boolean {
  const normalized = normalizeUriForSchemeCheck(rawHref);
  if (!normalized) return false;

  if (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:') ||
    normalized.startsWith('file:') ||
    normalized.startsWith('blob:')
  ) {
    return false;
  }

  if (
    normalized.startsWith('https://') ||
    normalized.startsWith('http://') ||
    normalized.startsWith('mailto:') ||
    normalized.startsWith('#')
  ) {
    return true;
  }

  // Allow relative paths that do not specify an unknown protocol or protocol-relative //
  if (normalized.startsWith('/') && !normalized.startsWith('//')) {
    return true;
  }

  return !normalized.includes(':');
}

function sanitizeAttributes(tagName: string, rawAttrs: string): string {
  const cleanAttrs: string[] = [];
  let hasTargetBlank = false;
  let hasTypeAttr = false;

  const attrRegex = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;

  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const attrName = match[1].toLowerCase();
    const attrVal = match[2] ?? match[3] ?? match[4] ?? '';

    // Never allow inline event handlers or inline style/executable attributes
    if (
      attrName.startsWith('on') ||
      attrName === 'style' ||
      attrName === 'srcdoc' ||
      attrName === 'formaction' ||
      attrName === 'action' ||
      attrName === 'xlink:href'
    ) {
      continue;
    }

    const isDataAttr = /^data-[a-z0-9_-]+$/.test(attrName);
    const isGlobalAttr = GLOBAL_ALLOWED_ATTRS.has(attrName) || isDataAttr;

    if (isGlobalAttr) {
      cleanAttrs.push(`${attrName}="${escapeHtml(attrVal)}"`);
      continue;
    }

    if (tagName === 'a') {
      if (attrName === 'href') {
        if (isSafeHref(attrVal)) {
          cleanAttrs.push(`href="${escapeHtml(attrVal.trim())}"`);
        }
        continue;
      }
      if (attrName === 'target') {
        if (attrVal === '_blank') {
          hasTargetBlank = true;
          cleanAttrs.push('target="_blank"');
        }
        continue;
      }
      if (attrName === 'rel') {
        // Handled cleanly below when target="_blank" is present
        continue;
      }
    }

    if (tagName === 'button' && attrName === 'type') {
      hasTypeAttr = true;
      cleanAttrs.push('type="button"');
      continue;
    }

    if ((tagName === 'th' || tagName === 'td') && (attrName === 'colspan' || attrName === 'rowspan')) {
      const n = parseInt(attrVal, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 100) {
        cleanAttrs.push(`${attrName}="${n}"`);
      }
      continue;
    }

    if (tagName === 'th' && attrName === 'scope') {
      if (['col', 'row', 'colgroup', 'rowgroup'].includes(attrVal.toLowerCase())) {
        cleanAttrs.push(`scope="${attrVal.toLowerCase()}"`);
      }
    }
  }

  if (tagName === 'a' && hasTargetBlank) {
    cleanAttrs.push('rel="noopener noreferrer"');
  }

  if (tagName === 'button' && !hasTypeAttr) {
    cleanAttrs.push('type="button"');
  }

  return cleanAttrs.length > 0 ? ' ' + cleanAttrs.join(' ') : '';
}

const PAIRED_DANGEROUS_RE = new RegExp(
  `<(${BLOCK_STRIP_TAGS.join('|')})\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>`,
  'gi'
);
const UNCLOSED_DANGEROUS_RE = new RegExp(
  `<(${BLOCK_STRIP_TAGS.join('|')})\\b[^>]*>[\\s\\S]*$`,
  'gi'
);
const SELF_DANGEROUS_RE = new RegExp(
  `<\\/?(${BLOCK_STRIP_TAGS.join('|')})\\b[^>]*\\/?>`,
  'gi'
);

/**
 * Sanitizes an HTML string using a strict scholarly tag & attribute allowlist.
 * Preserves Unicode text and numeric/named character entities (including QCF glyphs).
 */
export function sanitizeHtml(dirty: string | null | undefined): string {
  if (!dirty) return '';
  const input = String(dirty);

  // Fast path: plain text, QCF PUA Unicode glyphs, or character entities with zero tags
  if (!input.includes('<')) {
    return input;
  }

  // 1. Remove comments, DOCTYPE, CDATA, and XML processing instructions
  let cleaned = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!(?:DOCTYPE|\[CDATA\[)[\s\S]*?>/gi, '')
    .replace(/<\?[\s\S]*?\?>/g, '');

  // 2. Iteratively strip dangerous container blocks and their inner content
  let prev = '';
  let guard = 0;
  while (cleaned !== prev && guard < 8) {
    prev = cleaned;
    cleaned = cleaned
      .replace(PAIRED_DANGEROUS_RE, '')
      .replace(UNCLOSED_DANGEROUS_RE, '')
      .replace(SELF_DANGEROUS_RE, '');
    guard++;
  }

  // 3. Tokenize all remaining HTML tags against the strict allowlist
  const resultParts: string[] = [];
  const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)(\s[^<>]*?)?\s*\/?>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      // Escape any stray '<' in the text slice between valid tags
      resultParts.push(cleaned.slice(lastIndex, match.index).replace(/</g, '&lt;'));
    }

    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const rawAttrs = match[2] || '';
    const isClosing = fullTag.startsWith('</');

    if (ALLOWED_TAGS.has(tagName)) {
      if (isClosing) {
        if (!VOID_TAGS.has(tagName)) {
          resultParts.push(`</${tagName}>`);
        }
      } else if (VOID_TAGS.has(tagName)) {
        resultParts.push(`<${tagName}${sanitizeAttributes(tagName, rawAttrs)} />`);
      } else {
        resultParts.push(`<${tagName}${sanitizeAttributes(tagName, rawAttrs)}>`);
      }
    }

    lastIndex = tagRegex.lastIndex;
  }

  if (lastIndex < cleaned.length) {
    // Escape any unclosed trailing '<script...' fragment
    resultParts.push(cleaned.slice(lastIndex).replace(/</g, '&lt;'));
  }

  return resultParts.join('');
}
