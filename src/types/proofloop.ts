export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 120,
  ORG_NAME_MAX: 160,
  EMAIL_MAX: 254,
  ADDRESS_MAX: 400,
  PHONE_MAX: 40,
  TITLE_MAX: 200,
  DESCRIPTION_MAX: 3000,
  AGREEMENT_DESC_MAX: 4000,
  NOTES_MAX: 2000,
  PAYMENT_TERMS_MAX: 500,
  REFERENCE_MAX: 128,
  MAX_DELIVERABLE_ITEMS: 30,
  MAX_EVIDENCE_ITEMS: 10,
  MAX_INVOICE_ITEMS: 50,
} as const;

export type PlanTier = 'free' | 'starter' | 'professional' | 'business';
export type OrgRole = 'owner' | 'admin' | 'member';
export type ClientStatus = 'active' | 'archived';
export type ProjectStatus = 'draft' | 'active' | 'on_hold' | 'delayed' | 'completed';
export type AgreementStatus = 'draft' | 'sent' | 'acknowledged' | 'superseded';
export type BusinessDecision = 'pending' | 'accepted' | 'rejected';
export type ClientApprovalStatus = 'pending' | 'approved' | 'declined';
export type DeliverableStatus = 'submitted' | 'approved' | 'revision_requested';
export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'void';
export type PaymentMethod = 'bank_transfer' | 'card' | 'cash' | 'check' | 'wire' | 'other';
export type NotificationType = 'pending_approval' | 'upcoming_deadline' | 'overdue_invoice' | 'upcoming_payment';
export type NotificationStatus = 'unread' | 'read' | 'dismissed';
export type ReviewCategory = 'workflow' | 'agreements' | 'scope_changes' | 'client_portal' | 'invoicing' | 'general';
export type ReviewStatus = 'open' | 'under_review' | 'planned' | 'addressed';

export type AppPage =
  | 'landing'
  | 'signup'
  | 'login'
  | 'dashboard'
  | 'clients'
  | 'projects'
  | 'agreements'
  | 'scope-changes'
  | 'evidence'
  | 'portal'
  | 'invoices'
  | 'payments'
  | 'notifications'
  | 'analytics'
  | 'reviews'
  | 'settings';

export interface NotificationPrefs {
  pendingApprovals: boolean;
  upcomingDeadlines: boolean;
  overdueInvoices: boolean;
  upcomingPayments: boolean;
  leadDays: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  defaultOrgId?: string;
  timezone: string;
  preferredCurrency: string;
  notificationPrefs?: NotificationPrefs;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Organisation {
  id: string;
  name: string;
  ownerId: string;
  businessEmail: string;
  businessAddress?: string;
  taxLabel?: string;
  defaultTaxRateBps?: number;
  defaultCurrency: string;
  timezone: string;
  planTier: PlanTier;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrgMember {
  uid: string;
  email: string;
  displayName: string;
  role: OrgRole;
  status: 'active' | 'invited';
  createdAt?: unknown;
}

export interface PortalAccess {
  id: string;
  orgId: string;
  orgName: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  ownerId: string;
  createdAt?: unknown;
}

export interface Client {
  id: string;
  orgId: string;
  ownerId: string;
  name: string;
  company: string;
  email: string;
  phone?: string;
  address?: string;
  currency: string;
  timezone: string;
  status: ClientStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Project {
  id: string;
  orgId: string;
  ownerId: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  title: string;
  description?: string;
  status: ProjectStatus;
  currency: string;
  budgetCents: number;
  startDate: string;
  deadline: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Agreement {
  id: string;
  orgId: string;
  ownerId: string;
  projectId: string;
  projectTitle: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  title: string;
  description?: string;
  scopeSummary: string;
  deliverablesList: string[];
  priceCents: number;
  currency: string;
  startDate: string;
  deadline: string;
  paymentTerms: string;
  status: AgreementStatus;
  version: number;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  acknowledgementNote?: string;
  disclaimerAccepted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgreementVersion {
  id: string;
  orgId: string;
  ownerId: string;
  agreementId: string;
  version: number;
  title: string;
  scopeSummary: string;
  priceCents: number;
  currency: string;
  deadline: string;
  paymentTerms: string;
  changeSummary: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface ScopeChange {
  id: string;
  orgId: string;
  ownerId: string;
  projectId: string;
  projectTitle: string;
  agreementId: string;
  clientId: string;
  clientEmail: string;
  title: string;
  originalScope: string;
  requestedChange: string;
  priceDeltaCents: number;
  currency: string;
  deadlineImpactDays: number;
  newDeadline?: string;
  businessDecision: BusinessDecision;
  clientApproval: ClientApprovalStatus;
  decisionNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EvidenceItem {
  name: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  storageType: 'secure_upload' | 'external_link';
}

export interface Deliverable {
  id: string;
  orgId: string;
  ownerId: string;
  projectId: string;
  projectTitle: string;
  clientId: string;
  clientEmail: string;
  title: string;
  description: string;
  completionNotes?: string;
  evidenceItems: EvidenceItem[];
  status: DeliverableStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApprovalRecord {
  id: string;
  orgId: string;
  ownerId: string;
  projectId: string;
  clientId: string;
  clientEmail: string;
  entityType: 'agreement' | 'scope_change' | 'deliverable';
  entityId: string;
  entityTitle: string;
  decision: 'approved' | 'acknowledged' | 'revision_requested' | 'declined';
  comment?: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface Invoice {
  id: string;
  orgId: string;
  ownerId: string;
  projectId: string;
  projectTitle: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  taxLabel?: string;
  taxRateBps: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  items: InvoiceLineItem[];
  notes?: string;
  status: InvoiceStatus;
  idempotencyKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Payment {
  id: string;
  orgId: string;
  ownerId: string;
  invoiceId: string;
  invoiceNumber: string;
  projectId: string;
  clientId: string;
  clientEmail: string;
  amountCents: number;
  currency: string;
  paymentDate: string;
  method: PaymentMethod;
  reference: string;
  notes?: string;
  recordedBy: string;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  orgId: string;
  ownerId: string;
  type: NotificationType;
  entityType: string;
  entityId: string;
  title: string;
  message: string;
  dedupeKey: string;
  status: NotificationStatus;
  dueDate?: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  orgId: string;
  ownerId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export interface ReviewFeedback {
  id: string;
  orgId: string;
  ownerId: string;
  authorUid: string;
  authorName: string;
  authorEmail: string;
  clientId?: string;
  clientEmail?: string;
  authorRole: 'studio' | 'client';
  category: ReviewCategory;
  rating: number;
  title: string;
  suggestion: string;
  status: ReviewStatus;
  helpfulCount: number;
  responseNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
