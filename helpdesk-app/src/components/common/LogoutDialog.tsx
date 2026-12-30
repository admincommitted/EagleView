import { LogOut } from 'lucide-react-native';
import { useLogout } from '@/hooks/useLogout';
import { ConfirmDialog } from './ConfirmDialog';

interface LogoutDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Asks first, then logs out. */
export function LogoutDialog({ isOpen, onClose }: LogoutDialogProps) {
  const { logout, isLeaving } = useLogout();
  return (
    <ConfirmDialog
      isOpen={isOpen}
      title="Log out?"
      text="You will need your User ID and password to come back."
      confirmLabel="Log out"
      confirmIcon={LogOut}
      isBusy={isLeaving}
      onConfirm={logout}
      onCancel={onClose}
    />
  );
}
