import * as Location from 'expo-location';
import type { Position } from '@/types/field';

type Place = Pick<Position, 'lat' | 'lng'>;

const ASK_EVERY_MS = 60000;
const ANSWER_WITHIN_MS = 5000;
const MAX_KEPT_NAMES = 200;
// Google's code for a spot without an address, such as "HX4J+2F"
const PLUS_CODE = /^[A-Z0-9]{4,}\+[A-Z0-9]+/;

const names = new Map<string, string>();
let lastAskedAt = 0;

/** Places within about 100 metres share one name. */
const keyOf = ({ lat, lng }: Place) => `${lat.toFixed(3)},${lng.toFixed(3)}`;

/** "Mehrauli Road, Mahipalpur" */
function shortName({ name, street, district, city }: Location.LocationGeocodedAddress) {
  const spot = street ?? (name && !PLUS_CODE.test(name) ? name : null);
  return [...new Set([spot, district ?? city])].filter(Boolean).join(', ');
}

const giveUp = () => new Promise<null>((resolve) => setTimeout(() => resolve(null), ANSWER_WITHIN_MS));

/**
 * The name of the place for the office. The phone's own name service is asked once a minute at most and never twice
 * for one place; on the way between two answers there is no name.
 */
export async function placeName(place: Place): Promise<string | undefined> {
  const key = keyOf(place);
  const known = names.get(key);
  if (known !== undefined || Date.now() - lastAskedAt < ASK_EVERY_MS) return known;
  lastAskedAt = Date.now();
  try {
    const question = Location.reverseGeocodeAsync({ latitude: place.lat, longitude: place.lng });
    const addresses = await Promise.race([question, giveUp()]);
    const name = addresses?.[0] ? shortName(addresses[0]) : '';
    if (!name) return undefined;
    if (names.size >= MAX_KEPT_NAMES) names.clear();
    names.set(key, name);
    return name;
  } catch {
    // no internet or no name service: the location goes without a name
    return undefined;
  }
}
