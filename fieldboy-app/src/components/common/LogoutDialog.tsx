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
      text="Your duty ends too. To come back you need your mobile number and the office code."
      confirmLabel="Log out"
      confirmIcon={LogOut}
      isBusy={isLeaving}
      onConfirm={logout}
      onCancel={onClose}
    />
  );
}
