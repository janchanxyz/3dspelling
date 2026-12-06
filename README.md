# 3dspelling — 3D Spell-a-Pet + Primary 5 word bank

A **Cloudflare Worker** static app that combines the **spell-a-pet** Three.js experience (egg hatch, pets, feed/play/rest, particles, sfx) with the **p5english** word list, example sentences, and **Edge-TTS MP3s**.

- **Worker name:** `3dspelling`
- **Live host (share URL):** `https://3dspelling.chanplanet.workers.dev`
- **Words:** `src/words-data.json` + `src/daily.js` (10 words per HK calendar day, same seed as p5english)
- **Speech:** `/audio/w/{id}.mp3`, `/audio/e/{id}.mp3`, then Web Speech `en-GB` fallback
- **No Go server** in production — rounds and answer checking run in the browser (`src/sap/api.js`, `src/sap/content.js`)

## Run locally

```bash
npm install
npm run dev        # Vite, default http://localhost:5174
```

## Build & preview as Worker

```bash
npm run build
npx wrangler dev
```

## Deploy (your Cloudflare account)

```bash
npx wrangler login   # once, on your machine
npm run deploy
```

## Layout

| Path | Role |
|------|------|
| `src/sap/` | spell-a-pet client (stage, pets, egg, UI, sfx, main loop) |
| `src/sap/content.js` | Builds daily rounds from p5english puzzles |
| `src/sap/speech.js` | MP3 + Web Speech |
| `src/words-data.json`, `src/words.js`, `src/daily.js` | p5english data & daily logic |
| `public/audio/` | MP3 assets |
| `public/css/style.css` | spell-a-pet UI styles |
| `wrangler.jsonc` | Worker `3dspelling`, SPA assets |

## Attribution

Vocabulary aligns with Hong Kong EDB primary English word lists (via p5english). 3D pet art and UI flow from spell-a-pet (MIT-style school project; integrated client-side only).