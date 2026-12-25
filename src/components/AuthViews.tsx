import React, { useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import type { AppPage } from '../types/proofloop';
import { AlertBanner } from './UiPrimitives';

interface AuthViewsProps {
  mode: 'signup' | 'login';
  onNavigate: (page: AppPage) => void;
  onSuccessRedirect: (target: AppPage) => void;
}

export function AuthViews({ mode, onNavigate, onSuccessRedirect }: AuthViewsProps) {
  const [roleIntent, setRoleIntent] = useState<'business' | 'client'>('business');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccessRedirect(roleIntent === 'client' ? 'portal' : 'dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const isSignup = mode === 'signup';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-6">
      <div className="max-w-md w-full mx-auto pt-4">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to ProofLoop</span>
        </button>
      </div>

      <div className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-xl p-8 my-8">
        <div className="mb-6">
          <p className="text-lg font-bold text-slate-950 font-display">ProofLoop</p>
          <h1 className="text-2xl font-bold text-slate-950 mt-3 tracking-tight">
            {isSignup ? 'Create your workspace' : 'Sign in to ProofLoop'}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            {isSignup
              ? 'Provision a multi-tenant organisation to manage agreements, approvals, and invoices.'
              : 'Access your business workspace or open your authorised Client Approval Portal.'}
          </p>
        </div>

        {/* Role Intent Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
          <button
            type="button"
            onClick={() => setRoleIntent('business')}
            className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              roleIntent === 'business'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Business Workspace
          </button>
          <button
            type="button"
            onClick={() => setRoleIntent('client')}
            className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              roleIntent === 'client'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Client Approval Portal
          </button>
        </div>

        {error && (
          <div className="mb-5">
            <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleAuth}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60"
        >
          <Lock className="w-4 h-4 text-teal-400" />
          <span>
            {loading
              ? 'Authenticating...'
              : roleIntent === 'client'
                ? 'Continue with Verified Google Account (Client)'
                : isSignup
                  ? 'Create Workspace with Google'
                  : 'Sign In with Google'}
          </span>
        </button>

        <div className="mt-6 pt-5 border-t border-slate-200 space-y-3 text-xs text-slate-500 leading-relaxed">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              Sessions are protected by verified Firebase Authentication tokens. Client Portal views restrict records
              strictly to your verified email address.
            </span>
          </div>
          <p>
            Need email/password login or password reset links in production? Enable the Email/Password provider in your
            Firebase Console Authentication settings.
          </p>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 text-center text-sm text-slate-600">
          {isSignup ? (
            <>
              Already have a workspace?{' '}
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="font-semibold text-teal-700 hover:underline"
              >
                Sign in
              </button>
            </>
          ) : (
            <>
              New to ProofLoop?{' '}
              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="font-semibold text-teal-700 hover:underline"
              >
                Create workspace
              </button>
            </>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-slate-400 pb-4">
        ProofLoop · Multi-tenant workspace isolation enabled
      </p>
    </div>
  );
}
