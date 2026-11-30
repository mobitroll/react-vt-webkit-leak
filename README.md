# React `<ViewTransition>` transitions are never collected in WebKit

Each React `<ViewTransition>` keeps its `ViewTransition` object, and with it the GPU snapshots, alive forever in WebKit. Chrome collects the same objects. On iOS this ends in the WebContent process being killed for memory.

## Run

```sh
npm install
npm run build
npm run preview          # http://localhost:4010/
```

- `?n=20` runs 20 Suspense reveals, one every 2 s (`interval=` in ms), then stops.
- `?wrap=1` wraps `document.startViewTransition` so the `update` callback is dropped once it has run. Nothing else changes.

The overlay shows `started`, `finished` and `freed` (a `FinalizationRegistry` on every `ViewTransition`).

`measure.mjs` (Playwright WebKit, headed, 1080x810 @2x) reads the footprint of the WebKit GPU process, churns allocations for 20 s to force GC, then reports again:

```sh
node measure.mjs "n=20"
node measure.mjs "n=20&wrap=1"
node chrome.mjs "n=20"
```

## Result (Playwright WebKit 26.0, macOS 26)

| | ViewTransitions freed after GC | GPU process at idle |
|---|---|---|
| WebKit, React as is | 0 / 21 (two runs) | 741 MB |
| WebKit, `update` dropped after it runs | 20 / 21 | 203 MB |
| Chrome, React as is | 21 / 21 | n/a |

Same pattern in a production app on an iPad 9th gen (iPadOS 26.5) with 600 MB held: React's path was killed after 8–12 reveal rounds in every run; with the `update` callback dropped it reached 30 rounds, like no view transitions at all.

## Why

React calls `document.startViewTransition({ update, types })` and keeps the returned transition in closures (`ready` / `finished` handlers) that share a scope with `update`. So `update` reaches the transition.

WebKit keeps the `update` callback as a strong reference for the life of the `ViewTransition`, outside GC tracing. That closes a cycle the collector cannot see through: transition → update callback → closure scope → transition. Chrome traces it and frees it.

Breaking either end fixes it: dropping the callback after it runs (`wrap=1`), or returning a proxy instead of the real transition to React.

## Workaround

```js
const original = document.startViewTransition.bind(document);
document.startViewTransition = (arg) => {
  const options = typeof arg === 'function' ? { update: arg } : { ...arg };
  let update = options.update;
  if (update) options.update = () => { const run = update; update = null; return run(); };
  return original(options);
};
```

## Related

- https://github.com/elstonyth/Polycards/pull/871 (React `<ViewTransition>`, WebKit GPU process 1.3 GB)
- https://github.com/sveltejs/svelte/issues/19082 (iOS WebKit retains cancelled Animations)
- https://github.com/facebook/react/issues/35336
