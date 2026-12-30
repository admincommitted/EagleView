import { useCallback, useEffect, useState } from 'react';

/**
 * Full screen for one part of the page: the browser hides its own bars and the part covers the page.
 * The whole page goes full screen, not the part alone, so messages and windows still show above it.
 */
export default function useFullScreen() {
  const [isFullScreen, setIsFullScreen] = useState(false);

  useEffect(() => {
    if (!isFullScreen) return undefined;
    const onChange = () => { if (!document.fullscreenElement) setIsFullScreen(false); };
    // only for a browser that refused its own full screen; otherwise Escape is taken by the browser
    const onKeyDown = (event) => { if (event.key === 'Escape') setIsFullScreen(false); };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKeyDown);
      if (document.fullscreenElement) document.exitFullscreen();
    };
  }, [isFullScreen]);

  const toggleFullScreen = useCallback(async () => {
    setIsFullScreen(!isFullScreen);
    if (isFullScreen) return;
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // an iPhone has no full screen for pages: the map then fills the window
    }
  }, [isFullScreen]);

  return { isFullScreen, toggleFullScreen };
}
