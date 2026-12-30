import axios from 'axios';

const HEALTH_PATH = '/api/field-tracking/health';
const ANSWER_WITHIN_MS = 5000;

// The public address does not answer inside the office network, and the office address not outside of it.
const ADDRESSES = [process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_PUBLIC_OFFICE_API_URL].filter(
  (address): address is string => Boolean(address),
);

if (ADDRESSES.length === 0)
  console.warn('EXPO_PUBLIC_API_URL is missing: copy .env.example to .env.development.local and restart Expo.');

let found: string | null = null;
let search: Promise<string | null> | null = null;

async function answers(address: string) {
  try {
    const { data } = await axios.get<{ ok?: boolean }>(address + HEALTH_PATH, { timeout: ANSWER_WITHIN_MS });
    return data.ok === true;
  } catch {
    return false;
  }
}

/** Asks all addresses at once and takes the first that answers. */
const firstAnswering = () =>
  new Promise<string | null>((resolve) => {
    let left = ADDRESSES.length;
    const ask = async (address: string) => {
      if (await answers(address)) resolve(address);
      left -= 1;
      if (left === 0) resolve(null);
    };
    ADDRESSES.forEach((address) => void ask(address));
  });

/** The address used at the moment. */
export const serverAddress = () => found ?? ADDRESSES[0] ?? '';

/** Looks for the server once and remembers it until forgetServer(). */
export async function findServer() {
  if (!found && ADDRESSES.length > 0) {
    search ??= firstAnswering();
    found = await search;
    search = null;
  }
  return serverAddress();
}

/** After a call that got no answer: the phone may have changed from the office Wi-Fi to mobile data, or back. */
export const forgetServer = () => {
  found = null;
};
