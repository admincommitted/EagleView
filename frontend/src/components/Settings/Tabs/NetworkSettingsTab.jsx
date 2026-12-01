import { useSettingsSave } from '../settingsSave';
import useNetworkSettingsTab from './NetworkSettingsTabParts/useNetworkSettingsTab';
import NetworkSftpSettingsSection from './NetworkSettingsTabParts/sections/NetworkSftpSettingsSection';
import DescartesSelfDiagnosticsSection from './NetworkSettingsTabParts/sections/DescartesSelfDiagnosticsSection';

export default function NetworkSettingsTab() {
  const ctx = useNetworkSettingsTab();
  useSettingsSave(() => ctx.handleSave(), { busy: ctx.saving });
  return (
    <div className="tw:flex tw:w-full tw:flex-col tw:gap-3">
      <NetworkSftpSettingsSection ctx={ctx} />
      <DescartesSelfDiagnosticsSection ctx={ctx} />
    </div>
  );
}
