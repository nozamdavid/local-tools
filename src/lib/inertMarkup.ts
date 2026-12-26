/**
 * Lightweight, zero-dependency inert markup sanitization utilities.
 * Enforces authoritative privacy boundaries on imported markup (MHTML, HTML, CSS, OOXML .rels).
 */

/**
 * Unescapes CSS escape sequences (\xx hex and \char) in CSS strings and URLs.
 */
export function unescapeCss(str: string): string {
  return str.replace(/\\(?:([0-9a-fA-F]{1,6})\s?|([^0-9a-fA-F\r\n]))/g, (_match, hex, char) => {
    if (hex) {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    }
    return char || '';
  });
}

/**
 * Checks if a URL is safe to retain in standalone/local rendering (data, blob, or internal hash).
 */
export function isSafeDataOrBlobUrl(url: string): boolean {
  const clean = unescapeCss(url.trim());
  return (
    /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(clean) ||
    /^data:(?:text\/css|font\/[^;]+);base64,/i.test(clean) ||
    clean.startsWith('blob:') ||
    clean.startsWith('#')
  );
}

/**
 * Robustly neutralizes closing style tag variants in user CSS to prevent rawtext HTML breakout.
 * Handles </style>, </style >, </style\t>, </style\n>, </style/x>, and </style attr="foo">.
 * Turning </style into <\/style keeps the HTML parser inside RAWTEXT mode, while CSS parsers
 * treat \/ as an escaped forward slash character.
 */
export function escapeStyleTagBreakout(css: string): string {
  return css.replace(/<\s*\/\s*style\b/gi, '<\\/style');
}

/**
 * Strips active scripts, meta-refresh, base elements, forms, frames, and outbound link navigation
 * from editable sample HTML to prevent privacy leaks and unintended redirects.
 */
export function sanitizeSampleHtml(html: string): string {
  if (typeof document !== 'undefined') {
    const template = document.createElement('template');
    template.innerHTML = html;
    sanitizeSampleFragment(template.content);
    return template.innerHTML;
  }

  // Keep the string path for standalone Node verification.
  let clean = html;

  // 1. Strip script elements
  clean = clean.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  clean = clean.replace(/<script\b[^>]*\/>/gi, '');

  // 2. Strip base and meta refresh
  clean = clean.replace(/<base\b[^>]*>/gi, '');
  clean = clean.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '');

  // 3. Strip forms and frame/embedded elements
  clean = clean.replace(
    /<(?:iframe|frame|frameset|object|embed|applet|form)\b[^>]*>.*?<\/(?:iframe|frame|frameset|object|embed|applet|form)>/gis,
    '',
  );
  clean = clean.replace(/<(?:iframe|frame|frameset|object|embed|applet|form)\b[^>]*>/gi, '');

  // 4. Strip inline event handlers
  clean = clean.replace(/\s+on[a-zA-Z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // 5. Neutralize outbound navigation on links (preserve local hash anchors)
  clean = clean.replace(/(<(?:a|area)(?=[\s/>]))((?:[^>"']|"[^"]*"|'[^']*')*)>/gi, (_match, tag, attrs: string) => {
    const safeAttrs = attrs.replace(
      /\s+([^\s/=>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
      (attr, name: string, doubleQuoted, singleQuoted, unquoted) => {
        name = name.toLowerCase();
        if (name === 'target' || name === 'ping') return '';
        if (name !== 'href' && name !== 'xlink:href') return attr;
        const href = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
        return href.startsWith('#') ? attr : ` ${name}="#"`;
      },
    );
    return `${tag}${safeAttrs}>`;
  });

  return clean;
}

function sanitizeSampleFragment(fragment: DocumentFragment): void {
  // A sandboxed document parses noscript contents as markup.
  for (const element of fragment.querySelectorAll('script, noscript, base, iframe, frame, frameset, object, embed, applet, form')) {
    element.remove();
  }
  for (const element of fragment.querySelectorAll('*')) {
    if (element.localName === 'meta' && element.getAttribute('http-equiv')?.trim().toLowerCase() === 'refresh') {
      element.remove();
      continue;
    }
    for (const attr of Array.from(element.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) element.removeAttributeNode(attr);
    }
    if (element.localName === 'a' || element.localName === 'area') {
      element.removeAttribute('target');
      element.removeAttribute('ping');
      for (const name of ['href', 'xlink:href']) {
        const href = element.getAttribute(name);
        if (href === null) continue;
        // Bare fragments in srcdoc resolve against the embedding page's URL.
        element.setAttribute(name, `about:srcdoc${href.startsWith('#') ? href : '#'}`);
      }
    }
    if (element instanceof HTMLTemplateElement) sanitizeSampleFragment(element.content);
  }
}

/** Functions that accept a bare string as an image or resource URL. */
const CSS_STRING_URL_FUNCTIONS = new Set(['image-set', '-webkit-image-set', 'image', 'cross-fade', '-webkit-cross-fade']);

/** Serializes a URL so its content cannot end the CSS string or the surrounding style element. */
function quoteCssUrl(url: string): string {
  // eslint-disable-next-line no-control-regex
  return `url("${url.replace(/["\\<>\u0000-\u001f\u007f]/g, (char) => `\\${char.charCodeAt(0).toString(16)} `)}")`;
}

function skipCssSpace(css: string, index: number): number {
  for (;;) {
    while (index < css.length && /\s/.test(css[index])) index++;
    if (!css.startsWith('/*', index)) return index;
    const end = css.indexOf('*/', index + 2);
    index = end < 0 ? css.length : end + 2;
  }
}

/** Reads a quoted string. An unescaped newline or a missing end quote leaves `value` undefined. */
function readCssString(css: string, start: number): { end: number; value?: string } {
  const quote = css[start];
  for (let index = start + 1; index < css.length; index++) {
    const char = css[index];
    if (char === '\\') index++;
    else if (char === quote) return { end: index + 1, value: unescapeCss(css.slice(start + 1, index).replace(/\\\n/g, '')) };
    else if (char === '\n') return { end: index };
  }
  return { end: css.length };
}

function readCssIdentifier(css: string, start: number): number {
  let index = start;
  while (index < css.length) {
    const escape = /^\\(?:[0-9a-f]{1,6}\s?|[^\n])/i.exec(css.slice(index, index + 9));
    if (escape) index += escape[0].length;
    else if (/[\w-]/.test(css[index]) || css.charCodeAt(index) > 0x7f) index++;
    else break;
  }
  return index;
}

/** Reads the arguments after `url(`. Anything other than one plain URL leaves `value` undefined. */
function readCssUrl(css: string, start: number): { end: number; value?: string } {
  let index = start;
  while (index < css.length && /\s/.test(css[index])) index++;
  let value: string | undefined;
  let valid = true;
  if (css[index] === '"' || css[index] === "'") {
    const string = readCssString(css, index);
    index = string.end;
    value = string.value;
    while (index < css.length && /\s/.test(css[index])) index++;
  } else {
    const from = index;
    while (index < css.length && css[index] !== ')') index += css[index] === '\\' ? 2 : 1;
    const raw = css.slice(from, index).trim();
    valid = !/["'(]|\s/.test(raw.replace(/\\(?:[0-9a-f]{1,6}\s?|.)/gi, ''));
    value = unescapeCss(raw);
  }
  if (css[index] !== ')') {
    valid = false;
    while (index < css.length && css[index] !== ')') index += css[index] === '\\' ? 2 : 1;
  }
  return { end: Math.min(css.length, index + 1), value: valid ? value?.trim() : undefined };
}

/**
 * Neutralizes external @import rules and external URL references in CSS text.
 * It tokenizes the input, because URLs can hide behind escapes, quotes, comments and
 * functions such as image-set(). Anything it cannot read as a plain URL is removed.
 */
export function sanitizeCssText(cssText: string, resolveUrl?: (url: string) => string): string {
  // The same preprocessing a CSS parser applies, so both see identical string boundaries.
  const css = cssText.replace(/\r\n?|\f/g, '\n');
  const functions: string[] = [];
  let result = '';
  let index = 0;

  const safeUrl = (url: string | undefined): string => {
    if (url === undefined || url.includes('\\')) return 'none';
    if (resolveUrl) return quoteCssUrl(resolveUrl(url));
    return isSafeDataOrBlobUrl(url) ? quoteCssUrl(url) : 'none';
  };

  while (index < css.length) {
    const char = css[index];

    if (css.startsWith('/*', index)) {
      const end = css.indexOf('*/', index + 2);
      if (end < 0) break;
      result += css.slice(index, end + 2);
      index = end + 2;
      continue;
    }

    if (css.startsWith('<!--', index)) {
      result += '<!--';
      index += 4;
      continue;
    }

    if (char === '"' || char === "'") {
      const string = readCssString(css, index);
      if (CSS_STRING_URL_FUNCTIONS.has(functions.at(-1) ?? '')) result += safeUrl(string.value);
      else result += css.slice(index, string.end);
      index = string.end;
      continue;
    }

    if (char === '@') {
      const nameEnd = readCssIdentifier(css, index + 1);
      if (unescapeCss(css.slice(index + 1, nameEnd)).toLowerCase() !== 'import') {
        result += css.slice(index, Math.max(nameEnd, index + 1));
        index = Math.max(nameEnd, index + 1);
        continue;
      }
      index = skipCssSpace(css, nameEnd);
      let target: { end: number; value?: string } = { end: index };
      if (css[index] === '"' || css[index] === "'") target = readCssString(css, index);
      else {
        const functionEnd = readCssIdentifier(css, index);
        if (css[functionEnd] === '(' && unescapeCss(css.slice(index, functionEnd)).toLowerCase() === 'url') {
          target = readCssUrl(css, functionEnd + 1);
        }
      }
      index = target.end;
      const mediaStart = index;
      while (index < css.length && !/[;{}\n]/.test(css[index])) index++;
      const media = css.slice(mediaStart, index).trim();
      if (css[index] === ';') index++;
      const resolved = target.value && resolveUrl ? resolveUrl(target.value) : '';
      const allowed = resolved && resolved !== 'none' && !resolved.startsWith('about:blank') && !/["'\\]|url|\/\*/i.test(media);
      result += allowed ? `@import ${quoteCssUrl(resolved)}${media ? ` ${media}` : ''};` : '/* @import blocked */';
      continue;
    }

    const identifierEnd = readCssIdentifier(css, index);
    if (identifierEnd > index) {
      const identifier = css.slice(index, identifierEnd);
      if (css[identifierEnd] !== '(') {
        result += identifier;
        index = identifierEnd;
        continue;
      }
      const name = unescapeCss(identifier).toLowerCase();
      if (name === 'url' || name === 'src') {
        const url = readCssUrl(css, identifierEnd + 1);
        result += safeUrl(url.value);
        index = url.end;
        continue;
      }
      // Substitution would let a custom property supply the URL string after sanitizing.
      const substituted = /^(?:var|env|attr|if|inherit|--.*)$/.test(name) && functions.some((item) => CSS_STRING_URL_FUNCTIONS.has(item));
      result += `${substituted ? 'blocked' : identifier}(`;
      functions.push(name);
      index = identifierEnd + 1;
      continue;
    }

    if (char === '(') functions.push('');
    else if (char === ')') functions.pop();
    result += char;
    index++;
  }

  return result;
}

const LEADING_COMMENTS = String.raw`(?:[\t\n\f\r ]|<!--(?!-?>)(?:(?!--!?>)[\s\S])*--!?>)*`;
const TAG_ATTRIBUTES =
  String.raw`(?:[\t\n\f\r ]+[^\s"'<>/=]+(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"[^"]*"|'[^']*'|[^\s"'=<>` + '`' + String.raw`]+))?)*[\t\n\f\r ]*`;
const DOCTYPE_PREFIX = new RegExp(`^\\ufeff?${LEADING_COMMENTS}<!doctype[^>]*>`, 'i');
const HEAD_PREFIX = new RegExp(
  `^\\ufeff?${LEADING_COMMENTS}(?:<!doctype[^>]*>${LEADING_COMMENTS})?(?:<html${TAG_ATTRIBUTES}>${LEADING_COMMENTS})?<head${TAG_ATTRIBUTES}>`,
  'i',
);

/**
 * Inserts markup before anything else in the document head can load.
 * It only trusts a head tag reached through comments, a doctype and an html tag. Any other
 * document gets the markup straight after its doctype, where the HTML parser opens the head itself.
 */
export function insertFirstInHead(html: string, markup: string): string {
  const prefix = HEAD_PREFIX.exec(html)?.[0] ?? DOCTYPE_PREFIX.exec(html)?.[0] ?? '';
  return `${prefix}${prefix ? '\n  ' : ''}${markup}${html.slice(prefix.length)}`;
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * Safely parses and neutralizes external relationships in Office (.docx, .pptx) .rels files.
 * Replaces external images with transparent 1x1 PNG data URIs.
 * Neutralizes external hyperlinks to safe inert '#' targets while preserving visible text.
 * Strictly preserves internal image targets (e.g. media/image1.png).
 */
export function neutralizeOfficeRels(relsXml: string): string {
  // Strip external DTD and entity declarations
  const cleanXml = relsXml
    .replace(/<!DOCTYPE\s+[^>[]+(?:\[[\s\S]*?\])?\s*>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '');

  // 1. Browser XML DOM parser if available
  if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(cleanXml, 'application/xml');
      const parseError = xmlDoc.querySelector('parsererror');
      if (!parseError) {
        const rels = xmlDoc.getElementsByTagName('Relationship');
        for (let i = 0; i < rels.length; i++) {
          const rel = rels[i];
          const targetMode = (rel.getAttribute('TargetMode') || '').toLowerCase();
          const target = (rel.getAttribute('Target') || '').trim();
          const type = (rel.getAttribute('Type') || '').toLowerCase();

          const isRemote = /^https?:|^\/\/|^ftp:|^javascript:/i.test(target);
          const isExternal = targetMode === 'external' || isRemote;

          if (isExternal) {
            if (type.includes('image')) {
              rel.setAttribute(
                'Target',
                'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAA=',
              );
              rel.removeAttribute('TargetMode');
            } else if (type.includes('hyperlink')) {
              rel.setAttribute('Target', '#');
              rel.removeAttribute('TargetMode');
            } else {
              rel.setAttribute('Target', 'about:blank#blocked-rel');
              rel.removeAttribute('TargetMode');
            }
          }
        }
        return new XMLSerializer().serializeToString(xmlDoc);
      }
    } catch {
      // Fall through to regex-based parser
    }
  }

  // 2. Regex fallback for Node/headless verification, handling single/double quotes,
  // non-self-closing tags, protocol-relative URLs, and XML entities.
  return cleanXml.replace(/<Relationship\b([^>]*?)(?:\/>|>(.*?)<\/Relationship>)/gi, (fullMatch, attrs, innerContent) => {
    const targetModeMatch = attrs.match(/TargetMode\s*=\s*(["'])(.*?)\1/i);
    const targetMode = targetModeMatch ? targetModeMatch[2].toLowerCase() : '';

    const targetMatch = attrs.match(/Target\s*=\s*(["'])(.*?)\1/i);
    const rawTarget = targetMatch ? targetMatch[2] : '';
    const decodedTarget = rawTarget.replace(/&amp;/g, '&');

    const typeMatch = attrs.match(/Type\s*=\s*(["'])(.*?)\1/i);
    const typeVal = typeMatch ? typeMatch[2].toLowerCase() : '';

    const isRemote = /^https?:|^\/\/|^ftp:|^javascript:/i.test(decodedTarget.trim());
    const isExternal = targetMode === 'external' || isRemote;

    if (!isExternal) {
      return fullMatch;
    }

    let newTarget = 'about:blank#blocked-rel';
    if (typeVal.includes('image')) {
      newTarget = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAA=';
    } else if (typeVal.includes('hyperlink')) {
      newTarget = '#';
    }

    let newAttrs = attrs.replace(/\s*TargetMode\s*=\s*(["']).*?\1/gi, '').replace(/Target\s*=\s*(["']).*?\1/gi, `Target="${newTarget}"`);

    if (!/Target\s*=/i.test(newAttrs)) {
      newAttrs += ` Target="${newTarget}"`;
    }

    if (innerContent !== undefined) {
      return `<Relationship ${newAttrs.trim()}>${innerContent}</Relationship>`;
    }
    return `<Relationship ${newAttrs.trim()}/>`;
  });
}
