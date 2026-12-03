import { useCallback, useEffect, useMemo, useState } from 'react';
import { Save, ShoppingCart } from 'lucide-react';
import { Button, Field, Input, SelectBox } from '@/components/ui';
import { settingsApi } from '../settingsApi';
import { useSettingsSave } from '../settingsSave';
import { CornerToast } from './SettingsParts/Notices';
import { SettingsCard } from './SettingsParts/SettingsCard';
import { useTimedNotice } from './SettingsParts/useTimedNotice';

const GLOBAL_KEY = '__global__';
const EMAIL_PATTERN = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const LINK_BASE_PATTERN = /^https?:\/\/[^\s/]+(:\d+)?$/;
const TOAST_MS = 4500;

const APPROVAL_ROW =
  'tw:grid tw:grid-cols-1 tw:items-end tw:gap-x-2.5 tw:gap-y-2 tw:sm:grid-cols-2 tw:lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]';

export default function PoApprovalContacts() {
  const [departments, setDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState(GLOBAL_KEY);
  const [globalFallback, setGlobalFallback] = useState({ email: '', phone: '', linkBase: '' });
  const [form, setForm] = useState({ email: '', phone: '', linkBase: '' });
  const [modulePhone, setModulePhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, showNotice] = useTimedNotice(TOAST_MS);

  const loadData = useCallback(async (keepSelection = false) => {
    try {
      const [deptList, settings, waNumbers] = await Promise.all([
        settingsApi.departments({ all: 1 }).catch(() => []),
        settingsApi.settings().catch(() => ({})),
        settingsApi.whatsappModuleNumbers().catch(() => []),
      ]);

      const activeFirst = Array.isArray(deptList)
        ? [...deptList].sort((a, b) => Number(Boolean(b.isactive)) - Number(Boolean(a.isactive)) || String(a.name).localeCompare(String(b.name)))
        : [];
      setDepartments(activeFirst);

      const fallback = {
        email: settings?.PO_DIRECTOR_EMAIL || '',
        phone: settings?.PO_DIRECTOR_PHONE || '',
        linkBase: settings?.PO_APPROVAL_LINK_BASE || '',
      };
      setGlobalFallback(fallback);

      const purchaseWa = (Array.isArray(waNumbers) ? waNumbers : []).find((m) => /purchase/i.test(m.moduleName || ''));
      if (purchaseWa) setModulePhone(purchaseWa.phoneNumber || '');

      if (!keepSelection) {
        const firstActive = activeFirst.find((d) => d.isactive !== false && d.isactive !== 0) || activeFirst[0];
        if (firstActive) {
          setSelectedDept(String(firstActive.id));
          setForm({
            email: firstActive.head_email || '',
            phone: firstActive.head_number || '',
            linkBase: fallback.linkBase,
          });
        } else {
          setSelectedDept(GLOBAL_KEY);
          setForm(fallback);
        }
      }
    } catch {
      // keep empty state
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const selectDepartment = (val) => {
    setSelectedDept(val);
    if (val === GLOBAL_KEY) {
      setForm((prev) => ({ ...globalFallback, linkBase: prev.linkBase || globalFallback.linkBase }));
      return;
    }
    const dept = departments.find((d) => String(d.id) === String(val));
    setForm((prev) => ({
      email: dept?.head_email || '',
      phone: dept?.head_number || '',
      linkBase: prev.linkBase || globalFallback.linkBase,
    }));
  };

  const changeField = (name, value) => setForm((current) => ({ ...current, [name]: value }));

  const save = async (showSuccessToast = false) => {
    const emails = form.email.split(/[,;]/).map((e) => e.trim()).filter(Boolean);
    const badEmails = emails.filter((e) => !EMAIL_PATTERN.test(e));
    if (badEmails.length) {
      showNotice(`Not an e-mail id: ${badEmails.join(', ')}`, 'error');
      return false;
    }
    const rawPhone = form.phone.trim();
    if (rawPhone) {
      const parts = rawPhone.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
      const badPhone = parts.find((p) => {
        const digits = p.replace(/\D/g, '');
        return digits.length < 10 || digits.length > 15;
      });
      if (badPhone) {
        showNotice(`WhatsApp number invalid (${badPhone}): 10-15 digits`, 'error');
        return false;
      }
    }
    const linkBase = form.linkBase.trim().replace(/\/+$/, '');
    if (linkBase && !LINK_BASE_PATTERN.test(linkBase)) {
      showNotice('Link address like http://192.168.1.20:5001', 'error');
      return false;
    }

    setSaving(true);
    try {
      const normalizedEmail = emails.join(', ');
      if (selectedDept === GLOBAL_KEY) {
        await settingsApi.saveSettings({
          PO_DIRECTOR_EMAIL: normalizedEmail,
          PO_DIRECTOR_PHONE: rawPhone,
          PO_APPROVAL_LINK_BASE: linkBase,
        });
        setGlobalFallback({ email: normalizedEmail, phone: rawPhone, linkBase });
      } else {
        await settingsApi.updateDepartment(selectedDept, {
          head_email: normalizedEmail,
          head_number: rawPhone,
        });
        if (linkBase !== globalFallback.linkBase) {
          await settingsApi.saveSettings({ PO_APPROVAL_LINK_BASE: linkBase });
          setGlobalFallback((prev) => ({ ...prev, linkBase }));
        }
        setDepartments((list) =>
          list.map((d) => (String(d.id) === String(selectedDept) ? { ...d, head_email: normalizedEmail, head_number: rawPhone } : d)),
        );
      }
      setForm((prev) => ({ ...prev, email: normalizedEmail, phone: rawPhone, linkBase }));
      if (showSuccessToast) showNotice('PO approval contact saved');
      return true;
    } catch (error) {
      showNotice(error.response?.data?.error || 'Could not save', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  useSettingsSave(() => save(false), { busy: saving });

  const deptOptions = useMemo(() => [
    ...departments.map((d) => ({
      value: String(d.id),
      label: `${d.code ? `${d.code} — ` : ''}${d.name}${d.isactive === false || d.isactive === 0 ? ' (Inactive)' : ''}`,
    })),
    { value: GLOBAL_KEY, label: 'Default / Global Fallback' },
  ], [departments]);

  const activeDept = selectedDept !== GLOBAL_KEY ? departments.find((d) => String(d.id) === String(selectedDept)) : null;

  return (
    <SettingsCard
      icon={ShoppingCart}
      title="Purchase Order approval (Department-wise)"
      description="Choose a department and save its Approval Email & WhatsApp number. Approval requests route to the department(s) selected on PO items."
    >
      <CornerToast notice={notice} />
      <div className={APPROVAL_ROW}>
        <Field layout="col" label="Department">
          <SelectBox options={deptOptions} value={selectedDept} onValueChange={selectDepartment} />
        </Field>
        <Field layout="col" label={activeDept ? `${activeDept.name} Email(s)` : 'Fallback Email(s)'}>
          <Input
            data-allow-text=""
            className="tw:normal-case"
            placeholder="dept-head@company.com"
            value={form.email}
            onChange={(event) => changeField('email', event.target.value)}
          />
        </Field>
        <Field layout="col" label={activeDept ? `${activeDept.name} WhatsApp No.` : 'Fallback WhatsApp No.'}>
          <Input
            data-allow-text=""
            placeholder={modulePhone || '98XXXXXXXX'}
            value={form.phone}
            onChange={(event) => changeField('phone', event.target.value)}
          />
        </Field>
        <Field layout="col" label="Approval Link URL (optional)">
          <Input
            data-allow-text=""
            className="tw:normal-case"
            placeholder="http://192.168.1.20:5001"
            value={form.linkBase}
            onChange={(event) => changeField('linkBase', event.target.value)}
          />
        </Field>
        <div className="tw:flex tw:items-center tw:pt-2">
          <Button variant="default" disabled={saving} onClick={() => save(true)}>
            <Save /> {saving ? 'Saving...' : 'Save Contact'}
          </Button>
        </div>
      </div>
    </SettingsCard>
  );
}
