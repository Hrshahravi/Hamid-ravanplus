import { useCallback, useEffect, useRef, useState } from 'react';
import { EXTRA_STRINGS } from '../i18n/extra';
import { LocaleCode, MoodId } from '../types/mindsync';
import {
  CheckInEntry,
  clearEntries,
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

export type NotifState = NotificationPermission | 'unsupported';

function readNotifState(): NotifState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/**
 * Daily check-in state + reminder scheduler. Lives in App so the reminder can
 * fire on any screen. All data stays in this browser's localStorage.
 */
export function useCheckIn(lang: LocaleCode) {
  const [entries, setEntries] = useState<CheckInEntry[]>(loadEntries);
  const [reminder, setReminder] = useState<ReminderSettings>(loadReminder);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [notif, setNotif] = useState<NotifState>(readNotifState);

  const entriesRef = useRef(entries);
  const reminderRef = useRef(reminder);
  const langRef = useRef(lang);
  entriesRef.current = entries;
  reminderRef.current = reminder;
  langRef.current = lang;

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
    const ok = saveEntries(next);
    setStorageError(!ok);
    setBannerVisible(false);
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

  const clearAll = useCallback(() => {
    clearEntries();
    setEntries([]);
    entriesRef.current = [];
    setStorageError(false);
  }, []);

  const dismissBanner = useCallback(() => setBannerVisible(false), []);

  return {
    entries,
    reminder,
    bannerVisible,
    storageError,
    notif,
    saveToday,
    setReminderEnabled,
    setReminderTime,
    clearAll,
    dismissBanner,
  };
}

export type CheckInApi = ReturnType<typeof useCheckIn>;
