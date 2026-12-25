import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  FileCheck2,
  GitBranch,
  Layers,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import type { AppPage } from '../types/proofloop';

interface LandingViewProps {
  onNavigate: (page: AppPage) => void;
  isSignedIn: boolean;
}

const WORKFLOW_STEPS = [
  '01. Agreement',
  '02. Project',
  '03. Scope Changes',
  '04. Work Delivery',
  '05. Client Approval',
  '06. Invoice',
  '07. Payment Tracking',
  '08. Closure',
];

const PRICING_TIERS = [
  {
    name: 'Free',
    audience: 'For solo freelancers starting out',
    price: '$0',
    cadence: 'per month',
    limits: [
      'Up to 3 active clients',
      'Up to 3 active projects',
      'Versioned agreements & manual invoices',
      'Single workspace member',
    ],
  },
  {
    name: 'Starter',
    audience: 'For independent consultants',
    price: '$19',
    cadence: 'per month (hypothesis)',
    limits: [
      'Up to 15 active clients',
      'Unlimited completed project archive',
      'Automated deadline & overdue reminders',
      'PDF invoice & agreement exports',
    ],
  },
  {
    name: 'Professional',
    audience: 'For studios & boutique agencies',
    price: '$49',
    cadence: 'per month (hypothesis)',
    limits: [
      'Unlimited clients and projects',
      'Client approval portal with evidence vault',
      'Structured scope-change impact ledger',
      'Approval turnaround & cashflow analytics',
    ],
  },
  {
    name: 'Business',
    audience: 'For multi-team service operations',
    price: '$99',
    cadence: 'per month (hypothesis)',
    limits: [
      'Multiple team members & role permissions',
      'Multi-organisation workspaces',
      'Organisation-wide audit logs',
      'Priority onboarding & export controls',
    ],
  },
];

export function LandingView({ onNavigate, isSignedIn }: LandingViewProps) {
  const [heroImgOk, setHeroImgOk] = useState(true);
  const [evidenceImgOk, setEvidenceImgOk] = useState(true);
  const [avatarImgOk, setAvatarImgOk] = useState(true);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-xl font-bold tracking-tight text-slate-950 font-display whitespace-nowrap shrink-0"
          >
            ProofLoop
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#workflow"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#capabilities"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onNavigate(isSignedIn ? 'portal' : 'login')}
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Client Portal
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(isSignedIn ? 'dashboard' : 'signup')}
              className="px-4 py-2.5 text-sm font-medium text-white bg-slate-950 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {isSignedIn ? 'Open Workspace' : 'Start Workspace'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <p className="text-sm font-medium text-teal-700 mb-4">
                  Client operations for freelancers, studios, and consultancies
                </p>
                <h1
                  className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-950 leading-[1.1] mb-6"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                >
                  From agreement to payment. Every step accounted for.
                </h1>
                <p className="text-base lg:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                  Stop stitching together scattered proposals, chat approvals, screenshots, and manual spreadsheets.
                  ProofLoop connects signed-off scope, change requests, delivery evidence, client approvals, and invoice
                  balances inside one auditable record.
                </p>
                <div className="flex flex-wrap items-center gap-5">
                  <button
                    type="button"
                    onClick={() => onNavigate(isSignedIn ? 'dashboard' : 'signup')}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{isSignedIn ? 'Go to Dashboard' : 'Create Free Workspace'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(isSignedIn ? 'portal' : 'login')}
                    className="text-sm font-semibold text-slate-700 hover:text-slate-950 underline underline-offset-4 whitespace-nowrap shrink-0 py-2"
                  >
                    {isSignedIn ? 'Open Client Portal' : 'Sign in to existing account'}
                  </button>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 grid grid-cols-3 gap-6">
                <div>
                  <p className="text-xs text-slate-500">Currencies</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-950 mt-1">9+ Global</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Financial Math</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-950 mt-1">Integer Cents</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Audit Trail</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-950 mt-1">Append-Only</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                {heroImgOk ? (
                  <img
                    src="/src/assets/images/hero_proofloop_studio_1798129389553.jpg"
                    alt="Consultancy team reviewing a client specification dossier and project timeline"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgOk(false)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 text-slate-200 bg-slate-900">
                    <ShieldCheck className="w-10 h-10 text-teal-400 mb-3" />
                    <p className="text-base font-medium">ProofLoop Audit-Ready Workspace</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 8-Stage Connected Workflow Strip */}
          <div
            id="workflow"
            className="mt-12 bg-slate-950 text-slate-100 rounded-xl p-6 lg:p-8 border border-slate-800"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-semibold text-white">One connected chain per project</h2>
                <p className="text-sm text-slate-300 mt-1">
                  Every approval, revision, file upload, and partial payment stays linked to the original client record.
                </p>
              </div>
              <span className="text-xs font-mono text-teal-300 whitespace-nowrap">
                Agreement → Closure
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              {WORKFLOW_STEPS.map((step) => (
                <div
                  key={step}
                  className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-3 text-xs font-medium text-slate-200"
                >
                  {step}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section id="capabilities" className="bg-white border-y border-slate-200 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <h2 className="text-2xl lg:text-3xl font-bold text-slate-950 tracking-tight mb-3">
                Built to prevent scope disputes and late invoices
              </h2>
              <p className="text-base text-slate-600 leading-relaxed">
                Generic invoicing tools start at the end of a project. ProofLoop documents the commercial journey from
                day one so getting paid never turns into an argument.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Wide Marquee Card */}
              <div className="lg:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                  <div>
                    <div className="flex items-center gap-2 text-teal-700 text-sm font-medium mb-3">
                      <FileCheck2 className="w-4 h-4" />
                      <span>01. Delivery Evidence & Client Portal</span>
                    </div>
                    <h3 className="text-xl font-semibold text-slate-950 mb-3">
                      Proof of work paired with timestamped sign-off
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-4">
                      Upload validated deliverables (images, PDFs, archives, or staging links) with completion notes.
                      Clients log into their isolated portal to approve work or request revisions with written feedback.
                    </p>
                    <p className="text-xs text-slate-500">
                      Portal isolation enforces verified client email matching on every document.
                    </p>
                  </div>
                  <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-200 aspect-[4/3]">
                    {evidenceImgOk ? (
                      <img
                        src="/src/assets/images/evidence_design_deliverable_1798129389797.jpg"
                        alt="UI system architecture and typography specification sheets prepared as delivery evidence"
                        referrerPolicy="no-referrer"
                        onError={() => setEvidenceImgOk(false)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-6 text-slate-600 text-sm">
                        Verified Deliverable Vault
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 2 */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-teal-700 text-sm font-medium mb-3">
                    <GitBranch className="w-4 h-4" />
                    <span>02. Versioned Scope Protection</span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-950 mb-3">
                    Never overwrite the original agreement
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Every agreement edit creates an immutable revision snapshot. Additional client requests are logged
                    as explicit Scope Changes displaying price delta and deadline impact before work begins.
                  </p>
                </div>
                <p className="text-xs text-slate-500 mt-6 pt-4 border-t border-slate-200">
                  Electronic acknowledgements include transparent non-statutory e-signature notices.
                </p>
              </div>

              {/* Card 3 */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-8">
                <div className="flex items-center gap-2 text-teal-700 text-sm font-medium mb-3">
                  <Receipt className="w-4 h-4" />
                  <span>03. Idempotent Invoicing & Payments</span>
                </div>
                <h3 className="text-xl font-semibold text-slate-950 mb-3">
                  Decimal-safe totals & partial payment tracking
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Generate unique numbered invoices with configurable tax labels, export clean PDFs, and record partial
                  or full manual bank/wire payments with reference numbers and real-time outstanding balances.
                </p>
              </div>

              {/* Card 4: Proof / Testimonial */}
              <div className="lg:col-span-2 bg-slate-950 text-slate-100 border border-slate-800 rounded-xl p-8 flex flex-col md:flex-row items-start md:items-center gap-8">
                <div className="w-20 h-20 rounded-xl overflow-hidden border border-slate-700 shrink-0 bg-slate-800">
                  {avatarImgOk ? (
                    <img
                      src="/src/assets/images/avatar_founder_portrait_1798129391501.jpg"
                      alt="Hannah Alverez, Managing Partner at Meridian Web Studio"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarImgOk(false)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm font-semibold">HA</div>
                  )}
                </div>
                <div>
                  <p className="text-base text-slate-100 leading-relaxed mb-4">
                    “Before consolidating scope changes and delivery sign-offs, our 6-person agency lost 14 billable
                    hours a month chasing email approvals. Moving every retainer milestone into one approval-to-invoice
                    chain cut average invoice settlement from 26 days to 9 days.”
                  </p>
                  <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">Hannah Alverez</span>
                    <span aria-hidden="true">·</span>
                    <span>Managing Partner, Meridian Web Studio</span>
                    <span aria-hidden="true">·</span>
                    <span>London & Toronto</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Hypotheses Section */}
        <section id="pricing" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl mb-12">
            <div className="flex items-center gap-2 text-teal-700 text-sm font-medium mb-2">
              <Layers className="w-4 h-4" />
              <span>Transparent Plans</span>
            </div>
            <h2 className="text-2xl lg:text-3xl font-bold text-slate-950 tracking-tight mb-3">
              Start free, scale with your studio
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Initial pricing tiers designed for solo freelancers up to multi-member agencies. Paid tiers represent our
              initial commercial hypotheses while the core workspace is free to test today.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.name}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <h3 className="text-lg font-bold text-slate-950">{tier.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 mb-5">{tier.audience}</p>
                  <div className="flex items-baseline gap-2 mb-6">
                    <span className="text-3xl font-bold font-mono tabular-nums text-slate-950">{tier.price}</span>
                    <span className="text-xs text-slate-500">{tier.cadence}</span>
                  </div>
                  <ul className="space-y-3 text-sm text-slate-600">
                    {tier.limits.map((lim) => (
                      <li key={lim} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                        <span>{lim}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(isSignedIn ? 'dashboard' : 'signup')}
                  className="mt-8 w-full py-2.5 px-4 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  {tier.name === 'Free' ? 'Start Free' : 'Try in Free Workspace'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-slate-500">
          <div>
            <p className="font-semibold text-slate-900 text-sm mb-1">ProofLoop</p>
            <p>From agreement to payment. Every step accounted for.</p>
          </div>
          <p className="max-w-xl">
            Tax settings are configurable per organisation and invoice; consult a local accountant for jurisdiction
            compliance. Electronic approvals record timestamped commercial acknowledgement rather than statutory
            qualified digital signatures.
          </p>
        </div>
      </footer>
    </div>
  );
}
