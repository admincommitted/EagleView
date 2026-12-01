import { Clock, FileLock2, Save, ShieldCheck, ShieldX, Users } from 'lucide-react';
import { Badge, Button } from '@/components/ui';

const STAMP_FORMAT = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };
const stampText = (value) => new Date(value || Date.now()).toLocaleString('en-GB', STAMP_FORMAT).toUpperCase();

function KycStatus({ party }) {
  if (party?.kycStatus === 'APPROVED') return <Badge variant="success"><ShieldCheck /> KYC APPROVED</Badge>;
  if (party?.kycStatus === 'REJECTED') return <Badge variant="danger"><ShieldX /> KYC REJECTED</Badge>;
  if (party?.id && (!party.kycStatus || party.kycStatus === 'PENDING')) return <Badge variant="warning"><Clock /> KYC PENDING</Badge>;
  return null;
}

// the top of the form card, as on every master page: title and Save / Clear, then the KYC state and who changed the record
export default function PartyActionsSection({ ctx }) {
  const { selectedParty, setSelectedParty, deleteParty, openKycVault, saveParty, savingParty } = ctx;
  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2">
        <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:text-[15px] tw:font-bold tw:tracking-[0.5px] tw:text-head tw:uppercase">
          <span className="tw:h-[18px] tw:w-2 tw:rounded tw:bg-primary" />
          <Users className="tw:size-5 tw:text-primary" /> Unified Party Master
        </h3>
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
          <Button variant="outline" size="lg" onClick={openKycVault}><FileLock2 /> KYC Vault</Button>
          <Button variant="destructive" size="lg" onClick={deleteParty}>Delete</Button>
          <Button variant="default" size="lg" onClick={saveParty} disabled={savingParty} aria-busy={savingParty}>
            <Save /> {savingParty ? 'Saving...' : 'Save'}
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setSelectedParty(null)}>New / Clear</Button>
        </div>
      </div>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-6 tw:gap-y-1 tw:text-[11px] tw:text-muted-foreground">
        <KycStatus party={selectedParty} />
        {selectedParty?.kycLastSentAt && (
          <span className="tw:whitespace-nowrap">Sent for approval: {new Date(selectedParty.kycLastSentAt).toLocaleString()}</span>
        )}
        {selectedParty ? (
          <>
            <span><b className="tw:text-foreground">Created By:</b> ADMIN ({stampText(selectedParty.createdAt)})</span>
            <span><b className="tw:text-foreground">Last Modified By:</b> ADMIN ({stampText(selectedParty.updatedAt)})</span>
          </>
        ) : (
          <span>New Record Mode</span>
        )}
      </div>
    </div>
  );
}
