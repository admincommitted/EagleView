import axios from 'axios';

// OpenStreetMap's free name service takes one question a second. The shared axiosInstance is not used on purpose:
// it would send the EagleView login to an outside site. Only a rounded position goes out, never whose it is.
const NAME_SERVICE_URL = 'https://nominatim.openstreetmap.org/reverse';
const WAIT_BETWEEN_MS = 1100;
const ANSWER_WITHIN_MS = 10000;
const STREET_ZOOM = 17;
const STORAGE_KEY = 'fieldPlaceNames';
const MAX_KEPT_NAMES = 500;

/** Places within about 100 metres share one name. */
export const placeKey = ({ lat, lng }) => `${lat.toFixed(3)},${lng.toFixed(3)}`;

function readKept() {
  try {
    return new Map(JSON.parse(localStorage.getItem(STORAGE_KEY)) || []);
  } catch {
    return new Map();
  }
}

const names = readKept();
const running = new Map();
let queue = Promise.resolve();

function keep(key, name) {
  names.set(key, name);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...names].slice(-MAX_KEPT_NAMES)));
  } catch {
    // a full or blocked storage only means that the name is asked again next time
  }
}

/** "Mehrauli Road, Mahipalpur" from the answer of the name service. */
function shortName({ name, address = {} }) {
  const spot = name || address.road || address.neighbourhood;
  const area = address.suburb || address.village || address.town || address.city_district || address.city;
  return [...new Set([spot, area])].filter(Boolean).join(', ');
}

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function askName(key) {
  const [lat, lon] = key.split(',');
  try {
    const { data } = await axios.get(NAME_SERVICE_URL, {
      params: { format: 'jsonv2', lat, lon, zoom: STREET_ZOOM, 'accept-language': 'en' },
      timeout: ANSWER_WITHIN_MS,
      // the service wants to see which site is asking; our server hides that by default
      adapter: 'fetch',
      fetchOptions: { referrerPolicy: 'strict-origin-when-cross-origin' },
    });
    const name = shortName(data);
    if (name) keep(key, name);
    return name;
  } catch {
    return '';
  }
}

async function askInTurn(key, earlier) {
  await earlier;
  const name = await askName(key);
  running.delete(key);
  return name;
}

async function pauseAfter(answer) {
  await answer;
  await wait(WAIT_BETWEEN_MS);
}

/** The name when it is known already, else undefined. */
export const knownName = (key) => names.get(key);

/** Asks for the name of a place, one after the other; '' when there is none. */
export function findName(key) {
  if (names.has(key)) return names.get(key);
  if (!running.has(key)) {
    const answer = askInTurn(key, queue);
    running.set(key, answer);
    queue = pauseAfter(answer);
  }
  return running.get(key);
}
