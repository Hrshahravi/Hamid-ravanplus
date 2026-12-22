import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);

/*
 * The directory stays usable offline: the service worker caches the app shell
 * and the portraits already viewed. It is registered only in a production build,
 * so the development server is never left serving a stale bundle.
 */
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const worker = new URL('./sw.js', document.baseURI).href;
    navigator.serviceWorker.register(worker).catch(() => {
      // An unsupported or refused registration leaves the online site untouched.
    });
  });
}

