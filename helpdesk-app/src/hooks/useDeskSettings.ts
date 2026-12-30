import { useState } from 'react';
import type { TicketPriority } from '@/constants/tickets';
import { errorMessage } from '@/services/axiosInstance';
import { helpdeskApi } from '@/services/helpdeskApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import { showToast } from '@/store/toastStore';
import type { DeskSettings } from '@/types/helpdesk';

// the server puts its default in place of more than 720 hours, so that is stopped here with a message
const MAX_HOURS = 720;
const CLOSE_AFTER_DAYS = [0, 1, 2, 3, 5, 7, 15];

type SettingName = 'hours' | 'close' | 'mail' | 'whatsapp';
type HoursText = Record<TicketPriority, string>;

const dayText = (days: number) => `${days} day${days === 1 ? '' : 's'}`;
const hoursTextOf = (hours?: DeskSettings['slaHours']): HoursText => ({
  URGENT: String(hours?.URGENT ?? ''),
  NORMAL: String(hours?.NORMAL ?? ''),
  LOW: String(hours?.LOW ?? ''),
});

export function useDeskSettings() {
  const settings = useHelpdeskStore((state) => state.me);
  const setSettings = useHelpdeskStore((state) => state.setSettings);
  const [hours, setHours] = useState(() => hoursTextOf(settings?.slaHours));
  const [busyWith, setBusyWith] = useState<SettingName | null>(null);

  const save = async (name: SettingName, changes: Partial<DeskSettings>, done: string) => {
    if (busyWith) return;
    setBusyWith(name);
    try {
      setSettings(await helpdeskApi.saveSettings(changes));
      showToast('success', done);
    } catch (error) {
      showToast('error', errorMessage(error));
    } finally {
      setBusyWith(null);
    }
  };

  const changeHours = (priority: TicketPriority, text: string) =>
    setHours((current) => ({ ...current, [priority]: text.replace(/\D/g, '').slice(0, 3) }));

  const saveHours = async () => {
    const slaHours = { URGENT: Number(hours.URGENT), NORMAL: Number(hours.NORMAL), LOW: Number(hours.LOW) };
    if (Object.values(slaHours).some((value) => value > MAX_HOURS)) {
      showToast('error', `At most ${MAX_HOURS} hours`);
      return;
    }
    setHours(hoursTextOf(slaHours));
    await save('hours', { slaHours }, 'The hours a ticket may take are saved');
  };

  const setAutoClose = async (value: string) => {
    const autoCloseDays = Number(value);
    if (autoCloseDays === settings?.autoCloseDays) return;
    const done = autoCloseDays
      ? `A resolved ticket closes by itself after ${dayText(autoCloseDays)}`
      : 'A resolved ticket stays until its owner closes it';
    await save('close', { autoCloseDays }, done);
  };

  const setMail = (mailOn: boolean) =>
    save('mail', { mailOn }, mailOn ? 'An e-mail is sent too from now on' : 'No e-mail from now on');
  const setWhatsapp = (whatsappOn: boolean) =>
    save('whatsapp', { whatsappOn }, whatsappOn ? 'WhatsApp is sent too from now on' : 'No WhatsApp from now on');

  const savedDays = settings?.autoCloseDays ?? 0;
  const closeOptions = [...new Set([...CLOSE_AFTER_DAYS, savedDays])]
    .sort((one, other) => one - other)
    .map((days) => ({ value: String(days), label: days ? `After ${dayText(days)}` : 'Never - the owner closes it' }));

  return { settings, hours, changeHours, saveHours, closeOptions, setAutoClose, setMail, setWhatsapp, busyWith };
}
