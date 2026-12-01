import { CheckCircle, Lock, Printer, RefreshCw, Save, XCircle } from 'lucide-react';
import { Button } from '@/components/ui';

export default function UserActionsBar({ ctx }) {
  const { selectedUser, handlePrint, handleClear, handleEnableUser, handleDisableUser, handleLockUser, handleSave } = ctx;
  const inactiveStatus = selectedUser?.status && selectedUser.status !== 'active' ? selectedUser.status : '';
  return (
    <div className="tw:flex tw:flex-wrap tw:gap-2">
      <Button size="lg" onClick={handlePrint}><Printer /> Print</Button>
      <Button size="lg" onClick={handleClear}><RefreshCw /> Clear / New</Button>
      {inactiveStatus && <Button variant="success" size="lg" onClick={handleEnableUser}><CheckCircle /> Enable ({inactiveStatus})</Button>}
      <Button variant="destructive" size="lg" onClick={handleDisableUser}><XCircle /> Disable User</Button>
      <Button size="lg" onClick={handleLockUser}><Lock /> Lock</Button>
      <Button variant="default" size="lg" onClick={handleSave}><Save /> F7 SAVE</Button>
    </div>
  );
}
