import { toCanvas } from 'html-to-image';
import { sanitizeCssText } from '../../lib/inertMarkup';

const PIXEL_RATIO = 2;
/** The style attribute and the SVG attributes that accept url(...). Office drawings can set any of them. */
const URL_STYLE_ATTRIBUTE = /^(?:style|fill|stroke|filter|mask|clip-path|cursor|marker(?:-start|-mid|-end)?)$/i;

/** Off-screen holder inside a CSP-constrained iframe to guarantee no network fetches during layout. */
export function createStage(widthPx: number): { stage: HTMLDivElement; dispose: () => void } {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-same-origin');
  iframe.style.position = 'fixed';
  iframe.style.left = '-20000px';
  iframe.style.top = '0';
  iframe.style.width = `${widthPx}px`;
  iframe.style.height = '1000px';
  iframe.style.border = 'none';
  iframe.style.background = '#ffffff';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    throw new Error('Failed to establish isolated iframe stage: contentDocument is not accessible.');
  }

  doc.open();
  doc.write(`<!DOCTYPE html><html><head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';">
  </head><body style="margin:0;padding:0;background:#ffffff;color:#000000;width:${widthPx}px;">
    <div id="stage" style="width:${widthPx}px;background:#ffffff;color:#000000;"></div>
  </body></html>`);
  doc.close();

  const stage = (doc.getElementById('stage') || doc.body) as HTMLDivElement;

  return {
    stage,
    dispose: () => iframe.remove(),
  };
}

/**
 * Strips active scripts, external image references, SVG references, and outbound links from
 * rendered DOM nodes to guarantee user privacy and prevent network leaks.
 */
export function sanitizeRenderedDom(root: HTMLElement): void {
  // Remove script, noscript, base, and meta-refresh elements
  root.querySelectorAll('script, noscript, base, meta[http-equiv="refresh" i]').forEach((el) => el.remove());

  // Remove event handler attributes (onclick, onload, etc.) and external style urls
  const allElements = root.querySelectorAll('*');
  for (const el of Array.from(allElements)) {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
      if (URL_STYLE_ATTRIBUTE.test(attr.name)) {
        el.setAttribute(attr.name, sanitizeCssText(attr.value));
      }
    }
  }

  // Sanitize <style> blocks
  root.querySelectorAll('style').forEach((styleEl) => {
    styleEl.textContent = sanitizeCssText(styleEl.textContent || '');
  });

  // Remove external stylesheets or preloads
  root.querySelectorAll('link').forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (!href.startsWith('data:') && !href.startsWith('blob:')) {
      link.remove();
    }
  });

  // Neutralize external images (keep only data: and blob:)
  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.remove();
      return;
    }
    img.removeAttribute('srcset');
  });

  // Neutralize picture source elements
  root.querySelectorAll('picture source, source').forEach((source) => {
    const src = source.getAttribute('src') || '';
    const srcset = source.getAttribute('srcset') || '';
    const isSafe =
      (!src || src.startsWith('data:') || src.startsWith('blob:')) && (!srcset || srcset.startsWith('data:') || srcset.startsWith('blob:'));
    if (!isSafe) {
      source.remove();
    } else {
      source.removeAttribute('srcset');
    }
  });

  // Neutralize SVG use elements (preserve only local fragment #id references)
  root.querySelectorAll('use').forEach((useEl) => {
    const href = useEl.getAttribute('href') || useEl.getAttribute('xlink:href') || '';
    if (href && !href.startsWith('#')) {
      useEl.removeAttribute('href');
      useEl.removeAttribute('xlink:href');
    }
  });

  // Neutralize SVG feImage elements
  root.querySelectorAll('feImage').forEach((feEl) => {
    const href = feEl.getAttribute('href') || feEl.getAttribute('xlink:href') || '';
    if (href && !href.startsWith('data:') && !href.startsWith('blob:')) {
      feEl.removeAttribute('href');
      feEl.removeAttribute('xlink:href');
    }
  });

  // Neutralize SVG image elements
  root.querySelectorAll('image').forEach((img) => {
    const href = img.getAttribute('href') || img.getAttribute('xlink:href') || '';
    if (href && !href.startsWith('data:') && !href.startsWith('blob:')) {
      img.removeAttribute('href');
      img.removeAttribute('xlink:href');
    }
  });

  // Remove outbound link targets (preserve local fragments)
  root.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (!href.startsWith('#')) {
      a.removeAttribute('href');
      a.removeAttribute('target');
    }
  });

  // Remove embedded iframes, media, or forms
  root.querySelectorAll('iframe, frame, frameset, object, embed, video, audio, form, input[type="image"]').forEach((el) => el.remove());
}

export function rasterize(el: HTMLElement, width: number, height: number, offsetY = 0): Promise<HTMLCanvasElement> {
  return toCanvas(el, {
    pixelRatio: PIXEL_RATIO,
    skipFonts: true,
    // The rasterizer resolves CSS and image URLs from the app window, outside the stage CSP.
    // Data URLs are already embedded and bypass its fetch path.
    fetchRequestInit: { signal: AbortSignal.abort() },
    imagePlaceholder: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAA=',
    backgroundColor: '#ffffff',
    width,
    height,
    filter: (domNode) => {
      if (domNode instanceof HTMLScriptElement) return false;
      if (domNode instanceof HTMLIFrameElement) return false;
      return true;
    },
    style: offsetY
      ? {
          transform: `translateY(${-offsetY}px)`,
          transformOrigin: 'top left',
          overflow: 'visible',
          height: `${el.scrollHeight}px`,
        }
      : undefined,
  });
}
