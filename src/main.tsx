import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/instrument-sans';
import './app.css';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { LayerProvider } from '@astryxdesign/core/Layer';
import { fanchatTheme } from './theme';
import { ApiContext } from './hooks';
import { App } from './App';
import type { Backend } from './types';

declare const __DEMO__: boolean;
const api: Backend = __DEMO__ ? (await import('./demo')).createDemo() : (await import('./backend')).createBackend();
createRoot(document.getElementById('root')!).render(
  <Theme theme={fanchatTheme} mode="light"><LayerProvider toast={{ position: 'topEnd' }} inset={{ blockStart: 64 }}><ApiContext value={api}><App /></ApiContext></LayerProvider></Theme>,
);
