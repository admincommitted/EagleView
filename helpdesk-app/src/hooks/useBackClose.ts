import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/** Android's back closes what lies over the page, not the page. */
export function useBackClose(onClose: () => void) {
  useEffect(() => {
    const onBack = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => onBack.remove();
  }, [onClose]);
}
