// The pets. Each entry maps the character id used by the API to its 3D
// builder, an icon for the HUD and the colours of its egg.

import { buildBear } from './bear.js';
import { buildCat } from './cat.js';
import { buildChicken } from './chicken.js';
import { buildDog } from './dog.js';
import { buildPenguin } from './penguin.js';
import { buildRabbit } from './rabbit.js';

// `height` and `targetY` describe the box the pet needs on screen: from a
// little below its feet to above its ears at the top of a jump.
export const PETS = {
  bear: { build: buildBear, icon: '🐻', height: 5.2, targetY: 2.0, egg: { base: 0xfff3dc, spot: 0xb9824f } },
  cat: { build: buildCat, icon: '🐱', height: 5.3, targetY: 2.05, egg: { base: 0xfff3dc, spot: 0xf7a04a } },
  penguin: { build: buildPenguin, icon: '🐧', height: 4.8, targetY: 1.85, egg: { base: 0xeef7ff, spot: 0x4f9bd9 } },
  rabbit: { build: buildRabbit, icon: '🐰', height: 5.9, targetY: 2.3, egg: { base: 0xfff1f6, spot: 0xf08fb0 } },
  chicken: { build: buildChicken, icon: '🐔', height: 5.3, targetY: 2.05, egg: { base: 0xfff6d8, spot: 0xe8484a } },
  dog: { build: buildDog, icon: '🐶', height: 5.2, targetY: 2.0, egg: { base: 0xfff6e0, spot: 0xe0a040 } },
};
