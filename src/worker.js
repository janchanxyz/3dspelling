/**
 * Cloudflare Worker: static SPA via ASSETS binding.
 * Hashed bundles and audio are cached for a long time so a repeat visit
 * (or a refresh after the first download) does not wait on the large JS file.
 */
export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    const url = new URL(request.url);
    const headers = new Headers(res.headers);
    const path = url.pathname;
    if (path.startsWith('/assets/') || path.startsWith('/audio/') || /\.(?:png|mp3|woff2?)$/i.test(path)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (path === '/' || path.endsWith('.html') || path.endsWith('.css')) {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  },
};
