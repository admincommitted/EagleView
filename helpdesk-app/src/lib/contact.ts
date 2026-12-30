import * as Linking from 'expo-linking';

/** Opens the phone's dialler with the number in it; the user makes the call. */
export const callPerson = (mobile: string) => Linking.openURL(`tel:${mobile.replace(/[^+\d]/g, '')}`);
export const mailPerson = (email: string) => Linking.openURL(`mailto:${email}`);
