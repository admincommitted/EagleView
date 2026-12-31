import { useEffect, useState } from 'react';
import { findName, knownName, placeKey } from './placeNames';

/** The name of a place: undefined while it is looked for, '' when there is none. */
export default function usePlaceName(place) {
  const key = placeKey(place);
  const [found, setFound] = useState({});

  useEffect(() => {
    if (place.name) return undefined;
    let isCurrent = true;
    const load = async () => {
      const name = await findName(key);
      if (isCurrent) setFound({ key, name });
    };
    load();
    return () => { isCurrent = false; };
  }, [key, place.name]);

  return place.name || knownName(key) || (found.key === key ? found.name : undefined);
}
