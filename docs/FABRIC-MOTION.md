# Fabric motion update

The homepage now has a GSAP-driven six-second indigo texture ripple. This is a localized optical effect on the existing flat artwork, not a physics simulation or independently layered fabric. Warm produce, skin and the cream backdrop are protected by an indigo colour mask. Both hand regions remain anchored through vertical falloff. The effect starts after the entrance settles.

WebGL is preferred; Canvas 2D at 640px and up to 30 frames/sec is the fallback. No Three.js dependency is needed. Rendering pauses offscreen and in hidden tabs. A keyboard-accessible Pause/Play fabric motion control is provided. Reduced motion restores the original static image. Missing GSAP, missing graphics support and WebGL context loss leave the original image available. Cleanup removes listeners, observers, ticker callbacks, animations and graphics resources.

Changed: src/cloth-wave.js, src/styles.css, scripts/build.mjs, generated dist assets.
Run: npm ci; npm run build; python -m http.server 8000 --directory dist. Open http://localhost:8000. Rebuild after editing source, then hard refresh.

Verified: build, nine existing entrance lifecycle tests and structural checks. Browser Canvas fallback rendered the full artwork; Pause changed to Play, and Enter resumed. WebGL was unavailable in the preview browser, so the GPU backend was not visually verified. Physical-device performance is unmeasured. The effect is deliberately small; a truly billowing scarf requires separate fabric/product/hand layers or a model.
