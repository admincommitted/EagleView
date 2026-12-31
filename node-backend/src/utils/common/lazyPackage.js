import { createRequire } from 'node:module';

const loadPackage = createRequire(import.meta.url);

/**
 * A big package that only a few actions need (a browser, WhatsApp, SFTP, AI) is loaded at its first use, so the server
 * does not wait for it at every start: const ssh2 = lazyPackage('ssh2'); ... new (ssh2().Client)()
 */
export const lazyPackage = (name) => () => loadPackage(name);
