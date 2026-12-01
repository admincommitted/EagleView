import { CheckCircle, User } from 'lucide-react';
import { Badge } from '@/components/ui';
import UserActionsBar from './UserActionsBar';

// form title + the action buttons, at the top of the form card like every master
export default function UserProfileHeader({ ctx }) {
  const { selectedUser } = ctx;
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2.5">
        <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:text-[15px] tw:font-bold tw:tracking-[0.5px] tw:text-head tw:uppercase">
          <span className="tw:h-[18px] tw:w-2 tw:rounded tw:bg-primary" />
          <User className="tw:size-5 tw:text-primary" /> User Profile Settings
        </h3>
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">Manage account details and permissions.</p>
        {selectedUser && <Badge variant="success"><CheckCircle /> Created: {new Date(selectedUser.createdAt).toLocaleDateString('en-GB')}</Badge>}
      </div>
      <UserActionsBar ctx={ctx} />
    </div>
  );
}
