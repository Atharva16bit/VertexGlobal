# From Indian hands to yours — hero integration

Integrated into the existing static multipage Vertex Global site. All product and enquiry links use the existing real routes.

## Changed and added files

- `scripts/build.mjs`: homepage HTML, eager responsive artwork preload, parser-positioned motion bootstrap, native category navigation and navigation-progress element. It writes the final `dist/index.html` and shared assets.
- `src/styles.css`: cream, aubergine and vermilion hero, serif headline/wordmark, contained artwork, mobile order, underline focus/hover, soft mask and real-navigation feedback.
- `src/hero-boot.js`: initializes the hero as its HTML is inserted, before its first paint where possible.
- `src/hero-motion.js`: one 950ms GSAP timeline; the build combines this controller with the bootstrap into `dist/assets/hero-boot.js`.
- `src/site.js`: success checkmark and indeterminate navigation feedback; previous hero parallax removed. Existing once-only section reveals and card hover remain.
- `public/assets/handoff-art.webp` and `handoff-art-small.webp`: new text-free artwork derived from the supplied reference. Both hands, fabric, onions, chillies, spices and jaggery are present. It is one image, not independently animated product layers.
- `scripts/hero.test.mjs`: nine focused tests for readiness, timing, accessibility and cleanup paths; included in npm run check.

## Run locally

```
npm ci
npm run build
npm run check
python -m http.server 8000 --directory dist
```

Open http://localhost:8000/ . On Linux/macOS, use python3 when python is not available. Managed Sites uses its preview service instead of this local server.

## Motion

- H1 moves from 8px to 0 over 450ms and remains opaque.
- Artwork reveals from 80ms to 950ms with a soft 190-degree mask. This slight diagonal prioritises top-to-bottom order, ending near the lower receiving hand.
- Image scale settles from 1.02 to 1 during the artwork reveal.
- The buttons are always visible and never disabled by the animation.
- Artwork remains still after entrance. No Three.js, loop, scroll hijack or splash loader.
- A navigation bar is shown only when a real same-tab navigation remains pending for at least 150ms. No navigation is intercepted or artificially delayed. There is no loader for local message preparation.

## Readiness and fallback

Visible HTML and CSS are the default. No pending class hides the image while it loads. A reveal can be armed before the first artwork paint if GSAP and the image are ready within a 450ms startup window. A quick image load may start it before the image paints. Late assets show the final state without replay. If the mask is unsupported, a short opacity fallback is used.

The code registers a final pre-paint readiness attempt for a quickly arriving GSAP script. It does not wait for a slow library. `data-hero-state` exposes running, settled or the static-fallback reason for inspection. `data-hero-duration` is 950 on animated entries. Timing depends on cache/network readiness; an intro is deliberately not guaranteed on every visit.

`prefers-reduced-motion` skips the intro and removes category transitions. A preference change during the entrance stops motion and settles the artwork. `window.vertexHeroCleanup()` stops the current timeline and clears transient mask/transform styles. It runs on pagehide; duplicate mount attempts return the existing cleanup without creating another timeline. This site is not a component framework; a future component wrapper should call this cleanup on unmount.

## Verified

- Desktop layout reviewed against the reference; both hands and the continuous cloth path remain inside the image bounds.
- 390px iframe viewport: no horizontal page overflow; headline/copy/CTAs precede the contained artwork and all five links remain visible.
- Keyboard Tab moves from Explore Products to Send Trade Enquiry; product and enquiry destinations were opened successfully.
- Add-to-enquiry feedback changes to Added to enquiry with a checkmark.
- Animated startup observed in the browser with running state and 950ms duration. Final/static frame visually reviewed. Browser screenshots are not a frame-by-frame video capture of the complete timeline.
- Reduced-motion hero branch exercised in a local QA fixture that forces the media-query result; operating-system preference switching was not performed.
- JavaScript-disabled iframe shows complete headline, artwork and navigation.
- Missing-GSAP fixture shows the complete static state. Timed late-library and slow-image cases are also covered in automated tests.
- Nine lifecycle tests and the existing twelve-page structural checks passed.

Local QA fixtures are removed by the build and are not published. Physical mobile devices, exhaustive screen-reader testing and final public-domain validation remain outside this check.
