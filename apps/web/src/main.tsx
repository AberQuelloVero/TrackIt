import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app/App';
import { AppProvider } from './app/AppProvider';
import { createIndexedDbStorage } from './data/indexeddb';
import './styles.css';

const storage = createIndexedDbStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider storage={storage}>
      <App />
    </AppProvider>
  </StrictMode>,
);

// Precaches the app shell so TrackIt keeps working with no connection at all.
registerSW({ immediate: true });
