const params = new URLSearchParams(location.search);
export const total = Number(params.get('n') || 20);
export const intervalMs = Number(params.get('interval') || 2000);
const patch = params.get('patch') === '1';
export const stats = { mode: patch ? 'patch' : 'plain', started: 0, finished: 0, freed: 0 };
window.stats = stats;
const registry = new FinalizationRegistry(() => {
  stats.freed++;
});
const original = document.startViewTransition.bind(document);
document.startViewTransition = (arg) => {
  const options = typeof arg === 'function' ? { update: arg } : { ...arg };
  if (patch && options.update) {
    const holder = { update: options.update };
    options.update = () => {
      const update = holder.update;
      holder.update = null;
      return update?.();
    };
  }
  const transition = original(options);
  stats.started++;
  registry.register(transition, stats.started);
  transition.finished.finally(() => stats.finished++).catch(() => {});
  return transition;
};
