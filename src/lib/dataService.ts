import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  addDaysToDateString,
  computeInvoiceTotals,
  computeLineTotalCents,
  daysBetweenDates,
  toDateOnlyString,
} from './money';
import {
  FIELD_LIMITS,
  type Agreement,
  type AgreementVersion,
  type ApprovalRecord,
  type AuditLog,
  type Client,
  type Deliverable,
  type EvidenceItem,
  type Invoice,
  type InvoiceLineItem,
  type NotificationItem,
  type NotificationPrefs,
  type Organisation,
  type OrgMember,
  type OrgRole,
  type Payment,
  type PaymentMethod,
  type PortalAccess,
  type Project,
  type ProjectStatus,
  type ReviewCategory,
  type ReviewFeedback,
  type ReviewStatus,
  type ScopeChange,
  type UserProfile,
} from '../types/proofloop';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function clampStr(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

function cleanOptional(val: string | undefined, max: number): string | undefined {
  const trimmed = (val || '').trim();
  return trimmed.length > 0 ? trimmed.slice(0, max) : undefined;
}

export async function ensureUserAndOrg(user: User): Promise<{
  profile: UserProfile;
  organisations: Organisation[];
  activeOrg: Organisation;
}> {
  const uid = user.uid;
  const email = user.email || '';
  const displayName = clampStr(user.displayName || email.split('@')[0] || 'Founder', FIELD_LIMITS.DISPLAY_NAME_MAX);
  const userPath = `users/${uid}`;

  let profile: UserProfile;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const defaultPrefs: NotificationPrefs = {
        pendingApprovals: true,
        upcomingDeadlines: true,
        overdueInvoices: true,
        upcomingPayments: true,
        leadDays: 5,
      };
      const payload = {
        uid,
        email,
        displayName,
        timezone: tz.slice(0, 64),
        preferredCurrency: 'USD',
        notificationPrefs: defaultPrefs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', uid), payload);
      profile = {
        uid,
        email,
        displayName,
        timezone: tz,
        preferredCurrency: 'USD',
        notificationPrefs: defaultPrefs,
      };
    } else {
      profile = snap.data() as UserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  let organisations: Organisation[] = [];
  try {
    const orgQuery = query(
      collection(db, 'organisations'),
      where('ownerId', '==', uid),
      limit(20),
    );
    const snap = await getDocs(orgQuery);
    organisations = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Organisation, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'organisations');
  }

  if (organisations.length === 0) {
    const orgId = makeId('org');
    const tz = profile.timezone || 'UTC';
    const orgName = `${displayName}'s Studio`.slice(0, FIELD_LIMITS.ORG_NAME_MAX);
    const batch = writeBatch(db);
    const orgRef = doc(db, 'organisations', orgId);
    const memberRef = doc(db, 'organisations', orgId, 'members', uid);

    batch.set(orgRef, {
      name: orgName,
      ownerId: uid,
      businessEmail: email,
      taxLabel: 'Tax',
      defaultTaxRateBps: 0,
      defaultCurrency: profile.preferredCurrency || 'USD',
      timezone: tz,
      planTier: 'free',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid,
      email,
      displayName,
      role: 'owner',
      status: 'active',
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid), {
      defaultOrgId: orgId,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      const createdOrg: Organisation = {
        id: orgId,
        name: orgName,
        ownerId: uid,
        businessEmail: email,
        taxLabel: 'Tax',
        defaultTaxRateBps: 0,
        defaultCurrency: profile.preferredCurrency || 'USD',
        timezone: tz,
        planTier: 'free',
      };
      organisations = [createdOrg];
      profile = { ...profile, defaultOrgId: orgId };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `organisations/${orgId}`);
    }
  }

  const activeOrg =
    organisations.find((o) => o.id === profile.defaultOrgId) || organisations[0];

  return { profile, organisations, activeOrg };
}

export async function createOrganisation(
  user: User,
  name: string,
  defaultCurrency: string,
  timezone: string,
): Promise<Organisation> {
  const orgId = makeId('org');
  const email = user.email || '';
  const displayName = clampStr(user.displayName || email.split('@')[0] || 'Owner', FIELD_LIMITS.DISPLAY_NAME_MAX);
  const cleanName = clampStr(name, FIELD_LIMITS.ORG_NAME_MAX);

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', orgId), {
    name: cleanName,
    ownerId: user.uid,
    businessEmail: email,
    taxLabel: 'Tax',
    defaultTaxRateBps: 0,
    defaultCurrency,
    timezone,
    planTier: 'free',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', orgId, 'members', user.uid), {
    uid: user.uid,
    email,
    displayName,
    role: 'owner',
    status: 'active',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', user.uid), {
    defaultOrgId: orgId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      id: orgId,
      name: cleanName,
      ownerId: user.uid,
      businessEmail: email,
      taxLabel: 'Tax',
      defaultTaxRateBps: 0,
      defaultCurrency,
      timezone,
      planTier: 'free',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${orgId}`);
  }
}

export interface WorkspaceSnapshot {
  members: OrgMember[];
  clients: Client[];
  projects: Project[];
  agreements: Agreement[];
  agreementVersions: AgreementVersion[];
  scopeChanges: ScopeChange[];
  deliverables: Deliverable[];
  approvals: ApprovalRecord[];
  invoices: Invoice[];
  payments: Payment[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  reviews: ReviewFeedback[];
}

export async function loadOrgWorkspace(orgId: string): Promise<WorkspaceSnapshot> {
  const fetchList = async <T>(sub: string, orderField = 'createdAt'): Promise<T[]> => {
    const path = `organisations/${orgId}/${sub}`;
    try {
      const q = query(collection(db, 'organisations', orgId, sub), orderBy(orderField, 'desc'), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  const [
    members,
    clients,
    projects,
    agreements,
    agreementVersions,
    scopeChanges,
    deliverables,
    approvals,
    invoices,
    payments,
    notifications,
    auditLogs,
    reviews,
  ] = await Promise.all([
    fetchList<OrgMember>('members'),
    fetchList<Client>('clients'),
    fetchList<Project>('projects'),
    fetchList<Agreement>('agreements'),
    fetchList<AgreementVersion>('agreementVersions'),
    fetchList<ScopeChange>('scopeChanges'),
    fetchList<Deliverable>('deliverables'),
    fetchList<ApprovalRecord>('approvals'),
    fetchList<Invoice>('invoices'),
    fetchList<Payment>('payments'),
    fetchList<NotificationItem>('notifications'),
    fetchList<AuditLog>('auditLogs'),
    fetchList<ReviewFeedback>('reviews'),
  ]);

  return {
    members,
    clients,
    projects,
    agreements,
    agreementVersions,
    scopeChanges,
    deliverables,
    approvals,
    invoices,
    payments,
    notifications,
    auditLogs,
    reviews,
  };
}

function appendAudit(
  batch: ReturnType<typeof writeBatch>,
  orgId: string,
  ownerId: string,
  user: User,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
): void {
  const logId = makeId('log');
  batch.set(doc(db, 'organisations', orgId, 'auditLogs', logId), {
    orgId,
    ownerId,
    actorUid: user.uid,
    actorEmail: user.email || '',
    action: clampStr(action, 80),
    entityType: clampStr(entityType, 64),
    entityId,
    summary: clampStr(summary, 500),
    createdAt: serverTimestamp(),
  });
}

export async function createClient(
  org: Organisation,
  user: User,
  input: {
    name: string;
    company: string;
    email: string;
    phone?: string;
    address?: string;
    currency: string;
    timezone: string;
    notes?: string;
  },
): Promise<string> {
  const clientId = makeId('cli');
  const accessId = `${org.id}_${clientId}`;
  const batch = writeBatch(db);
  const clientEmail = clampStr(input.email.toLowerCase(), FIELD_LIMITS.EMAIL_MAX);
  const clientName = clampStr(input.name, FIELD_LIMITS.ORG_NAME_MAX);
  const company = clampStr(input.company, FIELD_LIMITS.ORG_NAME_MAX);

  const payload: Record<string, unknown> = {
    orgId: org.id,
    ownerId: user.uid,
    name: clientName,
    company,
    email: clientEmail,
    currency: input.currency,
    timezone: input.timezone,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const phone = cleanOptional(input.phone, FIELD_LIMITS.PHONE_MAX);
  const address = cleanOptional(input.address, FIELD_LIMITS.ADDRESS_MAX);
  const notes = cleanOptional(input.notes, FIELD_LIMITS.NOTES_MAX);
  if (phone) payload.phone = phone;
  if (address) payload.address = address;
  if (notes) payload.notes = notes;

  batch.set(doc(db, 'organisations', org.id, 'clients', clientId), payload);
  batch.set(doc(db, 'portalAccess', accessId), {
    orgId: org.id,
    orgName: org.name,
    clientId,
    clientName: `${clientName} (${company})`.slice(0, FIELD_LIMITS.ORG_NAME_MAX),
    clientEmail,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'client_created', 'client', clientId, `Added client ${clientName} (${company})`);

  try {
    await batch.commit();
    return clientId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/clients/${clientId}`);
  }
}

export async function updateClientRecord(
  org: Organisation,
  user: User,
  clientId: string,
  input: {
    name: string;
    company: string;
    email: string;
    phone?: string;
    address?: string;
    currency: string;
    timezone: string;
    status: 'active' | 'archived';
    notes?: string;
  },
): Promise<void> {
  const payload: Record<string, unknown> = {
    name: clampStr(input.name, FIELD_LIMITS.ORG_NAME_MAX),
    company: clampStr(input.company, FIELD_LIMITS.ORG_NAME_MAX),
    email: clampStr(input.email.toLowerCase(), FIELD_LIMITS.EMAIL_MAX),
    currency: input.currency,
    timezone: input.timezone,
    status: input.status,
    updatedAt: serverTimestamp(),
  };
  const phone = cleanOptional(input.phone, FIELD_LIMITS.PHONE_MAX);
  const address = cleanOptional(input.address, FIELD_LIMITS.ADDRESS_MAX);
  const notes = cleanOptional(input.notes, FIELD_LIMITS.NOTES_MAX);
  if (phone) payload.phone = phone;
  if (address) payload.address = address;
  if (notes) payload.notes = notes;

  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', org.id, 'clients', clientId), payload);
  appendAudit(
    batch,
    org.id,
    org.ownerId,
    user,
    input.status === 'archived' ? 'client_archived' : 'client_updated',
    'client',
    clientId,
    `Updated client ${input.name}`,
  );
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}/clients/${clientId}`);
  }
}

export async function createProject(
  org: Organisation,
  user: User,
  client: Client,
  input: {
    title: string;
    description?: string;
    status: ProjectStatus;
    currency: string;
    budgetCents: number;
    startDate: string;
    deadline: string;
  },
): Promise<string> {
  const projectId = makeId('prj');
  const payload: Record<string, unknown> = {
    orgId: org.id,
    ownerId: user.uid,
    clientId: client.id,
    clientName: `${client.name} · ${client.company}`.slice(0, FIELD_LIMITS.ORG_NAME_MAX),
    clientEmail: client.email,
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    status: input.status,
    currency: input.currency,
    budgetCents: Math.max(0, Math.round(input.budgetCents)),
    startDate: input.startDate,
    deadline: input.deadline,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const desc = cleanOptional(input.description, FIELD_LIMITS.DESCRIPTION_MAX);
  if (desc) payload.description = desc;

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'projects', projectId), payload);
  appendAudit(batch, org.id, org.ownerId, user, 'project_created', 'project', projectId, `Created project "${input.title}"`);
  try {
    await batch.commit();
    return projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/projects/${projectId}`);
  }
}

export async function updateProjectStatus(
  org: Organisation,
  user: User,
  project: Project,
  status: ProjectStatus,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', org.id, 'projects', project.id), {
    status,
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'project_status_updated', 'project', project.id, `Project "${project.title}" marked ${status}`);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}/projects/${project.id}`);
  }
}

export async function createAgreement(
  org: Organisation,
  user: User,
  project: Project,
  input: {
    title: string;
    description?: string;
    scopeSummary: string;
    deliverablesList: string[];
    priceCents: number;
    currency: string;
    startDate: string;
    deadline: string;
    paymentTerms: string;
    status: 'draft' | 'sent';
  },
): Promise<string> {
  const agreementId = makeId('agr');
  const versionId = makeId('agv');
  const cleanDeliverables = input.deliverablesList
    .map((d) => d.trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.MAX_DELIVERABLE_ITEMS);

  const payload: Record<string, unknown> = {
    orgId: org.id,
    ownerId: user.uid,
    projectId: project.id,
    projectTitle: project.title,
    clientId: project.clientId,
    clientName: project.clientName,
    clientEmail: project.clientEmail,
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    scopeSummary: clampStr(input.scopeSummary, FIELD_LIMITS.AGREEMENT_DESC_MAX),
    deliverablesList: cleanDeliverables,
    priceCents: Math.max(0, Math.round(input.priceCents)),
    currency: input.currency,
    startDate: input.startDate,
    deadline: input.deadline,
    paymentTerms: clampStr(input.paymentTerms, FIELD_LIMITS.PAYMENT_TERMS_MAX),
    status: input.status,
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const desc = cleanOptional(input.description, FIELD_LIMITS.AGREEMENT_DESC_MAX);
  if (desc) payload.description = desc;

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'agreements', agreementId), payload);
  batch.set(doc(db, 'organisations', org.id, 'agreementVersions', versionId), {
    orgId: org.id,
    ownerId: user.uid,
    agreementId,
    version: 1,
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    scopeSummary: clampStr(input.scopeSummary, FIELD_LIMITS.AGREEMENT_DESC_MAX),
    priceCents: Math.max(0, Math.round(input.priceCents)),
    currency: input.currency,
    deadline: input.deadline,
    paymentTerms: clampStr(input.paymentTerms, FIELD_LIMITS.PAYMENT_TERMS_MAX),
    changeSummary: 'Initial agreement version v1 created',
    createdBy: user.email || user.uid,
    createdAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'agreement_created', 'agreement', agreementId, `Created agreement "${input.title}" (v1)`);

  try {
    await batch.commit();
    return agreementId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/agreements/${agreementId}`);
  }
}

export async function reviseAgreement(
  org: Organisation,
  user: User,
  agreement: Agreement,
  input: {
    title: string;
    scopeSummary: string;
    deliverablesList: string[];
    priceCents: number;
    deadline: string;
    paymentTerms: string;
    changeSummary: string;
    sendToClient: boolean;
  },
): Promise<void> {
  const nextVersion = agreement.version + 1;
  const versionId = makeId('agv');
  const cleanDeliverables = input.deliverablesList
    .map((d) => d.trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.MAX_DELIVERABLE_ITEMS);

  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', org.id, 'agreements', agreement.id), {
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    scopeSummary: clampStr(input.scopeSummary, FIELD_LIMITS.AGREEMENT_DESC_MAX),
    deliverablesList: cleanDeliverables,
    priceCents: Math.max(0, Math.round(input.priceCents)),
    deadline: input.deadline,
    paymentTerms: clampStr(input.paymentTerms, FIELD_LIMITS.PAYMENT_TERMS_MAX),
    status: input.sendToClient ? 'sent' : 'draft',
    version: nextVersion,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'agreementVersions', versionId), {
    orgId: org.id,
    ownerId: user.uid,
    agreementId: agreement.id,
    version: nextVersion,
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    scopeSummary: clampStr(input.scopeSummary, FIELD_LIMITS.AGREEMENT_DESC_MAX),
    priceCents: Math.max(0, Math.round(input.priceCents)),
    currency: agreement.currency,
    deadline: input.deadline,
    paymentTerms: clampStr(input.paymentTerms, FIELD_LIMITS.PAYMENT_TERMS_MAX),
    changeSummary: clampStr(input.changeSummary || `Revised to v${nextVersion}`, 1000),
    createdBy: user.email || user.uid,
    createdAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'agreement_revised', 'agreement', agreement.id, `Revised agreement "${input.title}" to v${nextVersion}`);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}/agreements/${agreement.id}`);
  }
}

export async function sendAgreementToClient(
  org: Organisation,
  user: User,
  agreement: Agreement,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', org.id, 'agreements', agreement.id), {
    status: 'sent',
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'agreement_sent', 'agreement', agreement.id, `Sent agreement "${agreement.title}" v${agreement.version} to client`);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}/agreements/${agreement.id}`);
  }
}

export async function acknowledgeAgreement(
  orgId: string,
  user: User,
  agreement: Agreement,
  note?: string,
): Promise<void> {
  const approvalId = makeId('apr');
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  const updatePayload: Record<string, unknown> = {
    status: 'acknowledged',
    acknowledgedBy: user.email || user.uid,
    acknowledgedAt: nowIso,
    disclaimerAccepted: true,
    updatedAt: serverTimestamp(),
  };
  const cleanNote = cleanOptional(note, 1000);
  if (cleanNote) updatePayload.acknowledgementNote = cleanNote;

  batch.update(doc(db, 'organisations', orgId, 'agreements', agreement.id), updatePayload);
  batch.set(doc(db, 'organisations', orgId, 'approvals', approvalId), {
    orgId,
    ownerId: agreement.ownerId,
    projectId: agreement.projectId,
    clientId: agreement.clientId,
    clientEmail: agreement.clientEmail,
    entityType: 'agreement',
    entityId: agreement.id,
    entityTitle: `${agreement.title} (v${agreement.version})`.slice(0, FIELD_LIMITS.TITLE_MAX),
    decision: 'acknowledged',
    ...(cleanNote ? { comment: cleanNote } : {}),
    actorUid: user.uid,
    actorEmail: user.email || '',
    createdAt: serverTimestamp(),
  });
  appendAudit(batch, orgId, agreement.ownerId, user, 'agreement_acknowledged', 'agreement', agreement.id, `Agreement "${agreement.title}" acknowledged by ${user.email}`);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${orgId}/agreements/${agreement.id}`);
  }
}

export async function createScopeChange(
  org: Organisation,
  user: User,
  agreement: Agreement,
  input: {
    title: string;
    requestedChange: string;
    priceDeltaCents: number;
    deadlineImpactDays: number;
  },
): Promise<string> {
  const changeId = makeId('chg');
  const newDeadline = addDaysToDateString(agreement.deadline, input.deadlineImpactDays);

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'scopeChanges', changeId), {
    orgId: org.id,
    ownerId: user.uid,
    projectId: agreement.projectId,
    projectTitle: agreement.projectTitle,
    agreementId: agreement.id,
    clientId: agreement.clientId,
    clientEmail: agreement.clientEmail,
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    originalScope: clampStr(agreement.scopeSummary, FIELD_LIMITS.DESCRIPTION_MAX),
    requestedChange: clampStr(input.requestedChange, FIELD_LIMITS.DESCRIPTION_MAX),
    priceDeltaCents: Math.round(input.priceDeltaCents),
    currency: agreement.currency,
    deadlineImpactDays: Math.round(input.deadlineImpactDays),
    newDeadline,
    businessDecision: 'pending',
    clientApproval: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'scope_change_logged', 'scope_change', changeId, `Logged scope change "${input.title}" preserving original agreement`);

  try {
    await batch.commit();
    return changeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/scopeChanges/${changeId}`);
  }
}

export async function decideScopeChangeBusiness(
  org: Organisation,
  user: User,
  change: ScopeChange,
  decision: 'accepted' | 'rejected',
  note?: string,
): Promise<void> {
  const batch = writeBatch(db);
  const cleanNote = cleanOptional(note, 1000);
  batch.update(doc(db, 'organisations', org.id, 'scopeChanges', change.id), {
    businessDecision: decision,
    ...(cleanNote ? { decisionNote: cleanNote } : {}),
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, `scope_change_${decision}`, 'scope_change', change.id, `Business ${decision} scope change "${change.title}"`);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}/scopeChanges/${change.id}`);
  }
}

export async function decideScopeChangeClient(
  orgId: string,
  user: User,
  change: ScopeChange,
  decision: 'approved' | 'declined',
  note?: string,
): Promise<void> {
  const approvalId = makeId('apr');
  const cleanNote = cleanOptional(note, 1000);
  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', orgId, 'scopeChanges', change.id), {
    clientApproval: decision,
    ...(cleanNote ? { decisionNote: cleanNote } : {}),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', orgId, 'approvals', approvalId), {
    orgId,
    ownerId: change.ownerId,
    projectId: change.projectId,
    clientId: change.clientId,
    clientEmail: change.clientEmail,
    entityType: 'scope_change',
    entityId: change.id,
    entityTitle: change.title,
    decision,
    ...(cleanNote ? { comment: cleanNote } : {}),
    actorUid: user.uid,
    actorEmail: user.email || '',
    createdAt: serverTimestamp(),
  });
  appendAudit(batch, orgId, change.ownerId, user, `scope_change_client_${decision}`, 'scope_change', change.id, `Client ${decision} scope change "${change.title}"`);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${orgId}/scopeChanges/${change.id}`);
  }
}

export async function uploadEvidenceFile(orgId: string, file: File): Promise<EvidenceItem> {
  const allowedTypes = [
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/zip',
  ];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Unsupported file type. Allowed: PNG, JPG, WEBP, PDF, TXT, CSV, ZIP.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('File exceeds the 4 MB upload limit.');
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in required before uploading evidence.');
  }
  const token = await currentUser.getIdToken();

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const resp = await fetch('/api/uploads', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      orgId,
      fileName: file.name,
      mimeType: file.type,
      base64Data,
    }),
  });

  if (!resp.ok) {
    const body = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'File upload failed.');
  }
  return (await resp.json()) as EvidenceItem;
}

export async function submitDeliverable(
  org: Organisation,
  user: User,
  project: Project,
  input: {
    title: string;
    description: string;
    completionNotes?: string;
    evidenceItems: EvidenceItem[];
  },
): Promise<string> {
  const deliverableId = makeId('del');
  const cleanNotes = cleanOptional(input.completionNotes, FIELD_LIMITS.DESCRIPTION_MAX);
  const nowIso = new Date().toISOString();

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'deliverables', deliverableId), {
    orgId: org.id,
    ownerId: user.uid,
    projectId: project.id,
    projectTitle: project.title,
    clientId: project.clientId,
    clientEmail: project.clientEmail,
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    description: clampStr(input.description, FIELD_LIMITS.DESCRIPTION_MAX),
    ...(cleanNotes ? { completionNotes: cleanNotes } : {}),
    evidenceItems: input.evidenceItems.slice(0, FIELD_LIMITS.MAX_EVIDENCE_ITEMS),
    status: 'submitted',
    submittedAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'deliverable_submitted', 'deliverable', deliverableId, `Submitted delivery evidence "${input.title}"`);

  try {
    await batch.commit();
    return deliverableId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/deliverables/${deliverableId}`);
  }
}

export async function reviewDeliverable(
  orgId: string,
  user: User,
  deliverable: Deliverable,
  decision: 'approved' | 'revision_requested',
  reviewNote?: string,
): Promise<void> {
  const approvalId = makeId('apr');
  const nowIso = new Date().toISOString();
  const cleanNote = cleanOptional(reviewNote, FIELD_LIMITS.NOTES_MAX);

  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', orgId, 'deliverables', deliverable.id), {
    status: decision,
    reviewedAt: nowIso,
    reviewedBy: user.email || user.uid,
    ...(cleanNote ? { reviewNote: cleanNote } : {}),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', orgId, 'approvals', approvalId), {
    orgId,
    ownerId: deliverable.ownerId,
    projectId: deliverable.projectId,
    clientId: deliverable.clientId,
    clientEmail: deliverable.clientEmail,
    entityType: 'deliverable',
    entityId: deliverable.id,
    entityTitle: deliverable.title,
    decision,
    ...(cleanNote ? { comment: cleanNote } : {}),
    actorUid: user.uid,
    actorEmail: user.email || '',
    createdAt: serverTimestamp(),
  });
  appendAudit(
    batch,
    orgId,
    deliverable.ownerId,
    user,
    `deliverable_${decision}`,
    'deliverable',
    deliverable.id,
    `Deliverable "${deliverable.title}" marked ${decision.replace('_', ' ')}`,
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${orgId}/deliverables/${deliverable.id}`);
  }
}

export async function createInvoice(
  org: Organisation,
  user: User,
  project: Project,
  existingInvoices: Invoice[],
  input: {
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    currency: string;
    taxLabel: string;
    taxRateBps: number;
    items: Array<{ description: string; quantity: number; unitPriceCents: number }>;
    notes?: string;
    status: 'draft' | 'issued';
    idempotencyKey: string;
  },
): Promise<string> {
  const cleanNum = clampStr(input.invoiceNumber, 64);
  if (existingInvoices.some((inv) => inv.idempotencyKey === input.idempotencyKey)) {
    throw new Error('This invoice submission was already processed.');
  }
  if (existingInvoices.some((inv) => inv.invoiceNumber.toLowerCase() === cleanNum.toLowerCase())) {
    throw new Error(`Invoice number "${cleanNum}" already exists. Use a unique invoice number.`);
  }

  const lineItems: InvoiceLineItem[] = input.items
    .filter((it) => it.description.trim().length > 0)
    .slice(0, FIELD_LIMITS.MAX_INVOICE_ITEMS)
    .map((it) => ({
      description: clampStr(it.description, 240),
      quantity: Math.max(0.01, Number(it.quantity)),
      unitPriceCents: Math.max(0, Math.round(it.unitPriceCents)),
      lineTotalCents: computeLineTotalCents(it.quantity, it.unitPriceCents),
    }));

  if (lineItems.length === 0) {
    throw new Error('At least one valid invoice line item is required.');
  }

  const { subtotalCents, taxCents, totalCents } = computeInvoiceTotals(lineItems, input.taxRateBps);
  const invoiceId = makeId('inv');
  const cleanNotes = cleanOptional(input.notes, FIELD_LIMITS.NOTES_MAX);

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'invoices', invoiceId), {
    orgId: org.id,
    ownerId: user.uid,
    projectId: project.id,
    projectTitle: project.title,
    clientId: project.clientId,
    clientName: project.clientName,
    clientEmail: project.clientEmail,
    invoiceNumber: cleanNum,
    issueDate: input.issueDate,
    dueDate: input.dueDate,
    currency: input.currency,
    taxLabel: clampStr(input.taxLabel || 'Tax', 40),
    taxRateBps: Math.max(0, Math.min(5000, Math.round(input.taxRateBps))),
    subtotalCents,
    taxCents,
    totalCents,
    paidCents: 0,
    balanceCents: totalCents,
    items: lineItems,
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    status: input.status,
    idempotencyKey: input.idempotencyKey,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'invoice_created', 'invoice', invoiceId, `Created invoice ${cleanNum} for ${project.title}`);

  try {
    await batch.commit();
    return invoiceId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/invoices/${invoiceId}`);
  }
}

export async function recordManualPayment(
  org: Organisation,
  user: User,
  invoice: Invoice,
  input: {
    amountCents: number;
    paymentDate: string;
    method: PaymentMethod;
    reference: string;
    notes?: string;
  },
): Promise<string> {
  const amountCents = Math.round(input.amountCents);
  if (amountCents <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  if (amountCents > invoice.balanceCents) {
    throw new Error('Payment amount exceeds the remaining invoice balance.');
  }

  const paymentId = makeId('pay');
  const nextPaid = invoice.paidCents + amountCents;
  const nextBalance = Math.max(0, invoice.totalCents - nextPaid);
  const nextStatus = nextBalance === 0 ? 'paid' : 'partially_paid';
  const cleanNotes = cleanOptional(input.notes, 1000);

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'payments', paymentId), {
    orgId: org.id,
    ownerId: user.uid,
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    projectId: invoice.projectId,
    clientId: invoice.clientId,
    clientEmail: invoice.clientEmail,
    amountCents,
    currency: invoice.currency,
    paymentDate: input.paymentDate,
    method: input.method,
    reference: clampStr(input.reference, FIELD_LIMITS.REFERENCE_MAX),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    recordedBy: user.email || user.uid,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'organisations', org.id, 'invoices', invoice.id), {
    paidCents: nextPaid,
    balanceCents: nextBalance,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  appendAudit(
    batch,
    org.id,
    org.ownerId,
    user,
    'payment_recorded',
    'payment',
    paymentId,
    `Recorded manual payment (${input.reference}) on ${invoice.invoiceNumber}`,
  );

  try {
    await batch.commit();
    return paymentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/payments/${paymentId}`);
  }
}

export async function voidInvoice(
  org: Organisation,
  user: User,
  invoice: Invoice,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', org.id, 'invoices', invoice.id), {
    status: 'void',
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'invoice_voided', 'invoice', invoice.id, `Voided invoice ${invoice.invoiceNumber}`);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}/invoices/${invoice.id}`);
  }
}

export async function syncAutomatedReminders(
  org: Organisation,
  user: User,
  prefs: NotificationPrefs,
  data: WorkspaceSnapshot,
): Promise<number> {
  const today = toDateOnlyString();
  const leadDays = Math.max(1, Math.min(30, prefs.leadDays || 5));
  const existingKeys = new Set(data.notifications.map((n) => n.dedupeKey));
  const candidates: Array<Omit<NotificationItem, 'id' | 'createdAt'>> = [];

  if (prefs.pendingApprovals) {
    for (const ag of data.agreements) {
      if (ag.status === 'sent') {
        const dedupeKey = `pending_approval:agreement:${ag.id}:v${ag.version}`;
        if (!existingKeys.has(dedupeKey)) {
          candidates.push({
            orgId: org.id,
            ownerId: user.uid,
            type: 'pending_approval',
            entityType: 'agreement',
            entityId: ag.id,
            title: `Agreement awaiting client acknowledgement`,
            message: `${ag.title} (v${ag.version}) sent to ${ag.clientName} has not been acknowledged yet.`,
            dedupeKey,
            status: 'unread',
            dueDate: ag.deadline,
          });
        }
      }
    }
    for (const del of data.deliverables) {
      if (del.status === 'submitted') {
        const dedupeKey = `pending_approval:deliverable:${del.id}`;
        if (!existingKeys.has(dedupeKey)) {
          candidates.push({
            orgId: org.id,
            ownerId: user.uid,
            type: 'pending_approval',
            entityType: 'deliverable',
            entityId: del.id,
            title: `Deliverable awaiting client review`,
            message: `"${del.title}" on ${del.projectTitle} is awaiting client approval.`,
            dedupeKey,
            status: 'unread',
          });
        }
      }
    }
  }

  if (prefs.upcomingDeadlines) {
    for (const prj of data.projects) {
      if (prj.status !== 'completed') {
        const delta = daysBetweenDates(today, prj.deadline);
        if (delta >= 0 && delta <= leadDays) {
          const dedupeKey = `upcoming_deadline:project:${prj.id}:${prj.deadline}`;
          if (!existingKeys.has(dedupeKey)) {
            candidates.push({
              orgId: org.id,
              ownerId: user.uid,
              type: 'upcoming_deadline',
              entityType: 'project',
              entityId: prj.id,
              title: `Upcoming project deadline (${delta === 0 ? 'today' : `in ${delta}d`})`,
              message: `${prj.title} for ${prj.clientName} is due on ${prj.deadline}.`,
              dedupeKey,
              status: 'unread',
              dueDate: prj.deadline,
            });
          }
        }
      }
    }
  }

  for (const inv of data.invoices) {
    if (inv.status === 'void' || inv.status === 'paid' || inv.balanceCents <= 0) continue;
    const delta = daysBetweenDates(today, inv.dueDate);
    if (prefs.overdueInvoices && delta < 0) {
      const dedupeKey = `overdue_invoice:${inv.id}:${inv.dueDate}`;
      if (!existingKeys.has(dedupeKey)) {
        candidates.push({
          orgId: org.id,
          ownerId: user.uid,
          type: 'overdue_invoice',
          entityType: 'invoice',
          entityId: inv.id,
          title: `Overdue invoice ${inv.invoiceNumber}`,
          message: `Invoice ${inv.invoiceNumber} (${inv.clientName}) is ${Math.abs(delta)} day(s) past due.`,
          dedupeKey,
          status: 'unread',
          dueDate: inv.dueDate,
        });
      }
    } else if (prefs.upcomingPayments && delta >= 0 && delta <= leadDays) {
      const dedupeKey = `upcoming_payment:${inv.id}:${inv.dueDate}`;
      if (!existingKeys.has(dedupeKey)) {
        candidates.push({
          orgId: org.id,
          ownerId: user.uid,
          type: 'upcoming_payment',
          entityType: 'invoice',
          entityId: inv.id,
          title: `Payment due soon on ${inv.invoiceNumber}`,
          message: `${inv.invoiceNumber} for ${inv.clientName} is due on ${inv.dueDate}.`,
          dedupeKey,
          status: 'unread',
          dueDate: inv.dueDate,
        });
      }
    }
  }

  if (candidates.length === 0) return 0;

  const batch = writeBatch(db);
  for (const item of candidates.slice(0, 15)) {
    const notifId = makeId('ntf');
    batch.set(doc(db, 'organisations', org.id, 'notifications', notifId), {
      ...item,
      createdAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return Math.min(candidates.length, 15);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/notifications`);
  }
}

export async function updateNotificationStatus(
  orgId: string,
  notificationId: string,
  status: 'read' | 'dismissed',
): Promise<void> {
  try {
    if (status === 'dismissed') {
      await deleteDoc(doc(db, 'organisations', orgId, 'notifications', notificationId));
    } else {
      await updateDoc(doc(db, 'organisations', orgId, 'notifications', notificationId), { status });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${orgId}/notifications/${notificationId}`);
  }
}

export async function updateSettings(
  org: Organisation,
  user: User,
  input: {
    orgName: string;
    businessEmail: string;
    businessAddress?: string;
    taxLabel?: string;
    defaultTaxRateBps: number;
    defaultCurrency: string;
    timezone: string;
    displayName: string;
    notificationPrefs: NotificationPrefs;
  },
): Promise<void> {
  const batch = writeBatch(db);
  const orgUpdate: Record<string, unknown> = {
    name: clampStr(input.orgName, FIELD_LIMITS.ORG_NAME_MAX),
    businessEmail: clampStr(input.businessEmail, FIELD_LIMITS.EMAIL_MAX),
    defaultTaxRateBps: Math.max(0, Math.min(5000, Math.round(input.defaultTaxRateBps))),
    defaultCurrency: input.defaultCurrency,
    timezone: input.timezone,
    updatedAt: serverTimestamp(),
  };
  const addr = cleanOptional(input.businessAddress, FIELD_LIMITS.ADDRESS_MAX);
  const taxLbl = cleanOptional(input.taxLabel, 40);
  if (addr) orgUpdate.businessAddress = addr;
  if (taxLbl) orgUpdate.taxLabel = taxLbl;

  batch.update(doc(db, 'organisations', org.id), orgUpdate);
  batch.update(doc(db, 'users', user.uid), {
    displayName: clampStr(input.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX),
    timezone: input.timezone,
    preferredCurrency: input.defaultCurrency,
    notificationPrefs: input.notificationPrefs,
    updatedAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'settings_updated', 'organisation', org.id, `Updated workspace settings and notification preferences`);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}`);
  }
}

export async function addMemberRole(
  org: Organisation,
  user: User,
  memberUid: string,
  memberEmail: string,
  memberName: string,
  role: OrgRole,
): Promise<void> {
  const cleanUid = clampStr(memberUid, 128);
  if (!/^[a-zA-Z0-9_-]+$/.test(cleanUid)) {
    throw new Error('Member UID may only contain letters, numbers, underscores, and hyphens.');
  }
  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'members', cleanUid), {
    uid: cleanUid,
    email: clampStr(memberEmail.toLowerCase(), FIELD_LIMITS.EMAIL_MAX),
    displayName: clampStr(memberName, FIELD_LIMITS.DISPLAY_NAME_MAX),
    role,
    status: 'invited',
    createdAt: serverTimestamp(),
  });
  appendAudit(batch, org.id, org.ownerId, user, 'member_added', 'member', cleanUid, `Added ${memberEmail} with role ${role}`);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${org.id}/members/${cleanUid}`);
  }
}

export async function loadClientPortalRecords(userEmail: string): Promise<{
  accessList: PortalAccess[];
  projects: Project[];
  agreements: Agreement[];
  scopeChanges: ScopeChange[];
  deliverables: Deliverable[];
  invoices: Invoice[];
  payments: Payment[];
  reviews: ReviewFeedback[];
}> {
  const cleanEmail = userEmail.toLowerCase();
  let accessList: PortalAccess[] = [];
  try {
    const q = query(
      collection(db, 'portalAccess'),
      where('clientEmail', '==', cleanEmail),
      limit(20),
    );
    const snap = await getDocs(q);
    accessList = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PortalAccess, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portalAccess');
  }

  const orgIds = Array.from(new Set(accessList.map((a) => a.orgId)));
  const projects: Project[] = [];
  const agreements: Agreement[] = [];
  const scopeChanges: ScopeChange[] = [];
  const deliverables: Deliverable[] = [];
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  const reviews: ReviewFeedback[] = [];

  for (const orgId of orgIds) {
    const fetchScoped = async <T>(sub: string): Promise<T[]> => {
      try {
        const q = query(
          collection(db, 'organisations', orgId, sub),
          where('clientEmail', '==', cleanEmail),
          limit(50),
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, `organisations/${orgId}/${sub}`);
      }
    };

    const [p, a, sc, del, inv, pay, rev] = await Promise.all([
      fetchScoped<Project>('projects'),
      fetchScoped<Agreement>('agreements'),
      fetchScoped<ScopeChange>('scopeChanges'),
      fetchScoped<Deliverable>('deliverables'),
      fetchScoped<Invoice>('invoices'),
      fetchScoped<Payment>('payments'),
      fetchScoped<ReviewFeedback>('reviews'),
    ]);
    projects.push(...p);
    agreements.push(...a);
    scopeChanges.push(...sc);
    deliverables.push(...del);
    invoices.push(...inv);
    payments.push(...pay);
    reviews.push(...rev);
  }

  return { accessList, projects, agreements, scopeChanges, deliverables, invoices, payments, reviews };
}

/**
 * Seeds a concise 8-document sample workflow on explicit user click so new workspaces
 * can explore Agreement -> Scope Change -> Evidence -> Invoice -> Payment end-to-end.
 */
export async function seedSampleWorkflow(org: Organisation, user: User): Promise<void> {
  const clientId = makeId('cli');
  const projectId = makeId('prj');
  const agreementId = makeId('agr');
  const versionId = makeId('agv');
  const changeId = makeId('chg');
  const deliverableId = makeId('del');
  const invoiceId = makeId('inv');
  const paymentId = makeId('pay');

  const today = toDateOnlyString();
  const dueSoon = addDaysToDateString(today, 7);
  const start = addDaysToDateString(today, -14);
  const clientEmail = (user.email || 'client@northstar-retail.example').toLowerCase();

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', org.id, 'clients', clientId), {
    orgId: org.id,
    ownerId: user.uid,
    name: 'Clara Vance',
    company: 'Northstar Logistics Ltd',
    email: clientEmail,
    phone: '+44 20 7946 0192',
    address: '42 Bishopsgate, London EC2N 4AH',
    currency: org.defaultCurrency,
    timezone: org.timezone,
    status: 'active',
    notes: 'Sample client account (uses your signed-in email so you can test the Client Approval Portal immediately).',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'portalAccess', `${org.id}_${clientId}`), {
    orgId: org.id,
    orgName: org.name,
    clientId,
    clientName: 'Clara Vance (Northstar Logistics Ltd)',
    clientEmail,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'projects', projectId), {
    orgId: org.id,
    ownerId: user.uid,
    clientId,
    clientName: 'Clara Vance · Northstar Logistics Ltd',
    clientEmail,
    title: 'Customer Portal & Checkout Redesign',
    description: 'End-to-end UX architecture, component library, and responsive checkout implementation.',
    status: 'active',
    currency: org.defaultCurrency,
    budgetCents: 650000,
    startDate: start,
    deadline: dueSoon,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'agreements', agreementId), {
    orgId: org.id,
    ownerId: user.uid,
    projectId,
    projectTitle: 'Customer Portal & Checkout Redesign',
    clientId,
    clientName: 'Clara Vance · Northstar Logistics Ltd',
    clientEmail,
    title: 'Master Statement of Work — Portal Redesign',
    scopeSummary: 'Design system tokens, 12 responsive application templates, and accessible checkout validation.',
    deliverablesList: [
      'UI System Architecture & Typography Specification',
      'Interactive Staging Build & QA Sign-off',
      'Production Handover & Documentation',
    ],
    priceCents: 650000,
    currency: org.defaultCurrency,
    startDate: start,
    deadline: dueSoon,
    paymentTerms: '50% deposit upon acknowledgement, 50% upon final deliverable approval (Net 14).',
    status: 'sent',
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'agreementVersions', versionId), {
    orgId: org.id,
    ownerId: user.uid,
    agreementId,
    version: 1,
    title: 'Master Statement of Work — Portal Redesign',
    scopeSummary: 'Design system tokens, 12 responsive application templates, and accessible checkout validation.',
    priceCents: 650000,
    currency: org.defaultCurrency,
    deadline: dueSoon,
    paymentTerms: '50% deposit upon acknowledgement, 50% upon final deliverable approval (Net 14).',
    changeSummary: 'Initial baseline agreement v1',
    createdBy: user.email || user.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'scopeChanges', changeId), {
    orgId: org.id,
    ownerId: user.uid,
    projectId,
    projectTitle: 'Customer Portal & Checkout Redesign',
    agreementId,
    clientId,
    clientEmail,
    title: 'Multi-Currency VAT Invoice PDF Module',
    originalScope: 'Design system tokens, 12 responsive application templates, and accessible checkout validation.',
    requestedChange: 'Add automated multi-currency PDF receipt export and regional tax label configuration.',
    priceDeltaCents: 120000,
    currency: org.defaultCurrency,
    deadlineImpactDays: 4,
    newDeadline: addDaysToDateString(dueSoon, 4),
    businessDecision: 'accepted',
    clientApproval: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'deliverables', deliverableId), {
    orgId: org.id,
    ownerId: user.uid,
    projectId,
    projectTitle: 'Customer Portal & Checkout Redesign',
    clientId,
    clientEmail,
    title: 'Phase 1 — UI Architecture & Typography Grid',
    description: 'Delivered complete layout grid specifications, typographic scale, and component spacing blueprints.',
    completionNotes: 'Verified contrast ratios and 1440px/mobile breakpoints.',
    evidenceItems: [
      {
        name: 'UI-System-Architecture-Proof.jpg',
        url: '/src/assets/images/evidence_design_deliverable_1798129389797.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 245000,
        storageType: 'external_link',
      },
    ],
    status: 'submitted',
    submittedAt: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'invoices', invoiceId), {
    orgId: org.id,
    ownerId: user.uid,
    projectId,
    projectTitle: 'Customer Portal & Checkout Redesign',
    clientId,
    clientName: 'Clara Vance · Northstar Logistics Ltd',
    clientEmail,
    invoiceNumber: `PL-${new Date().getFullYear()}-001`,
    issueDate: start,
    dueDate: dueSoon,
    currency: org.defaultCurrency,
    taxLabel: org.taxLabel || 'Tax',
    taxRateBps: 0,
    subtotalCents: 325000,
    taxCents: 0,
    totalCents: 325000,
    paidCents: 150000,
    balanceCents: 175000,
    items: [
      {
        description: '50% Project Commencement Deposit — Portal Redesign',
        quantity: 1,
        unitPriceCents: 325000,
        lineTotalCents: 325000,
      },
    ],
    notes: 'Manual bank transfer accepted. Quote invoice number as payment reference.',
    status: 'partially_paid',
    idempotencyKey: `sample_${invoiceId}`,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organisations', org.id, 'payments', paymentId), {
    orgId: org.id,
    ownerId: user.uid,
    invoiceId,
    invoiceNumber: `PL-${new Date().getFullYear()}-001`,
    projectId,
    clientId,
    clientEmail,
    amountCents: 150000,
    currency: org.defaultCurrency,
    paymentDate: today,
    method: 'bank_transfer',
    reference: 'WIRE-NS-88412',
    notes: 'Initial wire tranche received',
    recordedBy: user.email || user.uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organisations/${org.id}/seed`);
  }
}

export async function submitReviewFeedback(
  orgId: string,
  ownerId: string,
  user: User,
  input: {
    authorRole: 'studio' | 'client';
    clientId?: string;
    category: ReviewCategory;
    rating: number;
    title: string;
    suggestion: string;
  },
): Promise<string> {
  const reviewId = makeId('rev');
  const email = (user.email || '').toLowerCase();
  const displayName = clampStr(
    user.displayName || email.split('@')[0] || 'User',
    FIELD_LIMITS.DISPLAY_NAME_MAX,
  );
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating)));

  const payload: Record<string, unknown> = {
    orgId,
    ownerId,
    authorUid: user.uid,
    authorName: displayName,
    authorEmail: email,
    authorRole: input.authorRole,
    category: input.category,
    rating: safeRating,
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX),
    suggestion: clampStr(input.suggestion, FIELD_LIMITS.NOTES_MAX),
    status: 'open',
    helpfulCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.clientId) {
    payload.clientId = clampStr(input.clientId, 128);
  }
  if (input.authorRole === 'client' && email) {
    payload.clientEmail = email;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'organisations', orgId, 'reviews', reviewId), payload);
  if (input.authorRole === 'studio') {
    appendAudit(
      batch,
      orgId,
      ownerId,
      user,
      'review_submitted',
      'review',
      reviewId,
      `Submitted ${safeRating}/5 review: "${clampStr(input.title, 100)}"`,
    );
  }

  try {
    await batch.commit();
    return reviewId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${orgId}/reviews/${reviewId}`);
  }
}

export async function updateReviewTriage(
  org: Organisation,
  user: User,
  review: ReviewFeedback,
  status: ReviewStatus,
  responseNote?: string,
): Promise<void> {
  const payload: Record<string, unknown> = {
    status,
    responseNote: (responseNote || '').trim().slice(0, 1000),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'organisations', org.id, 'reviews', review.id), payload);
  appendAudit(
    batch,
    org.id,
    org.ownerId,
    user,
    'review_triaged',
    'review',
    review.id,
    `Marked review "${review.title}" as ${status.replace('_', ' ')}`,
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${org.id}/reviews/${review.id}`);
  }
}

export async function markReviewHelpful(
  orgId: string,
  review: ReviewFeedback,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'organisations', orgId, 'reviews', review.id), {
      helpfulCount: review.helpfulCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organisations/${orgId}/reviews/${review.id}`);
  }
}

export async function deleteReviewFeedback(
  orgId: string,
  reviewId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'organisations', orgId, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `organisations/${orgId}/reviews/${reviewId}`);
  }
}

