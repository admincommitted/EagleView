import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './styles/tailwind.css';
import { startDomFlags } from './domFlags';
import { installLegacyHttpHooks } from './services/legacyHttp';
import { TooltipProvider } from '@/components/ui/tooltip';
import { reloadForNewVersion } from '@/utils/newVersionReload';

installLegacyHttpHooks();
startDomFlags();
// a screen's file that is no longer on the server (EagleView was updated while this tab was open): load the new version
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TooltipProvider delayDuration={250}>
      <App />
    </TooltipProvider>
  </StrictMode>,
);
