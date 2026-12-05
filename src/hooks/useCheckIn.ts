import { useCallback, useEffect, useRef, useState } from 'react';
import { EXTRA_STRINGS } from '../i18n/extra';
import { LocaleCode, MoodId } from '../types/mindsync';
import {
  CheckInEntry,
  clearEntries,
  clearReminder,
  isReminderDue,
  loadEntries,
  loadReminder,
  normalizeReminder,
  ReminderSettings,
  saveEntries,
  saveReminder,
  toDateKey,
  upsertCheckIn,
} from '../utils/checkIn';
import {
  buildExportDocument,
  clearVaultConsent,
  createIndexedDbAdapter,
  createJournalVault,
  JournalVault,
  readVaultConsent,
  VaultConsent,
  writeVaultConsent,
} from '../utils/secureVault';

export type NotifState = NotificationPermission | 'unsupported';
export type VaultState = 'off' | 'locked' | 'unlocked';

function readNotifState(): NotifState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/**
 * Daily check-in state + reminder scheduler. Entries stay in this browser.
 * With the optional journal lock, entries move into an encrypted IndexedDB
 * vault and are only readable with the passphrase, which never leaves memory.
 */
export function useCheckIn(lang: LocaleCode) {
  const [entries, setEntries] = useState<CheckInEntry[]>(loadEntries);
  const [reminder, setReminder] = useState<ReminderSettings>(loadReminder);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [notif, setNotif] = useState<NotifState>(readNotifState);
  const [vault, setVault] = useState<VaultState>('off');
  const [vaultError, setVaultError] = useState(false);
  const [vaultConsent, setVaultConsent] = useState<VaultConsent>(readVaultConsent);

  const entriesRef = useRef(entries);
  const reminderRef = useRef(reminder);
  const langRef = useRef(lang);
  const passphraseRef = useRef<string | null>(null);
  const vaultRef = useRef<JournalVault | null>(null);
  entriesRef.current = entries;
  reminderRef.current = reminder;
  langRef.current = lang;

  const getVault = useCallback((): JournalVault | null => {
    if (!vaultRef.current) {
      if (typeof indexedDB === 'undefined') return null;
      vaultRef.current = createJournalVault(createIndexedDbAdapter());
    }
    return vaultRef.current;
  }, []);

  // A sealed journal exists: show it as locked instead of pretending it is empty.
  useEffect(() => {
    const store = getVault();
    if (!store) return;
    let cancelled = false;
    store
      .hasData()
      .then((has) => {
        if (cancelled || !has) return;
        setVault('locked');
        setEntries([]);
        entriesRef.current = [];
      })
      .catch(() => setVaultError(true));
    return () => {
      cancelled = true;
    };
  }, [getVault]);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const logged = entriesRef.current.some((e) => e.date === toDateKey(now));
      const current = reminderRef.current;
      if (!isReminderDue(current, now, logged)) return;
      const next = { ...current, lastFired: toDateKey(now) };
      reminderRef.current = next;
      setReminder(next);
      saveReminder(next);
      setBannerVisible(true);
      if (readNotifState() === 'granted') {
        try {
          const s = EXTRA_STRINGS[langRef.current].checkIn;
          new Notification(s.notifTitle, { body: s.notifBody });
        } catch {
          // Some mobile browsers only allow notifications from a service worker.
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 20000);
    return () => window.clearInterval(id);
  }, []);

  const saveToday = useCallback((mood: MoodId, note: string): boolean => {
    const entry: CheckInEntry = {
      date: toDateKey(new Date()),
      mood,
      note,
      savedAt: Date.now(),
    };
    const next = upsertCheckIn(entriesRef.current, entry);
    setEntries(next);
    entriesRef.current = next;
    setBannerVisible(false);

    const store = vaultRef.current;
    const passphrase = passphraseRef.current;
    if (store && passphrase) {
      void store
        .save(passphrase, next)
        .then(() => setStorageError(false))
        .catch(() => setStorageError(true));
      return true;
    }

    const ok = saveEntries(next);
    setStorageError(!ok);
    return ok;
  }, []);

  const applyReminder = useCallback((next: ReminderSettings) => {
    const normalized = normalizeReminder(next, new Date());
    reminderRef.current = normalized;
    setReminder(normalized);
    if (!saveReminder(normalized)) setStorageError(true);
  }, []);

  const setReminderEnabled = useCallback(
    (enabled: boolean) => {
      applyReminder({ ...reminderRef.current, enabled });
      if (enabled && readNotifState() === 'default') {
        Notification.requestPermission()
          .then(() => setNotif(readNotifState()))
          .catch(() => setNotif(readNotifState()));
      } else {
        setNotif(readNotifState());
      }
    },
    [applyReminder],
  );

  const setReminderTime = useCallback(
    (time: string) => {
      if (!/^\d{2}:\d{2}$/.test(time)) return;
      applyReminder({ ...reminderRef.current, time });
    },
    [applyReminder],
  );

  /** Locks today's history into the encrypted vault and drops the plaintext copy. */
  const enableVault = useCallback(
    async (passphrase: string): Promise<boolean> => {
      const store = getVault();
      if (!store || passphrase.length < 8) {
        setVaultError(true);
        return false;
      }
      try {
        await store.save(passphrase, entriesRef.current);
        if (!writeVaultConsent('granted')) setVaultError(true);
        setVaultConsent('granted');
        clearEntries();
        passphraseRef.current = passphrase;
        setVault('unlocked');
        return true;
      } catch {
        setVaultError(true);
        return false;
      }
    },
    [getVault],
  );

  const unlockVault = useCallback(
    async (passphrase: string): Promise<boolean> => {
      const store = getVault();
      if (!store) {
        setVaultError(true);
        return false;
      }
      try {
        const loaded = await store.load(passphrase);
        passphraseRef.current = passphrase;
        entriesRef.current = loaded;
        setEntries(loaded);
        setVault('unlocked');
        setVaultError(false);
        return true;
      } catch {
        setVaultError(true);
        return false;
      }
    },
    [getVault],
  );

  const lockVault = useCallback(() => {
    passphraseRef.current = null;
    entriesRef.current = [];
    setEntries([]);
    setVault('locked');
    setVaultError(false);
  }, []);

  /** Ticking the consent box is itself recorded, so it survives a refresh. */
  const grantConsent = useCallback(() => {
    if (writeVaultConsent('granted')) setVaultConsent('granted');
  }, []);

  /** Deletes every store this app controls: entries, reminder, vault, consent. */
  const clearAll = useCallback(() => {
    clearEntries();
    clearReminder();
    reminderRef.current = loadReminder();
    setReminder(loadReminder());
    setEntries([]);
    entriesRef.current = [];
    setStorageError(false);
    setBannerVisible(false);
    passphraseRef.current = null;

    const store = getVault();
    clearVaultConsent();
    setVaultConsent('unknown');
    if (!store) {
      setVault('off');
      return;
    }
    store
      .erase()
      .then(() => setVault('off'))
      .catch(() => setVaultError(true));
  }, [getVault]);

  const exportData = useCallback(async (): Promise<string> => {
    const store = getVault();
    const passphrase = passphraseRef.current;
    if (store && passphrase) {
      try {
        const sealed = await store.readSealed();
        if (sealed) return buildExportDocument({ entries: [], sealed });
      } catch {
        setVaultError(true);
      }
    }
    return buildExportDocument({ entries: entriesRef.current, sealed: null });
  }, [getVault]);

  const dismissBanner = useCallback(() => setBannerVisible(false), []);

  return {
    entries,
    reminder,
    bannerVisible,
    storageError,
    notif,
    vault,
    vaultError,
    vaultConsent,
    saveToday,
    setReminderEnabled,
    setReminderTime,
    enableVault,
    unlockVault,
    lockVault,
    grantConsent,
    exportData,
    clearAll,
    dismissBanner,
  };
}

export type CheckInApi = ReturnType<typeof useCheckIn>;
