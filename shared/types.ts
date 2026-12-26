import type { Kind, OrgSettings, Role, Service, Status, TeamRole } from "./constants";
import type { MatrixLink } from "./matrix";
import type { SlidePhoto } from "./photos";
import type { Policy } from "./policy";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** `pending`: signed up but not approved yet. Sees a waiting screen until an admin approves. */
  status: "active" | "pending" | "blocked";
  department: string;
  phone: string;
  avatarUrl: string;
  teamRoles: TeamRole[];
  picDepartments: string[];
  createdAt: string;
  lastLoginAt: string;
  updatedAt: string;
  version: number;
  /** Raised to end every session of this account: logout, password change, admin reset. */
  sessionEpoch: number;
}

/** What other people may see about a user (no e-mail, no phone unless the user is DCM staff). */
export interface PublicUser {
  id: string;
  name: string;
  role: Role;
  department: string;
  avatarUrl: string;
  teamRoles: TeamRole[];
  picDepartments: string[];
  phone: string;
}

export interface Slide {
  copy: string;
  notes: string;
  ref: string;
  /** Photos the PJ uploaded for this part. Missing on slides saved before uploads existed. */
  photos?: SlidePhoto[];
}

/** Someone on a request's DCM team: their account id (empty when only the name is known) and name. */
export interface Assignee {
  id: string;
  name: string;
}

export interface LinkRef {
  label: string;
  url: string;
}

export interface RequestItem {
  id: string;
  code: string;
  title: string;
  program: string;
  department: string;
  kind: Kind;
  service: Service;
  format: string;
  slidesCount: number | null;
  publishDate: string;
  publishEnd: string;
  publishTime: string;
  scheduleNote: string;
  briefUrl: string;
  briefText: string;
  slides: Slide[];
  caption: string;
  assetsUrl: string;
  references: LinkRef[];
  notes: string;
  status: Status;
  statusAt: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  picId: string;
  picName: string;
  /** The first designer, kept for the single-designer places (the matrix's "PJ Desain", the workflow). */
  designerId: string;
  designerName: string;
  /**
   * Every designer on the request, the first one equal to designerId/designerName. Missing or empty
   * on rows saved before a request could have more than one: read it through `designersOf`.
   */
  designers?: Assignee[];
  socialId: string;
  socialName: string;
  resultUrl: string;
  resultNote: string;
  postUrl: string;
  publishedAt: string;
  designRevisions: number;
  copyRevisions: number;
  policyFlags: string[];
  submittedAt: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  source: "app" | "import" | "matrix";
  sourceRef: string;
  /** Its row in the Content Matrix, when the matrix sync is on. */
  matrix: MatrixLink | null;
}

/** Calendar entries other departments can see: no brief, no people. */
export type CalendarItem = Pick<
  RequestItem,
  "id" | "code" | "title" | "department" | "format" | "kind" | "publishDate" | "publishEnd" | "publishTime" | "status"
> & { mine: boolean };

export type ActivityType =
  | "created"
  | "edited"
  | "status"
  | "comment"
  | "assigned"
  | "revision"
  | "delivered"
  | "published"
  | "imported";

export interface Activity {
  id: string;
  requestId: string;
  at: string;
  actorId: string;
  actorName: string;
  type: ActivityType;
  fromStatus: string;
  toStatus: string;
  message: string;
  meta: Record<string, string>;
}

/** An activity row with its request's title and code, for the notifications list. */
export interface ActivityFeedItem extends Activity {
  requestTitle: string;
  requestCode: string;
}

export interface Department {
  id: string;
  name: string;
  aliases: string[];
  active: boolean;
  sort: number;
}

export interface Program {
  id: string;
  name: string;
  department: string;
  kind: "routine" | "event";
  formats: string;
  active: boolean;
  notes: string;
}

export interface AppSettings {
  policy: Policy;
  org: OrgSettings;
}

export interface Bootstrap {
  me: User;
  needsProfile: boolean;
  /** Every account keeps a password, so it can sign in with its name too; Google accounts set one in onboarding. */
  needsPassword: boolean;
  departments: Department[];
  programs: Program[];
  team: PublicUser[];
  settings: AppSettings;
  store: "sheets" | "kv" | "memory";
  today: string;
  /** Admins only: the address spreadsheets must be shared with. Empty without a service account. */
  serviceAccountEmail?: string;
  /** Admins only: accounts waiting for approval in Pengguna. */
  pendingUsers?: number;
}

export interface AppConfig {
  googleClientId: string;
  devLogin: boolean;
  storeReady: boolean;
  appName: string;
  /** Active division names, for the sign-up form. */
  departments: string[];
  /** Web Push public key; empty when notifications are not set up. */
  pushKey: string;
}
