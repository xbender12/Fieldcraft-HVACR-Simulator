import { render } from 'preact';
import './styles.css';
import { App } from './App.js';

render(<App />, document.getElementById('app')!);

if (typeof window !== 'undefined') {
  window.addEventListener('load', () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .catch(() => {});
    }
    navigator.storage?.persist?.().catch(() => {});
  });
}
