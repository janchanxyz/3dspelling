/**
 * Cloudflare Worker: static SPA via ASSETS binding, plus same-origin image
 * proxy for share-result cards (ported from p5english).
 * Hashed bundles and audio are cached for a long time so a repeat visit
 * (or a refresh after the first download) does not wait on the large JS file.
 * GET /api/img?u=<encoded absolute http(s) URL>
 */

const MAX_BYTES = 5 * 1024 * 1024;
const PREFER_THUMB_BYTES = 1.5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12000;
const THUMB_WIDTH = 500; // Commons-allowed size (see https://w.wiki/GHai)

const BLOCKED_HOST_SUFFIXES = ['.local', '.internal', '.localhost'];

function isPrivateHostname(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.localhost')) return true;
  for (const s of BLOCKED_HOST_SUFFIXES) {
    if (h.endsWith(s)) return true;
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = m.slice(1).map(Number);
    if (a.some((n) => n > 255)) return true;
    if (a[0] === 10) return true;
    if (a[0] === 127) return true;
    if (a[0] === 0) return true;
    if (a[0] === 169 && a[1] === 254) return true;
    if (a[0] === 172 && a[1] >= 16 && a[1] <= 31) return true;
    if (a[0] === 192 && a[1] === 168) return true;
  }
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('[fc') || h.startsWith('[fd')) {
    return true;
  }
  return false;
}

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    ...extra,
  };
}

function parseTargetUrl(raw) {
  let target;
  try {
    target = new URL(raw);
  } catch {
    return { error: new Response('Bad url', { status: 400, headers: corsHeaders() }) };
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    return { error: new Response('Only http(s)', { status: 400, headers: corsHeaders() }) };
  }
  if (isPrivateHostname(target.hostname)) {
    return { error: new Response('Blocked host', { status: 403, headers: corsHeaders() }) };
  }
  return { target };
}

/** Rewrite Wikimedia Commons originals / oversized thumbs to a mobile-sized thumb. */
function commonsMobileThumb(absoluteUrl, width = THUMB_WIDTH) {
  if (!absoluteUrl) return '';
  let u;
  try {
    u = new URL(absoluteUrl);
  } catch {
    return '';
  }
  const host = u.hostname.toLowerCase();
  if (host !== 'upload.wikimedia.org' && host !== 'thumb.wikimedia.org') return '';
  // Drop tracking query
  u.search = '';
  u.hash = '';
  const path = u.pathname;

  const thumbMatch = path.match(
    /^\/wikipedia\/([^/]+)\/thumb\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)\/((?:lossy-page\d+-)?\d+px-.+)$/i,
  );
  if (thumbMatch) {
    const [, wiki, a, ab, fname, thumbfile] = thumbMatch;
    const resized = thumbfile.replace(/\d+px-/, `${width}px-`);
    return `https://upload.wikimedia.org/wikipedia/${wiki}/thumb/${a}/${ab}/${fname}/${resized}`;
  }

  const origMatch = path.match(
    /^\/wikipedia\/([^/]+)\/(?!thumb\/)([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/i,
  );
  if (origMatch) {
    const [, wiki, a, ab, fname] = origMatch;
    return `https://upload.wikimedia.org/wikipedia/${wiki}/thumb/${a}/${ab}/${fname}/${width}px-${fname}`;
  }
  return '';
}

async function fetchUpstream(targetUrl, signal) {
  return fetch(targetUrl, {
    method: 'GET',
    redirect: 'follow',
    signal,
    headers: {
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      'User-Agent': '3dspelling-chanplanet-proxy/1.0',
    },
    cf: {
      cacheTtl: 86400,
      cacheEverything: true,
    },
  });
}

async function proxyImage(request, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: corsHeaders() });
  }

  const raw = url.searchParams.get('u') || '';
  const parsed = parseTargetUrl(raw);
  if (parsed.error) return parsed.error;

  // Prefer mobile thumbs up-front for Commons URLs
  const preferred = commonsMobileThumb(parsed.target.toString()) || parsed.target.toString();
  let targetStr = preferred;

  const cache = caches.default;
  // Cache key uses the URL we actually fetch (after thumb rewrite)
  const cacheUrl = new URL(url.toString());
  cacheUrl.searchParams.set('u', targetStr);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) {
    const hit = new Response(cached.body, cached);
    hit.headers.set('X-3D-Proxy-Cache', 'HIT');
    return hit;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  let upstream;
  try {
    upstream = await fetchUpstream(targetStr, ctrl.signal);

    // If preferred thumb failed and we rewrote, fall back to original once
    if (!upstream.ok && targetStr !== parsed.target.toString()) {
      targetStr = parsed.target.toString();
      upstream = await fetchUpstream(targetStr, ctrl.signal);
    }

    // If original is too large per Content-Length, try Commons thumb rewrite
    const lenHeader = upstream.ok ? Number(upstream.headers.get('content-length') || 0) : 0;
    if (upstream.ok && lenHeader > PREFER_THUMB_BYTES) {
      const thumb = commonsMobileThumb(targetStr);
      if (thumb && thumb !== targetStr) {
        const alt = await fetchUpstream(thumb, ctrl.signal);
        if (alt.ok) {
          upstream = alt;
          targetStr = thumb;
        }
      }
    }
  } catch {
    clearTimeout(timer);
    return new Response('Upstream fetch failed', { status: 502, headers: corsHeaders() });
  }
  clearTimeout(timer);

  if (!upstream.ok) {
    return new Response(`Upstream ${upstream.status}`, {
      status: 502,
      headers: corsHeaders(),
    });
  }

  const ctype = (upstream.headers.get('content-type') || '').toLowerCase();
  if (ctype && !ctype.startsWith('image/') && !ctype.includes('octet-stream')) {
    return new Response('Not an image', { status: 415, headers: corsHeaders() });
  }

  const lenHeader = upstream.headers.get('content-length');
  if (lenHeader && Number(lenHeader) > MAX_BYTES) {
    // Last chance: try Commons thumb before 413
    const thumb = commonsMobileThumb(parsed.target.toString());
    if (thumb && thumb !== targetStr) {
      try {
        const altCtrl = new AbortController();
        const altTimer = setTimeout(() => altCtrl.abort(), FETCH_TIMEOUT_MS);
        const alt = await fetchUpstream(thumb, altCtrl.signal);
        clearTimeout(altTimer);
        if (alt.ok) {
          const altLen = alt.headers.get('content-length');
          if (!altLen || Number(altLen) <= MAX_BYTES) {
            const altBuf = await alt.arrayBuffer();
            if (altBuf.byteLength <= MAX_BYTES) {
              const altType = (alt.headers.get('content-type') || '').toLowerCase();
              const outType = altType.startsWith('image/') ? altType.split(';')[0] : 'image/jpeg';
              const headers = corsHeaders({
                'Content-Type': outType,
                'Cache-Control': 'public, max-age=86400, s-maxage=604800',
                'X-3D-Proxy-Cache': 'MISS',
                'X-P5-Proxy-Thumb': '1',
              });
              const response = new Response(altBuf, { status: 200, headers });
              try {
                await cache.put(cacheKey, response.clone());
              } catch {
                /* ignore */
              }
              return response;
            }
          }
        }
      } catch {
        /* fall through to 413 */
      }
    }
    return new Response('Too large', { status: 413, headers: corsHeaders() });
  }

  const buf = await upstream.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) {
    const thumb = commonsMobileThumb(parsed.target.toString());
    if (thumb && thumb !== targetStr) {
      try {
        const altCtrl = new AbortController();
        const altTimer = setTimeout(() => altCtrl.abort(), FETCH_TIMEOUT_MS);
        const alt = await fetchUpstream(thumb, altCtrl.signal);
        clearTimeout(altTimer);
        if (alt.ok) {
          const altBuf = await alt.arrayBuffer();
          if (altBuf.byteLength <= MAX_BYTES) {
            const altType = (alt.headers.get('content-type') || '').toLowerCase();
            const outType = altType.startsWith('image/') ? altType.split(';')[0] : 'image/jpeg';
            const headers = corsHeaders({
              'Content-Type': outType,
              'Cache-Control': 'public, max-age=86400, s-maxage=604800',
              'X-3D-Proxy-Cache': 'MISS',
              'X-P5-Proxy-Thumb': '1',
            });
            const response = new Response(altBuf, { status: 200, headers });
            try {
              await cache.put(cacheKey, response.clone());
            } catch {
              /* ignore */
            }
            return response;
          }
        }
      } catch {
        /* fall through */
      }
    }
    return new Response('Too large', { status: 413, headers: corsHeaders() });
  }

  const outType = ctype.startsWith('image/') ? ctype.split(';')[0] : 'image/jpeg';
  const headers = corsHeaders({
    'Content-Type': outType,
    'Cache-Control': 'public, max-age=86400, s-maxage=604800',
    'X-3D-Proxy-Cache': 'MISS',
  });
  const response = new Response(buf, { status: 200, headers });
  try {
    await cache.put(cacheKey, response.clone());
  } catch {
    /* ignore */
  }
  return response;
}



export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/img') {
      return proxyImage(request, url);
    }
    if (url.pathname.startsWith('/api/')) {
      return new Response('Not found', { status: 404, headers: corsHeaders() });
    }

    const path = url.pathname;
    const isImmutable = path.startsWith('/assets/') || path.startsWith('/audio/') || /\.(?:png|mp3|woff2?|js)$/i.test(path);

    // Module scripts are fetched with CORS (Vite tags them crossorigin).
    // Asset responses previously had no ACAO, and OPTIONS returned 405.
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders({ 'Access-Control-Max-Age': '86400' }) });
    }

    const res = await env.ASSETS.fetch(request);
    const headers = new Headers(res.headers);
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
    if (isImmutable) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (path === '/' || path.endsWith('.html') || path.endsWith('.css')) {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  },
};
