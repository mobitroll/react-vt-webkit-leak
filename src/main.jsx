import { Suspense, ViewTransition, use, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { intervalMs, stats, total } from './probe.js';

const loads = new Map();
const load = (round) => {
  if (!loads.has(round)) loads.set(round, new Promise((resolve) => setTimeout(resolve, intervalMs / 2)));
  return loads.get(round);
};

const Content = ({ round }) => {
  use(load(round));
  const canvas = useRef(null);
  useEffect(() => {
    const element = canvas.current;
    element.width = innerWidth * devicePixelRatio;
    element.height = innerHeight * devicePixelRatio;
    const gl = element.getContext('webgl');
    gl.clearColor(Math.random(), Math.random(), Math.random(), 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  }, []);
  return (
    <div className="screen content">
      <canvas ref={canvas} />
    </div>
  );
};

const App = () => {
  const [round, setRound] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setRound((value) => (value + 1 > total ? value : value + 1)), intervalMs);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    document.getElementById('out').textContent = JSON.stringify({ round, ...stats });
  });
  return (
    <Suspense
      key={round}
      fallback={
        <ViewTransition enter="none" exit="auto" update="none">
          <div className="screen spinner" />
        </ViewTransition>
      }
    >
      <ViewTransition enter="auto" exit="none" update="none">
        <Content round={round} />
      </ViewTransition>
    </Suspense>
  );
};

createRoot(document.getElementById('root')).render(<App />);
setInterval(() => {
  document.getElementById('out').textContent = JSON.stringify(stats);
}, 500);
