import { CheckInEntry } from './checkIn';
import { openJson, sealJson, SealedPayload } from './secureStore';

const DB_NAME = 'ravanplus.vault';
const DB_VERSION = 1;
const DB_STORE = 'sealed';
const RECORD_KEY = 'journal';
const CONSENT_KEY = 'ravanplus.vault.consent.v1';

export type VaultConsent = 'granted' | 'denied' | 'unknown';

/** Where the sealed envelope lives: IndexedDB in the browser, memory in tests. */
export interface VaultAdapter {
  read(): Promise<SealedPayload | null>;
  write(payload: SealedPayload): Promise<void>;
  clear(): Promise<void>;
}

export interface JournalVault {
  save(passphrase: string, entries: CheckInEntry[]): Promise<void>;
  load(passphrase: string): Promise<CheckInEntry[]>;
  hasData(): Promise<boolean>;
  readSealed(): Promise<SealedPayload | null>;
  erase(): Promise<void>;
}

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'));
  });

export function createIndexedDbAdapter(): VaultAdapter {
  let handle: Promise<IDBDatabase> | null = null;

  const open = (): Promise<IDBDatabase> => {
    if (!handle) {
      handle = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const database = req.result;
          if (!database.objectStoreNames.contains(DB_STORE)) {
            database.createObjectStore(DB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB could not open.'));
        req.onblocked = () => reject(new Error('IndexedDB is blocked by another tab.'));
      });
    }
    return handle;
  };

  return {
    async read() {
      const database = await open();
      const tx = database.transaction(DB_STORE, 'readonly');
      const stored = await request<SealedPayload | undefined>(
        tx.objectStore(DB_STORE).get(RECORD_KEY),
      );
      return stored ?? null;
    },
    async write(payload) {
      const database = await open();
      const tx = database.transaction(DB_STORE, 'readwrite');
      await request(tx.objectStore(DB_STORE).put(payload, RECORD_KEY));
    },
    async clear() {
      const database = await open();
      const tx = database.transaction(DB_STORE, 'readwrite');
      await request(tx.objectStore(DB_STORE).delete(RECORD_KEY));
      database.close();
      handle = null;
    },
  };
}

/** Deterministic in-memory adapter, used by the unit tests. */
export function createMemoryAdapter(): VaultAdapter {
  let payload: SealedPayload | null = null;
  return {
    read: async () => payload,
    write: async (next) => {
      payload = next;
    },
    clear: async () => {
      payload = null;
    },
  };
}

export function createJournalVault(adapter: VaultAdapter): JournalVault {
  return {
    async save(passphrase, entries) {
      await adapter.write(await sealJson(passphrase, entries));
    },
    async load(passphrase) {
      const sealed = await adapter.read();
      if (!sealed) return [];
      const opened = await openJson<unknown>(passphrase, sealed);
      return Array.isArray(opened) ? (opened as CheckInEntry[]) : [];
    },
    hasData: async () => (await adapter.read()) !== null,
    readSealed: () => adapter.read(),
    erase: () => adapter.clear(),
  };
}

export function readVaultConsent(): VaultConsent {
  if (typeof window === 'undefined') return 'unknown';
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === 'granted' || value === 'denied' ? value : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Returns false when the browser refuses to store the consent decision. */
export function writeVaultConsent(consent: 'granted' | 'denied'): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(CONSENT_KEY, consent);
    return true;
  } catch {
    return false;
  }
}

export function clearVaultConsent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CONSENT_KEY);
  } catch {
    // ignore
  }
}

export interface ExportDocument {
  app: 'RavanPlus';
  version: 1;
  exportedAt: string;
  encrypted: boolean;
  entries?: CheckInEntry[];
  sealed?: SealedPayload;
}

/**
 * The export keeps locked data encrypted: without the passphrase the file is not
 * readable, and the plaintext is never written into an encrypted export.
 */
export function buildExportDocument(input: {
  entries: CheckInEntry[];
  sealed: SealedPayload | null;
}): string {
  const doc: ExportDocument = {
    app: 'RavanPlus',
    version: 1,
    exportedAt: new Date().toISOString(),
    encrypted: input.sealed !== null,
    ...(input.sealed ? { sealed: input.sealed } : { entries: input.entries }),
  };
  return JSON.stringify(doc, null, 2);
}
