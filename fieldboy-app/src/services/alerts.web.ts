// the browser is for development and shows no alerts of its own
export const prepareAlerts = async () => {};
export const notifyTask = async (_task: string, _location?: string) => {};
export const notifySiren = async (_message: string) => {};
export const mayNotify = async () => true;
export const askToNotify = async () => true;
export const clearAlerts = async () => {};
