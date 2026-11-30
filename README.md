# React `<ViewTransition>` transitions are never collected in WebKit

In WebKit, every `ViewTransition` that React's `<ViewTransition>` starts stays alive, and its GPU snapshots stay with it. Chrome collects the same objects. On iOS this ends with the WebContent process being killed for memory.

## Run

```sh
npm install
npm run build
npm run preview          # http://localhost:4010/
npx playwright install webkit chromium
```

- `?n=20` runs 20 Suspense reveals, one every 2 s (`interval=` in ms), then stops.
- `?patch=1` installs the patch below on `document.startViewTransition`. Nothing else changes.

The overlay shows `started`, `finished` and `freed` (a `FinalizationRegistry` on every `ViewTransition`).

`measure.mjs` (Playwright WebKit, headed, 1080x810 @2x) reports the footprint of the WebKit GPU process every 10 s. Then it churns allocations for 20 s to force GC and reports again:

```sh
node measure.mjs "n=20"
node measure.mjs "n=20&patch=1"
node chrome.mjs "n=20"
```

## Result (Playwright WebKit 26.0, macOS 26)

| | ViewTransitions freed after GC | GPU process at idle |
|---|---|---|
| WebKit, no patch | 0 / 21 (two runs) | 741 MB |
| WebKit, patch | 20 / 21 | 203 MB |
| Chrome, no patch | 21 / 21 | n/a |

A production app on an iPad 9th gen (iPadOS 26.5), with 600 MB held, shows the same pattern. Without the patch, React's path was killed after 8–12 reveal rounds in every run. With the patch it reached 30 rounds, the same as with no view transitions at all.

## Patch

```js
const original = document.startViewTransition.bind(document);
document.startViewTransition = (arg) => {
  const options = typeof arg === 'function' ? { update: arg } : { ...arg };
  let update = options.update;
  if (update) options.update = () => { const run = update; update = null; return run(); };
  return original(options);
};
```

Returning a proxy object to React instead of the real transition also lets WebKit free them.

## Likely cause

React calls `document.startViewTransition({ update, types })`. It keeps the returned transition in `ready` / `finished` handlers, and those handlers share a closure scope with `update`, so `update` can reach the transition.

Both ways out work: drop WebKit's hold on `update`, or keep React from holding the real transition. That suggests WebKit holds the `update` callback strongly for the life of the `ViewTransition` in a way its garbage collector doesn't trace. The result would be a cycle it can't collect: transition → update callback → closure scope → transition. Chrome collects it.

A React-free page using plain `startViewTransition` has not yet separated the two cases, so this cause is inferred from the React results.

## Related

- https://github.com/elstonyth/Polycards/pull/871 (React `<ViewTransition>`, WebKit GPU process 1.3 GB)
- https://github.com/sveltejs/svelte/issues/19082 (iOS WebKit retains cancelled Animations)
- https://github.com/facebook/react/issues/35336
