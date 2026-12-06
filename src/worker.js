/**
 * Cloudflare Worker: static SPA via ASSETS binding.
 */
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};