import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** Height of the open keyboard, 0 while it is closed. */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const onShow = Keyboard.addListener('keyboardDidShow', (event) => setHeight(event.endCoordinates.height));
    const onHide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  return height;
}
