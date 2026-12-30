import type { PurchaseStage, TicketPriority, TicketStatus } from '@/constants/tickets';

export type CategoryType = 'IT' | 'ADMIN';

export interface Category {
  id: number;
  type: CategoryType;
  name: string;
  isActive: boolean;
  sortOrder: number;
  resolverIds: number[];
  /** the names of the active resolvers */
  resolvers: string[];
}

export type CategoryDraft = Omit<Category, 'id' | 'resolvers'> & { id?: number };

export interface DeskSettings {
  mailOn: boolean;
  whatsappOn: boolean;
  /** 0 = a resolved ticket never closes by itself */
  autoCloseDays: number;
  /** hours a ticket may take, 0 = no alert */
  slaHours: Record<TicketPriority, number>;
}

export interface DeskUser {
  id: number;
  name: string;
  department: string;
}

/** Who the user is on the Help Desk; the server decides it from the role, the rights and the categories. */
export interface DeskMe extends DeskSettings {
  id: number;
  name: string;
  branch: string;
  /** admin, or the Edit right of Help Desk: sees everything and keeps categories and settings */
  incharge: boolean;
  /** may read every ticket */
  seesAll: boolean;
  /** works on tickets: the incharge, or a resolver of a category */
  onDesk: boolean;
  resolverOf: number[];
  categories: Category[];
}

/** An asset of Asset & Stock that a ticket can be about. */
export interface DeskAsset {
  id: number;
  tag: string;
  name: string;
  assignedTo: string;
}

/** An asset recorded in the user's own name. */
export interface MyAsset extends DeskAsset {
  category: string;
  brand: string;
  serialNo: string;
  branch: string;
  location: string;
  assignedDate: string | null;
  machine: MachineLine[];
  openTickets: number;
}

/** A photo or PDF on the phone, not sent yet. */
export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size?: number;
  /** only in a browser */
  webFile?: File;
}

export interface TicketDraft {
  categoryId: string;
  priority: TicketPriority;
  subject: string;
  description: string;
  branch: string;
  assetId: string;
}

/** mine: raised by the user; desk: what they work on; all: every ticket */
export type TicketScope = 'mine' | 'desk' | 'all';

export interface TicketQuery {
  scope: TicketScope;
  status: string;
  type: string;
  branch: string;
  search: string;
}

export interface TicketChanges {
  priority?: TicketPriority;
  categoryId?: string;
}

export interface Ticket {
  id: number;
  ticketNo: string;
  type: CategoryType;
  categoryId: number;
  categoryName: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  subject: string;
  description: string | null;
  branch: string | null;
  department: string | null;
  createdAt: string;
  createdByName: string | null;
  assignedToId: number | null;
  assignedToName: string | null;
  assetTag: string | null;
  resolution: string | null;
  reopenCount: number;
  ageDays: number;
  /** hours past the time of its priority, 0 = in time */
  overdueHours: number;
  isMine: boolean;
}

/** A line of the ticket's record. */
export interface TicketEvent {
  id: number;
  kind: 'CREATED' | 'COMMENT' | 'STATUS' | 'ASSIGNED' | 'CHANGED' | 'PURCHASE';
  text: string | null;
  toStatus: TicketStatus | null;
  /** null when EagleView did it by itself */
  byId: number | null;
  byName: string | null;
  createdAt: string;
}

export interface TicketFile {
  id: number;
  name: string | null;
  url: string;
  byId: number | null;
  byName: string | null;
  createdAt: string;
  mayRemove: boolean;
}

export interface PersonCard {
  name: string;
  designation: string;
  department: string;
  branch: string;
  seatNo: string;
  mobile: string;
  email: string;
}

/** The IP address, computer name ... of a machine. */
export interface MachineLine {
  key: string;
  label: string;
  value: string;
}

export interface MachineCard {
  name: string;
  brand: string;
  serialNo: string;
  location: string;
  lines: MachineLine[];
}

export interface TicketPurchase {
  stage: PurchaseStage;
  text: string;
  /** the purchase order itself is sent only to those who may see it */
  poNumber?: string;
  status?: string;
  byName?: string;
}

/** What the user may do on the ticket now, decided by the server. */
export interface TicketActions {
  comment: boolean;
  take: boolean;
  assign: boolean;
  change: boolean;
  moves: TicketStatus[];
}

export interface TicketDetail extends Ticket {
  /** only for those who work on the ticket or read every ticket */
  raisedBy: PersonCard | null;
  machine: MachineCard | null;
  events: TicketEvent[];
  files: TicketFile[];
  purchases: TicketPurchase[];
  actions: TicketActions;
  assignable: { id: number; name: string }[];
}
