import React, { useState, useEffect, useRef } from 'react';
import {
  Tv, Tag, FileText, Lock, CheckCircle2, BarChart3, Settings, LogOut, RefreshCw, Eye,
  Bell, Volume2, VolumeX, Plus, Trash2, Download, Layout, MessageSquare, X, Check,
  AlertCircle, Globe, ArrowLeft, Radio, Percent, Calendar, Mail, Send, Inbox
} from 'lucide-react';

const TV_SIZE_OPTIONS = [
  '24 Inch', '32 Inch', '40 Inch', '43 Inch', '50 Inch', '55 Inch', '65 Inch', '75 Inch', '85 Inch'
];

interface AdminPortalProps {
  onExitToPublic: () => void;
  onSiteConfigUpdated: (newConfig: any) => void;
  onCatalogUpdated: (offers: any[], products: any[]) => void;
}

export default function AdminPortal({ onExitToPublic, onSiteConfigUpdated, onCatalogUpdated }: AdminPortalProps) {
  const [token, setToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [authStatus, setAuthStatus] = useState<{ configured: boolean; envPasscodeActive: boolean; adminEmail: string | null; githubLogin?: boolean; passcodeLogin?: boolean } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [authError, setAuthError] = useState('');

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');

  useEffect(() => {
    fetch('/api/admin/auth-status')
      .then(res => res.json())
      .then(data => {
        setAuthStatus(data);
        if (data.adminEmail) setEmailInput(data.adminEmail);
      })
      .catch(() => setAuthError('Unable to reach server.'))
      .finally(() => setAuthLoading(false));
  }, []);

  // GitHub sign-in: the server keeps the owner signed in with a cookie; trade it for the admin token.
  useEffect(() => {
    fetch('/api/admin/session')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.token) {
          setToken(data.token);
          setAdminEmail(data.admin?.email || '');
        }
      })
      .catch(() => undefined)
      .finally(() => setSessionChecking(false));
  }, []);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput, password: passwordInput })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Setup failed.');
        return;
      }
      setToken(data.token);
      setAdminEmail(data.admin.email);
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch {
      setAuthError('Network error during setup.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput, password: passwordInput })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setToken(data.token);
      setAdminEmail(data.admin.email);
      setPasswordInput('');
    } catch {
      setAuthError('Network error during sign-in.');
    }
  };

  if (authLoading || sessionChecking) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (!token && authStatus?.githubLogin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#171923] via-slate-950 to-[#171923] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-white text-center">
          <h1 className="text-2xl font-black tracking-tight">Private Sainex Admin Portal</h1>
          <p className="text-xs text-slate-400">Owner-only access. Sign in with the owner's GitHub account to continue.</p>
          <a
            href="/api/admin/github/login"
            className="w-full inline-flex items-center justify-center bg-[#7C3AED] hover:bg-blue-600 text-white py-3.5 rounded-xl font-bold text-sm transition"
          >
            Sign in with GitHub
          </a>
        </div>
      </div>
    );
  }

  if (!token) {
    const needsClaim = authStatus && !authStatus.configured && !authStatus.envPasscodeActive;
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#171923] via-slate-950 to-[#171923] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-white">
          <div className="text-center space-y-2">
            <img
              src="/src/assets/images/sainex_brand_logo_1795849074666.jpg"
              alt="Sainex LED TV Manufacturing Point Logo"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover mx-auto shadow-lg border-2 border-cyan-400/50"
            />
            <h1 className="text-2xl font-black tracking-tight">
              {needsClaim ? 'Sainex Owner Admin Setup' : 'Private Sainex Admin Portal'}
            </h1>
            <p className="text-xs text-slate-400">
              {needsClaim
                ? 'Set your private owner email and password once so only you can unlock and manage Sainex LED TV Manufacturing Point.'
                : 'Restricted owner-only access. Only you can sign in to view applications, 50%–80% monthly subsidies, 108+ TVs & website structure.'}
            </p>
          </div>

          {authError && (
            <div className="bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold p-3.5 rounded-xl flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {needsClaim ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Owner Email</label>
                <input
                  type="email"
                  required
                  placeholder="Enter your owner email"
                  value={emailInput}
                  onChange={e => setEmailInput(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-[#6EE7B7]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Create Admin Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  value={passwordInput}
                  onChange={e => setPasswordInput(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-[#6EE7B7]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Re-enter password"
                  value={confirmPasswordInput}
                  onChange={e => setConfirmPasswordInput(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-[#6EE7B7]"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-gradient-to-r from-[#7C3AED] to-[#6EE7B7] hover:opacity-95 text-white font-black py-3.5 rounded-xl shadow-lg transition">
                Claim & Open Admin Portal
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {!authStatus?.envPasscodeActive && (
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Admin Email</label>
                  <input
                    type="email"
                    required
                    placeholder="Enter admin email"
                    value={emailInput}
                    onChange={e => setEmailInput(e.target.value)}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-[#6EE7B7]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">
                  {authStatus?.envPasscodeActive ? 'Admin Passcode' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  placeholder="Enter password"
                  value={passwordInput}
                  onChange={e => setPasswordInput(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-[#6EE7B7]"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-gradient-to-r from-[#7C3AED] to-[#6EE7B7] hover:opacity-95 text-white font-black py-3.5 rounded-xl shadow-lg transition">
                Sign In to Admin Portal
              </button>
            </form>
          )}

          <button
            onClick={onExitToPublic}
            className="w-full text-xs text-slate-400 hover:text-white flex items-center justify-center space-x-1.5 pt-2 transition">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Public Website</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <AuthenticatedAdminDashboard
      token={token}
      adminEmail={adminEmail}
      onLogout={(reason?: string) => {
        fetch('/api/admin/logout', { method: 'POST' }).catch(() => undefined);
        setToken(null);
        if (reason) setAuthError(reason);
      }}
      onExitToPublic={onExitToPublic}
      onSiteConfigUpdated={onSiteConfigUpdated}
      onCatalogUpdated={onCatalogUpdated}
    />
  );
}

// ----------------------------------------------------------------------
// AUTHENTICATED ADMIN DASHBOARD
// ----------------------------------------------------------------------
const SESSION_EXPIRED_MESSAGE =
  'Your admin session expired (the server restarted or 12 hours passed). Please sign in again.';

function AuthenticatedAdminDashboard({
  token,
  adminEmail,
  onLogout,
  onExitToPublic,
  onSiteConfigUpdated,
  onCatalogUpdated
}: {
  token: string;
  adminEmail: string;
  onLogout: (reason?: string) => void;
  onExitToPublic: () => void;
  onSiteConfigUpdated: (c: any) => void;
  onCatalogUpdated: (offers: any[], products: any[]) => void;
}) {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'applications' | 'subsidy' | 'structure' | 'offers' | 'products' | 'messages' | 'email_alerts' | 'settings'>('dashboard');
  const [stats, setStats] = useState<any>({});
  const [applications, setApplications] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [siteConfig, setSiteConfig] = useState<any>(null);

  // Email Notification Service States
  const [emailConfig, setEmailConfig] = useState<any>({
    enabled: true,
    ownerEmail: adminEmail || 'lakshyagamer6067@gmail.com',
    secondaryEmail: '',
    notifyOnNewApplication: true,
    notifyHighSubsidy: true,
    notifyOnStatusUpdate: true,
    notifyOnContactForm: true,
    senderName: 'Sainex LED TV Manufacturing Alerts',
    senderEmail: 'alerts@sainexledtv.in',
    smtpHost: '',
    smtpPort: 587,
    smtpUser: '',
    smtpPassword: '',
    smtpSecure: false,
    externalConfigured: false,
    activeTransport: 'None'
  });
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [selectedEmailLog, setSelectedEmailLog] = useState<any | null>(null);
  const [emailTestLoading, setEmailTestLoading] = useState(false);
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailSearch, setEmailSearch] = useState('');
  const [showSmtpConfig, setShowSmtpConfig] = useState(false);

  const [streamConnected, setStreamConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [liveAlertQueue, setLiveAlertQueue] = useState<any[]>([]);
  const [selectedApp, setSelectedApp] = useState<any | null>(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [productSizeFilter, setProductSizeFilter] = useState('All');
  const [productSearch, setProductSearch] = useState('');

  // Modal Edit Drafts
  const [remarksDraft, setRemarksDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState('');
  const [subsidyPercentDraft, setSubsidyPercentDraft] = useState(70);
  const [subsidyMonthsDraft, setSubsidyMonthsDraft] = useState(12);
  const [toastMsg, setToastMsg] = useState('');
  const [syncing, setSyncing] = useState(false);

  // Add Offer Form State
  const [newOffer, setNewOffer] = useState({
    size: '43 Inch',
    title: '',
    type: '50%-80% Subsidy',
    discountPercentage: 35,
    subsidyPercent: 75,
    subsidyMonths: 12,
    exchangeBonus: 6000,
    cashback: 3000,
    originalPrice: 32990,
    offerPrice: 21490,
    model: '',
    description: '',
    validUntil: '2026-12-31'
  });

  // Add Product Form State
  const [newProduct, setNewProduct] = useState({
    size: '43 Inch',
    brandSeries: 'VisionPro',
    name: '',
    price: 22990,
    originalPrice: 32990,
    discount: '30% OFF',
    discountPercent: 30,
    subsidyPercent: 70,
    defaultMonths: 12,
    exchangeBonus: 5000,
    cashback: 2500,
    offerType: 'Up to 80% Subsidy',
    resolution: '4K Ultra HD',
    sound: '30W Dolby Atmos',
    connectivity: '3 HDMI, 2 USB, Wi-Fi',
    imageUrl: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=600&q=80'
  });

  const [newAdminPassword, setNewAdminPassword] = useState('');
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  // Which application is being saved right now (disables the buttons so a double tap cannot fire twice).
  const [savingAppId, setSavingAppId] = useState<string | null>(null);

  const showToast = (msg: string, ms = 3500) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), ms);
  };

  const playAlertChime = () => {
    if (!soundRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Ignore audio errors
    }
  };

  const fetchOverview = async (notify = false) => {
    if (notify) setSyncing(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        onLogout(SESSION_EXPIRED_MESSAGE);
        return;
      }
      if (!res.ok) {
        if (notify) showToast('Sync failed. Please try again.');
        return;
      }
      const data = await res.json();
      setStats(data.stats || {});
      setApplications(data.applications || []);
      setOffers(data.offers || []);
      setProducts(data.products || []);
      setMessages(data.messages || []);
      setSiteConfig(data.siteConfig || null);
      if (data.emailConfig) setEmailConfig(data.emailConfig);
      if (Array.isArray(data.emailLogs)) setEmailLogs(data.emailLogs);
      if (notify) showToast('Synced live data from server!');
    } catch {
      if (notify) showToast('Sync failed. Please check connection.');
    } finally {
      if (notify) setSyncing(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, [token]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function connectStream() {
      try {
        const res = await fetch('/api/admin/stream', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        if (!res.ok || !res.body) {
          setStreamConnected(false);
          return;
        }
        setStreamConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventName = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              if (line.startsWith('data:')) dataStr += line.slice(5).trim();
            }
            if (!dataStr) continue;
            try {
              const payload = JSON.parse(dataStr);
              if (eventName === 'new_application') {
                setApplications(prev => [payload, ...prev.filter(a => a.id !== payload.id)]);
                setStats((prev: any) => ({
                  ...prev,
                  totalApplications: (prev.totalApplications || 0) + 1,
                  pendingApplications: (prev.pendingApplications || 0) + 1,
                  totalSubsidyCommitted: (prev.totalSubsidyCommitted || 0) + (payload.totalSubsidyAmount || 0),
                  monthlySubsidyOutflow: (prev.monthlySubsidyOutflow || 0) + (payload.monthlySubsidyAmount || 0)
                }));
                setLiveAlertQueue(prev => [payload, ...prev].slice(0, 5));
                playAlertChime();
              } else if (eventName === 'new_email_notification') {
                setEmailLogs(prev => [payload, ...prev.filter(e => e.id !== payload.id)]);
                setStats((prev: any) => ({
                  ...prev,
                  totalEmailsDispatched: (prev.totalEmailsDispatched || 0) + 1
                }));
                showToast(`📧 Automatic email alert sent to ${payload.recipient}!`);
              } else if (eventName === 'application_updated') {
                setApplications(prev => prev.map(a => (a.id === payload.id ? payload : a)));
                setSelectedApp((prev: any) => (prev?.id === payload.id ? payload : prev));
              } else if (eventName === 'new_message') {
                setMessages(prev => [payload, ...prev]);
                setStats((prev: any) => ({
                  ...prev,
                  unreadMessages: (prev.unreadMessages || 0) + 1
                }));
                playAlertChime();
              }
            } catch {
              // Ignore malformed JSON frames
            }
          }
        }
      } catch {
        if (active) setStreamConnected(false);
      }
    }

    connectStream();
    return () => {
      active = false;
      controller.abort();
    };
  }, [token]);

  const openApplicationDetails = (appItem: any) => {
    setSelectedApp(appItem);
    setRemarksDraft(appItem.adminRemarks || '');
    setStatusDraft(appItem.status || 'Submitted');
    setSubsidyPercentDraft(appItem.subsidyPercent || 70);
    setSubsidyMonthsDraft(appItem.subsidyMonths || 12);
  };

  const handleUpdateApplication = async (
    id: string,
    nextStatus: string,
    nextRemarks?: string,
    nextPct?: number,
    nextMo?: number
  ) => {
    if (savingAppId) return; // ignore extra taps while a decision is being saved
    setSavingAppId(id);
    try {
      const res = await fetch(`/api/admin/applications/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status: nextStatus,
          adminRemarks: nextRemarks !== undefined ? nextRemarks : remarksDraft,
          subsidyPercent: nextPct,
          subsidyMonths: nextMo
        })
      });
      if (res.status === 401) {
        onLogout(SESSION_EXPIRED_MESSAGE);
        return;
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setApplications(prev => prev.map(a => (a.id === id ? data : a)));
        setSelectedApp((prev: any) => (prev?.id === id ? data : prev));
        fetchOverview();
        if (data.applicantEmailQueued || data.latestEmailNotification) {
          showToast(`Application ${id} updated (${nextStatus}) • Email is being sent to ${data.email}`, 6000);
        } else {
          showToast(`Application ${id} updated (${nextStatus})`, 5000);
        }
      } else if (res.status === 404) {
        showToast('This application is no longer on the server (it may have restarted). Refreshing the list…', 7000);
        fetchOverview();
      } else if (res.status >= 500) {
        showToast('The server had a problem (it may be restarting). Please try again in a minute.', 7000);
      } else {
        showToast(data?.error || 'Could not update application.', 6000);
      }
    } catch {
      showToast('Could not reach the server. Check your internet and try again.', 6000);
    } finally {
      setSavingAppId(null);
    }
  };

  const handleDeleteApplication = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/applications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        onLogout(SESSION_EXPIRED_MESSAGE);
        return;
      }
      if (res.ok) {
        setApplications(prev => prev.filter(a => a.id !== id));
        setSelectedApp((prev: any) => (prev?.id === id ? null : prev));
        fetchOverview();
        showToast(`Application ${id} deleted.`);
      } else {
        const data = await res.json().catch(() => null);
        showToast(data?.error || 'Could not delete application.');
      }
    } catch {
      showToast('Failed to delete application.');
    }
  };

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/site-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(siteConfig)
      });
      if (res.status === 401) {
        onLogout(SESSION_EXPIRED_MESSAGE);
        return;
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setSiteConfig(data);
        onSiteConfigUpdated(data);
        showToast('Website structure & content saved live!');
      } else {
        showToast(data?.error || 'Could not save site structure.');
      }
    } catch {
      showToast('Failed to save site structure.');
    }
  };

  const handleSaveEmailSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailSaving(true);
    try {
      const res = await fetch('/api/admin/email-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(emailConfig)
      });
      const data = await res.json();
      if (res.ok) {
        if (data.config) setEmailConfig(data.config);
        showToast(
          data.config?.externalConfigured
            ? `Email alert preferences saved! (${data.config.activeTransport} delivery active)`
            : 'Preferences saved! Add Gmail App Password under SMTP below to deliver to your inbox.'
        );
      } else {
        showToast(data.error || 'Failed to save email settings.');
      }
    } catch {
      showToast('Error saving email preferences.');
    } finally {
      setEmailSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    setEmailTestLoading(true);
    try {
      const res = await fetch('/api/admin/email-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ email: emailConfig.ownerEmail })
      });
      const data = await res.json();
      if (res.ok) {
        if (data.log) {
          setEmailLogs(prev => [data.log, ...prev]);
        }
        showToast(data.message || `Test alert email dispatched to ${emailConfig.ownerEmail}!`);
      } else {
        showToast(data.error || 'Failed to dispatch test alert.');
      }
    } catch {
      showToast('Error dispatching test alert.');
    } finally {
      setEmailTestLoading(false);
    }
  };

  const handleAddOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/offers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(newOffer)
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        const nextOffers = [data, ...offers];
        setOffers(nextOffers);
        onCatalogUpdated(nextOffers, products);
        setNewOffer({ ...newOffer, title: '', model: '', description: '' });
        showToast('New offer added to live website!');
      } else {
        showToast(data?.error || 'Could not add offer.');
      }
    } catch {
      showToast('Error adding offer.');
    }
  };

  const handleDeleteOffer = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/offers/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const nextOffers = offers.filter(o => o.id !== id);
        setOffers(nextOffers);
        onCatalogUpdated(nextOffers, products);
        showToast('Offer deleted.');
      } else {
        showToast('Could not delete offer.');
      }
    } catch {
      showToast('Error deleting offer.');
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(newProduct)
      });
      if (res.ok) {
        const created = await res.json();
        const nextProducts = [created, ...products];
        setProducts(nextProducts);
        onCatalogUpdated(offers, nextProducts);
        setNewProduct({ ...newProduct, name: '' });
        showToast('New LED TV model added to catalog!');
      } else {
        showToast('Failed to add product.');
      }
    } catch {
      showToast('Error adding product.');
    }
  };

  const handleQuickUpdateProductSubsidy = async (prodId: string, subsidyPercent: number, defaultMonths: number) => {
    try {
      const res = await fetch(`/api/admin/products/${prodId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ subsidyPercent, defaultMonths })
      });
      if (res.ok) {
        const updated = await res.json();
        const nextProducts = products.map(p => (p.id === prodId ? updated : p));
        setProducts(nextProducts);
        onCatalogUpdated(offers, nextProducts);
        showToast(`Updated ${updated.size} subsidy to ${updated.subsidyPercent}% (${updated.defaultMonths} mo)`);
      } else {
        showToast('Could not update product subsidy.');
      }
    } catch {
      showToast('Error updating product subsidy.');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const nextProducts = products.filter(p => p.id !== id);
        setProducts(nextProducts);
        onCatalogUpdated(offers, nextProducts);
        showToast('Product removed.');
      } else {
        showToast('Could not remove product.');
      }
    } catch {
      showToast('Error removing product.');
    }
  };

  const handleMarkMessage = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/admin/messages/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        const updated = await res.json();
        setMessages(prev => prev.map(m => (m.id === id ? updated : m)));
        showToast(`Message marked as ${updated.status}.`);
      } else {
        showToast('Failed to update message status.');
      }
    } catch {
      showToast('Error updating message status.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ newPassword: newAdminPassword })
      });
      const data = await res.json();
      if (res.ok) {
        setNewAdminPassword('');
        showToast('Admin password updated successfully.');
      } else {
        showToast(data.error || 'Could not update password.');
      }
    } catch {
      showToast('Network error updating password.');
    }
  };

  const exportApplicationsCsv = () => {
    const headers = [
      'Application ID', 'Full Name', 'Mobile', 'Email', 'Address', 'District', 'State', 'PIN Code',
      'Benefit Category', 'Selected Offer', 'LED TV Model', 'Subsidy %', 'Monthly Plan (Months)',
      'Monthly Subsidy (INR)', 'Total Subsidy (INR)', 'Exchange Bonus', 'Purchase Date', 'Invoice Number', 'Status', 'Date', 'Admin Remarks'
    ];
    const rows = applications.map(a => [
      a.id, a.fullName, a.mobile, a.email, a.address, a.district, a.state, a.pincode,
      a.applicationType, a.selectedItem, a.tvModel, `${a.subsidyPercent || 70}%`, `${a.subsidyMonths || 12} Months`,
      a.monthlySubsidyAmount || 0, a.totalSubsidyAmount || 0, a.exchangeIncluded || 'No',
      a.purchaseDate, a.purchaseInvoiceDetails, a.status, a.date, a.adminRemarks
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `applications-subsidy-export-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported CSV (${applications.length} application${applications.length === 1 ? '' : 's'}).`);
  };

  const filteredApplications = applications.filter(appItem => {
    const matchesStatus = statusFilter === 'All' || appItem.status === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      String(appItem.id).toLowerCase().includes(q) ||
      String(appItem.fullName).toLowerCase().includes(q) ||
      String(appItem.mobile).toLowerCase().includes(q) ||
      String(appItem.district).toLowerCase().includes(q) ||
      String(appItem.tvModel).toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const filteredAdminProducts = products.filter(p => {
    const matchesSize = productSizeFilter === 'All' || p.size === productSizeFilter;
    const q = productSearch.toLowerCase();
    const matchesQ = !q || p.name.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q);
    return matchesSize && matchesQ;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-72 bg-[#171923] p-4 lg:p-6 space-y-4 lg:space-y-6 border-b lg:border-b-0 lg:border-r border-slate-800 shrink-0 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center space-x-3">
            <img
              src="/src/assets/images/sainex_brand_logo_1795849074666.jpg"
              alt="Sainex Logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover border border-amber-400/60 shrink-0"
            />
            <div>
              <span className="font-black text-white block leading-tight">Sainex Owner Admin</span>
              <span className="text-[11px] text-cyan-300 font-semibold truncate max-w-[150px] block">{adminEmail}</span>
            </div>
          </div>

          <div className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 border ${streamConnected ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-amber-500/15 border-amber-500/30 text-amber-300'}`}>
            <Radio className={`w-4 h-4 ${streamConnected ? 'animate-pulse' : ''}`} />
            <span>{streamConnected ? 'Live Instant Alerts Active' : 'Connecting Live Feed...'}</span>
          </div>

          <nav className="flex lg:block gap-2 lg:gap-0 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 lg:space-y-1.5 text-sm font-semibold">
            {[
              { id: 'dashboard', name: 'Live Overview', icon: BarChart3 },
              { id: 'applications', name: `Applications (${applications.length})`, icon: FileText },
              { id: 'subsidy', name: 'Subsidy (50%–80% Monthly)', icon: Percent },
              { id: 'structure', name: 'Website Structure & CMS', icon: Layout },
              { id: 'offers', name: `Offers & Deals (${offers.length})`, icon: Tag },
              { id: 'products', name: `All TVs Catalog (${products.length})`, icon: Tv },
              { id: 'messages', name: `Messages (${messages.filter(m => m.status === 'Unread').length} New)`, icon: MessageSquare },
              { id: 'email_alerts', name: `Email Alerts (${emailLogs.length})`, icon: Mail },
              { id: 'settings', name: 'Security & Settings', icon: Settings }
            ].map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as any)}
                  className={`shrink-0 lg:shrink lg:w-full whitespace-nowrap flex items-center space-x-3 px-4 py-2.5 lg:py-3 rounded-xl transition text-left ${activeTab === item.id ? 'bg-[#7C3AED] text-white shadow-md' : 'hover:bg-slate-800/70 text-slate-300'}`}>
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.name}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 pt-4 lg:pt-6 border-t border-slate-800">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="w-full bg-slate-800/80 hover:bg-slate-800 text-slate-200 py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-between transition">
            <span>Alert Sound</span>
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          <button
            onClick={onExitToPublic}
            className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition">
            <Globe className="w-4 h-4" />
            <span>View Live Website</span>
          </button>
          <button
            onClick={() => onLogout()}
            className="col-span-2 lg:col-span-1 w-full bg-red-500/15 hover:bg-red-500/25 text-red-300 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition">
            <LogOut className="w-4 h-4" />
            <span>Lock & Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-grow p-6 lg:p-10 space-y-8 overflow-y-auto">
        {toastMsg && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3 rounded-2xl shadow-2xl font-bold text-sm flex items-center space-x-2">
            <CheckCircle2 className="w-5 h-5" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Live Instant New Application Alert */}
        {liveAlertQueue.length > 0 && (
          <div className="bg-gradient-to-r from-amber-500/20 via-blue-600/20 to-cyan-500/20 border-2 border-amber-400/60 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-300 text-[#171923] flex items-center justify-center animate-bounce">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-amber-300 text-lg">New Customer Application Received Instantly!</h3>
                  <p className="text-xs text-slate-300">All submitted details & monthly subsidy calculation arrived in real time.</p>
                </div>
              </div>
              <button onClick={() => setLiveAlertQueue([])} className="text-slate-300 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {liveAlertQueue.slice(0, 2).map(alertApp => (
              <div key={alertApp.id} className="bg-slate-900/90 border border-slate-700 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-center text-xs">
                <div>
                  <span className="text-slate-400 block">Applicant & Contact</span>
                  <span className="font-black text-white text-sm block">{alertApp.fullName}</span>
                  <span className="text-cyan-300 font-bold">{alertApp.mobile} • {alertApp.email}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Address & District</span>
                  <span className="text-slate-200 font-semibold">{alertApp.address}, {alertApp.district} - {alertApp.pincode}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Subsidy Plan & TV</span>
                  <span className="text-emerald-300 font-black block">
                    {alertApp.subsidyPercent}% Subsidy • ₹{alertApp.monthlySubsidyAmount?.toLocaleString()}/mo ({alertApp.subsidyMonths} mo)
                  </span>
                  <span className="text-amber-300 block truncate">{alertApp.tvModel}</span>
                </div>
                <div className="flex md:justify-end space-x-2">
                  <button
                    onClick={() => openApplicationDetails(alertApp)}
                    className="bg-[#7C3AED] hover:bg-blue-600 text-white px-4 py-2 rounded-xl font-bold">
                    Open Full Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-black capitalize">
              {activeTab === 'structure'
                ? 'Website Structure & CMS'
                : activeTab === 'subsidy'
                ? '50%–80% Monthly Subsidy Tracker (8–12 Months)'
                : `${activeTab} Center`}
            </h1>
            <p className="text-xs text-slate-400 mt-1">Owner-only control center — Live subsidy analytics, 108+ LED TVs & full site customization.</p>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={() => fetchOverview(true)}
              disabled={syncing}
              className="bg-slate-900 border border-slate-700 hover:bg-slate-800 disabled:opacity-60 px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2">
              <RefreshCw className={`w-4 h-4 text-cyan-400 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
            <button
              onClick={exportApplicationsCsv}
              className="bg-emerald-600 hover:bg-emerald-500 px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2">
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* DASHBOARD & APPLICATIONS */}
        {(activeTab === 'dashboard' || activeTab === 'applications') && (
          <div className="space-y-8">
            {activeTab === 'dashboard' && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-1">
                    <span className="text-[11px] text-slate-400 font-bold uppercase">Total Applications</span>
                    <div className="text-2xl font-black text-cyan-400">{(stats.totalApplications || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-1">
                    <span className="text-[11px] text-slate-400 font-bold uppercase">Approved</span>
                    <div className="text-2xl font-black text-emerald-400">{(stats.approvedApplications || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-1">
                    <span className="text-[11px] text-slate-400 font-bold uppercase">Pending Review</span>
                    <div className="text-2xl font-black text-amber-400">{(stats.pendingApplications || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-1">
                    <span className="text-[11px] text-slate-400 font-bold uppercase">Monthly Subsidy Payout</span>
                    <div className="text-2xl font-black text-violet-300">₹{(stats.monthlySubsidyOutflow || 0).toLocaleString()}/mo</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-1">
                    <span className="text-[11px] text-slate-400 font-bold uppercase">Total TVs / Offers</span>
                    <div className="text-2xl font-black text-white">{products.length} / {offers.length}</div>
                  </div>
                </div>

                {/* Automatic Email Notification Service Quick Status Card */}
                <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-[#171923] border border-blue-800/60 p-5 rounded-3xl flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-600/20 text-[#6EE7B7] flex items-center justify-center border border-blue-500/30 shrink-0">
                      <Mail className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-black text-white text-base">Automatic Email Notification Service</span>
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${emailConfig.enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-red-500/20 text-red-300 border border-red-500/30'}`}>
                          {emailConfig.enabled ? '● Active Alerting' : 'Paused'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Alerting destination: <strong className="text-cyan-300">{emailConfig.ownerEmail}</strong> • Dispatched: <strong className="text-white">{emailLogs.length} notifications</strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleSendTestEmail}
                      disabled={emailTestLoading}
                      className="bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 hover:text-white font-bold px-4 py-2.5 rounded-xl border border-slate-700 transition flex items-center space-x-1.5">
                      {emailTestLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>Send Test Alert</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('email_alerts')}
                      className="bg-[#7C3AED] hover:bg-blue-600 text-xs text-white font-bold px-4 py-2.5 rounded-xl transition">
                      Configure Service
                    </button>
                  </div>
                </div>
              </>
            )}

            <div className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h3 className="text-xl font-bold">Customer Applications (Full Details & Monthly Subsidy)</h3>
                <div className="flex flex-wrap gap-3">
                  <input
                    type="text"
                    placeholder="Search ID, name, phone, district..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="px-4 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400"
                  />
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white">
                    <option value="All">All Statuses</option>
                    <option value="Submitted">Pending (New)</option>
                    <option value="Verified">Verified (applicant sees Pending)</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400 font-bold uppercase">
                      <th className="py-3 px-4">ID & Date</th>
                      <th className="py-3 px-4">Applicant Contact</th>
                      <th className="py-3 px-4">Address & District</th>
                      <th className="py-3 px-4">TV & Offer</th>
                      <th className="py-3 px-4">Subsidy (50-80% / Mo)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-semibold divide-y divide-slate-800/70">
                    {filteredApplications.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          No customer applications yet. As soon as a customer applies on the website, their complete details will appear here immediately.
                        </td>
                      </tr>
                    ) : filteredApplications.map(appItem => (
                      <tr key={appItem.id} className="hover:bg-slate-800/40">
                        <td className="py-4 px-4">
                          <span className="text-cyan-400 font-black block">{appItem.id}</span>
                          <span className="text-slate-400">{appItem.date}</span>
                        </td>
                        <td className="py-4 px-4">
                          <span className="text-white font-bold block text-sm">{appItem.fullName}</span>
                          <span className="text-emerald-300 block">{appItem.mobile}</span>
                          <span className="text-slate-400">{appItem.email}</span>
                        </td>
                        <td className="py-4 px-4 max-w-xs">
                          <span className="text-slate-200 block truncate">{appItem.address}</span>
                          <span className="text-slate-400">{appItem.district}, {appItem.state} - {appItem.pincode}</span>
                        </td>
                        <td className="py-4 px-4 max-w-xs">
                          <span className="text-amber-300 font-bold block">{appItem.tvModel}</span>
                          <span className="text-slate-300 block truncate">{appItem.selectedItem}</span>
                          <span className="text-slate-500">Exchange: {appItem.exchangeIncluded || 'No'}</span>
                        </td>
                        <td className="py-4 px-4">
                          <span className="bg-violet-500/20 text-violet-300 px-2.5 py-1 rounded-lg font-black block w-fit">
                            {appItem.subsidyPercent || 70}% Subsidy
                          </span>
                          <span className="text-emerald-300 font-bold block mt-1">
                            ₹{(appItem.monthlySubsidyAmount || 0).toLocaleString()}/mo × {appItem.subsidyMonths || 12} mo
                          </span>
                          <span className="text-slate-400">Total: ₹{(appItem.totalSubsidyAmount || 0).toLocaleString()}</span>
                        </td>
                        <td className="py-4 px-4">
                          <span className={`px-3 py-1 rounded-full text-xs font-black ${appItem.status === 'Approved' ? 'bg-emerald-900/50 text-emerald-400' : appItem.status === 'Rejected' ? 'bg-red-900/50 text-red-400' : 'bg-amber-900/50 text-amber-400'}`}>
                            {appItem.status}
                          </span>
                        </td>
                        <td className="py-4 px-4 space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => openApplicationDetails(appItem)}
                            className="bg-[#7C3AED] hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg font-bold inline-flex items-center space-x-1">
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>
                          <button
                            onClick={() => handleUpdateApplication(appItem.id, 'Approved', 'Approved with monthly subsidy plan.')}
                            disabled={savingAppId !== null || appItem.status === 'Approved'}
                            className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg font-bold">
                            {savingAppId === appItem.id ? 'Saving…' : appItem.status === 'Approved' ? 'Approved ✓' : 'Approve'}
                          </button>
                          <button
                            onClick={() => {
                              openApplicationDetails(appItem);
                              setStatusDraft('Rejected');
                              setRemarksDraft('');
                            }}
                            disabled={savingAppId !== null || appItem.status === 'Rejected'}
                            className="bg-red-600 hover:bg-red-500 disabled:opacity-60 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg font-bold">
                            {appItem.status === 'Rejected' ? 'Rejected' : 'Reject'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DEDICATED SUBSIDY (50%-80% & 8-12 MONTHS) MANAGEMENT TAB */}
        {activeTab === 'subsidy' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-gradient-to-br from-[#7C3AED]/30 to-slate-900 border border-blue-500/40 p-6 rounded-3xl space-y-2">
                <span className="text-xs font-bold uppercase text-cyan-300">Subsidy Range Supported</span>
                <div className="text-3xl font-black text-white">50% to 80% Up To</div>
                <p className="text-xs text-slate-300">Configurable per LED TV model and applicant dossier.</p>
              </div>
              <div className="bg-gradient-to-br from-violet-600/25 to-slate-900 border border-violet-500/40 p-6 rounded-3xl space-y-2">
                <span className="text-xs font-bold uppercase text-violet-300">Monthly Tenure Options</span>
                <div className="text-3xl font-black text-white">8 to 12 Months</div>
                <p className="text-xs text-slate-300">Customers choose 8, 9, 10, 11, or 12 monthly payout installments.</p>
              </div>
              <div className="bg-gradient-to-br from-emerald-600/25 to-slate-900 border border-emerald-500/40 p-6 rounded-3xl space-y-2">
                <span className="text-xs font-bold uppercase text-emerald-300">Active Monthly Payouts</span>
                <div className="text-3xl font-black text-emerald-400">₹{(stats.monthlySubsidyOutflow || 0).toLocaleString()}/mo</div>
                <p className="text-xs text-slate-300">Total Committed: ₹{(stats.totalSubsidyCommitted || 0).toLocaleString()}</p>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold">Applicant Monthly Subsidy Ledger (8–12 Months)</h3>
                  <p className="text-xs text-slate-400">Click any application to adjust its 50%–80% subsidy rate or 8–12 month schedule.</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400 font-bold uppercase">
                      <th className="py-3 px-4">Application ID</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">LED TV Model</th>
                      <th className="py-3 px-4">Subsidy %</th>
                      <th className="py-3 px-4">Duration</th>
                      <th className="py-3 px-4">Per Month</th>
                      <th className="py-3 px-4">Total Subsidy</th>
                      <th className="py-3 px-4">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-semibold divide-y divide-slate-800/70">
                    {applications.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          No subsidy applications yet. Real customer monthly payout plans will appear here once someone applies.
                        </td>
                      </tr>
                    ) : applications.map(appItem => (
                      <tr key={appItem.id} className="hover:bg-slate-800/40">
                        <td className="py-4 px-4 text-cyan-400 font-black">{appItem.id}</td>
                        <td className="py-4 px-4">
                          <span className="text-white font-bold block">{appItem.fullName}</span>
                          <span className="text-slate-400">{appItem.mobile}</span>
                        </td>
                        <td className="py-4 px-4 text-slate-300 max-w-xs truncate">{appItem.tvModel}</td>
                        <td className="py-4 px-4 text-amber-300 font-black">{appItem.subsidyPercent || 70}%</td>
                        <td className="py-4 px-4 text-violet-300 font-bold">{appItem.subsidyMonths || 12} Months</td>
                        <td className="py-4 px-4 text-emerald-400 font-black">₹{(appItem.monthlySubsidyAmount || 0).toLocaleString()}/mo</td>
                        <td className="py-4 px-4 text-white font-bold">₹{(appItem.totalSubsidyAmount || 0).toLocaleString()}</td>
                        <td className="py-4 px-4">
                          <button
                            onClick={() => openApplicationDetails(appItem)}
                            className="bg-[#7C3AED] hover:bg-blue-600 px-3 py-1.5 rounded-lg text-white font-bold">
                            Edit Subsidy
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* WEBSITE STRUCTURE & CMS */}
        {activeTab === 'structure' && siteConfig && (
          <form onSubmit={handleSaveSiteConfig} className="space-y-8">
            <div className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <h3 className="text-xl font-bold">Brand, Top Banner & Section Visibility</h3>
                  <p className="text-xs text-slate-400">Control every section of the public website live.</p>
                </div>
                <button
                  type="submit"
                  className="bg-[#7C3AED] hover:bg-blue-600 text-white font-black px-6 py-3 rounded-xl shadow-lg transition">
                  Save & Publish Live
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Brand Title</label>
                  <input
                    type="text"
                    value={siteConfig.brandName}
                    onChange={e => setSiteConfig({ ...siteConfig, brandName: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Brand Subtitle</label>
                  <input
                    type="text"
                    value={siteConfig.brandSub}
                    onChange={e => setSiteConfig({ ...siteConfig, brandSub: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div className="md:col-span-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-400 uppercase">Top Announcement Banner Text</label>
                    <label className="flex items-center space-x-2 text-xs font-bold text-cyan-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={siteConfig.topBannerEnabled}
                        onChange={e => setSiteConfig({ ...siteConfig, topBannerEnabled: e.target.checked })}
                      />
                      <span>Show Top Banner</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={siteConfig.topBannerText}
                    onChange={e => setSiteConfig({ ...siteConfig, topBannerText: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-4 border-t border-slate-800">
                {[
                  { key: 'showTopOfferStrip', label: 'Top Offer & Subsidy Strip' },
                  { key: 'showQuickCards', label: 'Quick Access Cards' },
                  { key: 'showFeaturedProducts', label: 'All 108 TVs Grid' },
                  { key: 'showEligibilityBanner', label: 'Subsidy Calculator Banner' },
                  { key: 'showHowItWorks', label: 'How It Works Steps' }
                ].map(sec => (
                  <label key={sec.key} className="flex items-center space-x-3 bg-slate-950 p-3.5 rounded-xl border border-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(siteConfig[sec.key])}
                      onChange={e => setSiteConfig({ ...siteConfig, [sec.key]: e.target.checked })}
                    />
                    <span className="text-xs font-bold text-slate-200">{sec.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-6">
              <h3 className="text-xl font-bold border-b border-slate-800 pb-3">Hero Section Content</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Hero Badge</label>
                  <input
                    type="text"
                    value={siteConfig.heroBadge}
                    onChange={e => setSiteConfig({ ...siteConfig, heroBadge: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Hero Main Headline</label>
                  <input
                    type="text"
                    value={siteConfig.heroTitle}
                    onChange={e => setSiteConfig({ ...siteConfig, heroTitle: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Hero Subtitle</label>
                  <textarea
                    rows={2}
                    value={siteConfig.heroSubtitle}
                    onChange={e => setSiteConfig({ ...siteConfig, heroSubtitle: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Primary Button Text</label>
                  <input
                    type="text"
                    value={siteConfig.heroPrimaryBtn}
                    onChange={e => setSiteConfig({ ...siteConfig, heroPrimaryBtn: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Secondary Button Text</label>
                  <input
                    type="text"
                    value={siteConfig.heroSecondaryBtn}
                    onChange={e => setSiteConfig({ ...siteConfig, heroSecondaryBtn: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Hero Image URL</label>
                  <input
                    type="url"
                    value={siteConfig.heroImageUrl}
                    onChange={e => setSiteConfig({ ...siteConfig, heroImageUrl: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Hero Corner Badge</label>
                  <input
                    type="text"
                    value={siteConfig.heroCardBadge}
                    onChange={e => setSiteConfig({ ...siteConfig, heroCardBadge: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-6">
              <h3 className="text-xl font-bold border-b border-slate-800 pb-3">Navigation Menu & Contact Info</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {Object.keys(siteConfig.navLabels || {}).map(navKey => (
                  <div key={navKey} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-cyan-300">{navKey}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(siteConfig.navVisibility?.[navKey])}
                        onChange={e => setSiteConfig({
                          ...siteConfig,
                          navVisibility: { ...siteConfig.navVisibility, [navKey]: e.target.checked }
                        })}
                      />
                    </div>
                    <input
                      type="text"
                      value={siteConfig.navLabels[navKey]}
                      onChange={e => setSiteConfig({
                        ...siteConfig,
                        navLabels: { ...siteConfig.navLabels, [navKey]: e.target.value }
                      })}
                      className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-800">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Helpline Phone</label>
                  <input
                    type="text"
                    value={siteConfig.contactPhone}
                    onChange={e => setSiteConfig({ ...siteConfig, contactPhone: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Support Email</label>
                  <input
                    type="email"
                    value={siteConfig.contactEmail}
                    onChange={e => setSiteConfig({ ...siteConfig, contactEmail: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Office Address</label>
                  <input
                    type="text"
                    value={siteConfig.contactAddress}
                    onChange={e => setSiteConfig({ ...siteConfig, contactAddress: e.target.value })}
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-gradient-to-r from-[#7C3AED] to-[#6EE7B7] hover:opacity-95 text-white font-black py-4 rounded-2xl shadow-xl transition">
                Save & Publish All Website Structure Changes
              </button>
            </div>
          </form>
        )}

        {/* OFFERS MANAGER */}
        {activeTab === 'offers' && (
          <div className="space-y-8">
            <form onSubmit={handleAddOffer} className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-5">
              <h3 className="text-lg font-bold flex items-center space-x-2">
                <Plus className="w-5 h-5 text-cyan-400" />
                <span>Add New Offer / 50%-80% Subsidy Deal</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <select
                  value={newOffer.size}
                  onChange={e => setNewOffer({ ...newOffer, size: e.target.value })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold">
                  {TV_SIZE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Offer Title"
                  value={newOffer.title}
                  onChange={e => setNewOffer({ ...newOffer, title: e.target.value })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <input
                  type="text"
                  required
                  placeholder="TV Model Name"
                  value={newOffer.model}
                  onChange={e => setNewOffer({ ...newOffer, model: e.target.value })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <select
                  value={newOffer.type}
                  onChange={e => setNewOffer({ ...newOffer, type: e.target.value })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold">
                  <option value="50%-80% Subsidy">50%-80% Subsidy</option>
                  <option value="Exchange Offer">Exchange Offer</option>
                  <option value="Cashback">Cashback</option>
                  <option value="Special Discount">Special Discount</option>
                </select>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Subsidy % (50-80)</label>
                  <input
                    type="number"
                    min={50}
                    max={80}
                    value={newOffer.subsidyPercent}
                    onChange={e => setNewOffer({ ...newOffer, subsidyPercent: Number(e.target.value) })}
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Months (8-12)</label>
                  <input
                    type="number"
                    min={8}
                    max={12}
                    value={newOffer.subsidyMonths}
                    onChange={e => setNewOffer({ ...newOffer, subsidyMonths: Number(e.target.value) })}
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    required
                    value={newOffer.originalPrice}
                    onChange={e => setNewOffer({ ...newOffer, originalPrice: Number(e.target.value) })}
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Offer Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={newOffer.offerPrice}
                    onChange={e => setNewOffer({ ...newOffer, offerPrice: Number(e.target.value) })}
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
              </div>
              <div className="flex flex-col md:flex-row gap-4">
                <input
                  type="text"
                  placeholder="Offer Description"
                  value={newOffer.description}
                  onChange={e => setNewOffer({ ...newOffer, description: e.target.value })}
                  className="flex-grow p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <button
                  type="submit"
                  className="bg-[#7C3AED] hover:bg-blue-600 px-6 py-3 rounded-xl font-bold text-sm">
                  Add Offer
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {offers.map(offer => (
                <div key={offer.id} className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="bg-cyan-500/20 text-cyan-300 text-xs font-black px-2.5 py-1 rounded-lg">{offer.size}</span>
                      <span className="bg-violet-500/20 text-violet-300 text-xs font-black px-2.5 py-1 rounded-lg">
                        {offer.subsidyPercent || 70}% Subsidy ({offer.subsidyMonths || 12} mo)
                      </span>
                    </div>
                    <h4 className="font-bold text-white">{offer.title}</h4>
                    <p className="text-xs text-slate-400">{offer.model}</p>
                    <p className="text-xs text-emerald-300 font-bold">
                      ₹{(offer.monthlySubsidy || 0).toLocaleString()}/mo • Exchange: ₹{(offer.exchangeBonus || 0).toLocaleString()}
                    </p>
                    <p className="text-sm font-black text-white">₹{offer.offerPrice?.toLocaleString()} <span className="text-xs text-slate-500 line-through">₹{offer.originalPrice?.toLocaleString()}</span></p>
                  </div>
                  <button
                    onClick={() => handleDeleteOffer(offer.id)}
                    className="w-full bg-red-500/15 hover:bg-red-500/25 text-red-300 py-2 rounded-xl text-xs font-bold flex items-center justify-center space-x-1">
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Offer</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PRODUCTS CATALOG MANAGER (108+ TVs) */}
        {activeTab === 'products' && (
          <div className="space-y-8">
            <form onSubmit={handleAddProduct} className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-5">
              <h3 className="text-lg font-bold flex items-center space-x-2">
                <Plus className="w-5 h-5 text-cyan-400" />
                <span>Add New LED TV Model (Total Catalog: {products.length} TVs)</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <select
                  value={newProduct.size}
                  onChange={e => setNewProduct({ ...newProduct, size: e.target.value })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold">
                  {TV_SIZE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <input
                  type="text"
                  required
                  placeholder="TV Model Name"
                  value={newProduct.name}
                  onChange={e => setNewProduct({ ...newProduct, name: e.target.value })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Subsidy % (50-80)</label>
                  <input
                    type="number"
                    min={50}
                    max={80}
                    value={newProduct.subsidyPercent}
                    onChange={e => setNewProduct({ ...newProduct, subsidyPercent: Number(e.target.value) })}
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Months (8-12)</label>
                  <input
                    type="number"
                    min={8}
                    max={12}
                    value={newProduct.defaultMonths}
                    onChange={e => setNewProduct({ ...newProduct, defaultMonths: Number(e.target.value) })}
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <input
                  type="number"
                  required
                  placeholder="Offer Price (₹)"
                  value={newProduct.price}
                  onChange={e => setNewProduct({ ...newProduct, price: Number(e.target.value) })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <input
                  type="number"
                  required
                  placeholder="MRP (₹)"
                  value={newProduct.originalPrice}
                  onChange={e => setNewProduct({ ...newProduct, originalPrice: Number(e.target.value) })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <input
                  type="text"
                  placeholder="Discount Label (e.g. 35% OFF)"
                  value={newProduct.discount}
                  onChange={e => setNewProduct({ ...newProduct, discount: e.target.value })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <input
                  type="number"
                  placeholder="Exchange Bonus (₹)"
                  value={newProduct.exchangeBonus}
                  onChange={e => setNewProduct({ ...newProduct, exchangeBonus: Number(e.target.value) })}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
              </div>
              <div className="flex flex-col md:flex-row gap-4">
                <input
                  type="url"
                  placeholder="Product Image URL"
                  value={newProduct.imageUrl}
                  onChange={e => setNewProduct({ ...newProduct, imageUrl: e.target.value })}
                  className="flex-grow p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
                <button
                  type="submit"
                  className="bg-[#7C3AED] hover:bg-blue-600 px-6 py-3 rounded-xl font-bold text-sm">
                  Add Product
                </button>
              </div>
            </form>

            {/* Filter Admin Catalog */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                {['All', ...TV_SIZE_OPTIONS].map(sz => (
                  <button
                    key={sz}
                    onClick={() => setProductSizeFilter(sz)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${productSizeFilter === sz ? 'bg-[#7C3AED] text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'}`}>
                    {sz}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Search TVs by name or SKU..."
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
                className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-white"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAdminProducts.map(prod => (
                <div key={prod.id} className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="bg-blue-500/20 text-blue-300 text-xs font-black px-2.5 py-1 rounded-lg">{prod.size}</span>
                      <span className="bg-violet-500/20 text-violet-300 text-xs font-black px-2.5 py-1 rounded-lg">
                        {prod.subsidyPercent}% Subsidy • {prod.defaultMonths} Mo
                      </span>
                    </div>
                    <h4 className="font-bold text-white text-sm">{prod.name}</h4>
                    <p className="text-[11px] text-slate-400">{prod.sku} • {prod.resolution}</p>
                    <div className="text-xs text-emerald-300 font-bold">
                      ₹{prod.monthlySubsidy?.toLocaleString()}/mo ({prod.defaultMonths} mo) • Exch: ₹{prod.exchangeBonus?.toLocaleString()}
                    </div>
                    <p className="text-sm font-black text-white">₹{prod.price?.toLocaleString()} <span className="text-xs text-red-400 ml-1">{prod.discount}</span></p>
                  </div>

                  <div className="flex items-center space-x-2 pt-2 border-t border-slate-800">
                    <button
                      onClick={() => handleQuickUpdateProductSubsidy(prod.id, Math.min(80, (prod.subsidyPercent || 70) + 5), prod.defaultMonths || 12)}
                      className="flex-1 bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 py-2 rounded-xl text-[11px] font-bold">
                      +5% Subsidy
                    </button>
                    <button
                      onClick={() => handleQuickUpdateProductSubsidy(prod.id, prod.subsidyPercent || 70, prod.defaultMonths === 12 ? 8 : 12)}
                      className="flex-1 bg-cyan-600/25 hover:bg-cyan-600/40 text-cyan-200 py-2 rounded-xl text-[11px] font-bold">
                      {prod.defaultMonths === 12 ? 'Set 8 Mo' : 'Set 12 Mo'}
                    </button>
                    <button
                      onClick={() => handleDeleteProduct(prod.id)}
                      className="bg-red-500/15 hover:bg-red-500/25 text-red-300 p-2 rounded-xl text-xs font-bold">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MESSAGES */}
        {activeTab === 'messages' && (
          <div className="bg-slate-900 border border-slate-800 p-6 lg:p-8 rounded-3xl space-y-4">
            <h3 className="text-xl font-bold">Customer Support Messages</h3>
            {messages.length === 0 ? (
              <p className="text-slate-400 text-sm">No messages yet.</p>
            ) : (
              <div className="space-y-4">
                {messages.map(msg => (
                  <div key={msg.id} className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-white">{msg.name}</span>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${msg.status === 'Unread' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                          {msg.status}
                        </span>
                        <span className="text-xs text-slate-500">{msg.date}</span>
                      </div>
                      <p className="text-xs text-cyan-300">{msg.email} {msg.mobile ? `• ${msg.mobile}` : ''}</p>
                      <p className="text-sm text-slate-300 pt-1">{msg.message}</p>
                    </div>
                    <button
                      onClick={() => handleMarkMessage(msg.id, msg.status === 'Resolved' ? 'Read' : 'Resolved')}
                      className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 transition ${
                        msg.status === 'Resolved'
                          ? 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}>
                      {msg.status === 'Resolved' ? 'Resolved ✓ (Reopen)' : 'Mark Resolved'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* EMAIL NOTIFICATION SERVICE */}
        {activeTab === 'email_alerts' && (
          <div className="space-y-8">
            {/* Top Overview & Status Hero */}
            <div className="bg-gradient-to-br from-blue-950 via-slate-900 to-[#171923] border border-blue-800/60 p-6 lg:p-8 rounded-3xl space-y-6 shadow-xl">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex items-center space-x-3">
                    <span className="bg-blue-500/20 text-cyan-300 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider border border-blue-500/30">
                      Real-Time Owner Alert System
                    </span>
                    <span className={`text-xs font-black px-3 py-1 rounded-full flex items-center space-x-1.5 ${emailConfig.enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-red-500/20 text-red-300 border border-red-500/30'}`}>
                      <span className={`w-2 h-2 rounded-full ${emailConfig.enabled ? 'bg-emerald-400 animate-ping' : 'bg-red-400'}`}></span>
                      <span>{emailConfig.enabled ? 'Service Active' : 'Service Disabled'}</span>
                    </span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white">Owner Email Notification Service</h2>
                  <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
                    Whenever a customer submits a 50%–80% monthly subsidy application, an automated email alert with complete applicant credentials, selected LED TV model, monthly subsidy calculations, and attached documents is delivered instantly to your owner inbox.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                  <button
                    onClick={handleSendTestEmail}
                    disabled={emailTestLoading}
                    className="bg-[#7C3AED] hover:bg-blue-600 disabled:opacity-50 text-white font-bold px-5 py-3 rounded-xl text-xs sm:text-sm shadow-md transition flex items-center justify-center space-x-2">
                    {emailTestLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Send Test Alert to Owner</span>
                  </button>
                  <button
                    onClick={async () => {
                      const prevEnabled = emailConfig.enabled;
                      const next = !prevEnabled;
                      setEmailConfig({ ...emailConfig, enabled: next });
                      try {
                        const res = await fetch('/api/admin/email-settings', {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                          body: JSON.stringify({ ...emailConfig, enabled: next })
                        });
                        if (!res.ok) {
                          setEmailConfig((curr: any) => ({ ...curr, enabled: prevEnabled }));
                          showToast('Failed to update email service status.');
                          return;
                        }
                        showToast(next ? 'Email notifications enabled' : 'Email notifications paused');
                      } catch {
                        setEmailConfig((curr: any) => ({ ...curr, enabled: prevEnabled }));
                        showToast('Network error updating email service.');
                      }
                    }}
                    className={`px-5 py-3 rounded-xl text-xs sm:text-sm font-bold border transition ${emailConfig.enabled ? 'bg-slate-800 hover:bg-slate-700 text-red-300 border-red-500/30' : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400'}`}>
                    {emailConfig.enabled ? 'Pause Alerts' : 'Enable Service'}
                  </button>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-800">
                <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase block">Owner Recipient</span>
                  <span className="text-sm font-black text-cyan-300 truncate block mt-0.5">{emailConfig.ownerEmail}</span>
                </div>
                <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase block">External Email Channel</span>
                  <span className={`text-sm font-black mt-0.5 block ${emailConfig.externalConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {emailConfig.externalConfigured ? `Connected (${emailConfig.activeTransport})` : 'SMTP Setup Needed'}
                  </span>
                </div>
                <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase block">Total Logged Alerts</span>
                  <span className="text-2xl font-black text-white mt-0.5 block">{emailLogs.length}</span>
                </div>
                <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase block">Trigger Coverage</span>
                  <span className="text-sm font-black text-violet-300 mt-0.5 block">All Forms & Status</span>
                </div>
              </div>

              {!emailConfig.externalConfigured && (
                <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <span className="font-black text-amber-300 block">
                      ⚠️ Form submissions are saved in Admin, but external Gmail delivery needs SMTP credentials
                    </span>
                    <span className="text-slate-300 block">
                      Click “Configure Gmail SMTP” below, enter your 16-character Google App Password for <strong>{emailConfig.ownerEmail}</strong>, and save so every form lands directly in Gmail too.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSmtpConfig(true);
                      setEmailConfig((prev: any) => ({
                        ...prev,
                        smtpHost: 'smtp.gmail.com',
                        smtpPort: 465,
                        smtpSecure: true,
                        smtpUser: prev.smtpUser || prev.ownerEmail || 'lakshyagamer6067@gmail.com'
                      }));
                    }}
                    className="shrink-0 bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black px-4 py-2 rounded-xl transition">
                    Configure Gmail SMTP
                  </button>
                </div>
              )}
            </div>

            {/* Two-Column Layout: Settings on Left, Logs on Right */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left Column: Email Configuration */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-slate-900 border border-slate-800 p-6 lg:p-7 rounded-3xl space-y-6">
                  <div className="flex items-center space-x-2 border-b border-slate-800 pb-4">
                    <Settings className="w-5 h-5 text-cyan-400" />
                    <h3 className="text-lg font-black text-white">Owner Alert Preferences</h3>
                  </div>

                  <form onSubmit={handleSaveEmailSettings} className="space-y-5">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                        Primary Owner Alert Email *
                      </label>
                      <input
                        type="email"
                        required
                        value={emailConfig.ownerEmail}
                        onChange={e => setEmailConfig({ ...emailConfig, ownerEmail: e.target.value })}
                        placeholder="e.g. owner@sainexledtv.in"
                        className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-cyan-400"
                      />
                      <span className="text-[11px] text-slate-400 mt-1 block">New subsidy application dossiers are delivered here immediately.</span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                        Secondary Alert Email (CC)
                      </label>
                      <input
                        type="email"
                        value={emailConfig.secondaryEmail}
                        onChange={e => setEmailConfig({ ...emailConfig, secondaryEmail: e.target.value })}
                        placeholder="e.g. manager@sainexledtv.in (Optional)"
                        className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">
                        Sender Display Name
                      </label>
                      <input
                        type="text"
                        value={emailConfig.senderName}
                        onChange={e => setEmailConfig({ ...emailConfig, senderName: e.target.value })}
                        className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    {/* Trigger Checkboxes */}
                    <div className="space-y-3 pt-2">
                      <span className="block text-xs font-bold text-slate-400 uppercase">Automatic Dispatch Triggers</span>
                      <label className="flex items-start space-x-3 bg-slate-950 p-3 rounded-xl border border-slate-800 cursor-pointer hover:border-slate-700 transition">
                        <input
                          type="checkbox"
                          checked={emailConfig.notifyOnNewApplication}
                          onChange={e => setEmailConfig({ ...emailConfig, notifyOnNewApplication: e.target.checked })}
                          className="w-4 h-4 mt-0.5 accent-[#7C3AED]"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-white block">New Subsidy Application</span>
                          <span className="text-slate-400">Trigger immediately when any applicant finishes submitting online.</span>
                        </div>
                      </label>

                      <label className="flex items-start space-x-3 bg-slate-950 p-3 rounded-xl border border-slate-800 cursor-pointer hover:border-slate-700 transition">
                        <input
                          type="checkbox"
                          checked={emailConfig.notifyHighSubsidy}
                          onChange={e => setEmailConfig({ ...emailConfig, notifyHighSubsidy: e.target.checked })}
                          className="w-4 h-4 mt-0.5 accent-[#7C3AED]"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-white block">High-Value Subsidy Priority Badge</span>
                          <span className="text-slate-400">Mark with 🚨 HIGH SUBSIDY badge for 75%–80% tiers or &gt; ₹30,000 credit.</span>
                        </div>
                      </label>

                      <label className="flex items-start space-x-3 bg-slate-950 p-3 rounded-xl border border-slate-800 cursor-pointer hover:border-slate-700 transition">
                        <input
                          type="checkbox"
                          checked={emailConfig.notifyOnContactForm !== false}
                          onChange={e => setEmailConfig({ ...emailConfig, notifyOnContactForm: e.target.checked })}
                          className="w-4 h-4 mt-0.5 accent-cyan-500"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-cyan-300 block">Contact Us, Feedback & Document Upload Forms</span>
                          <span className="text-slate-400">Email the owner whenever any visitor submits a contact enquiry, rating feedback, or documents.</span>
                        </div>
                      </label>

                      <label className="flex items-start space-x-3 bg-slate-950 p-3 rounded-xl border border-slate-800 cursor-pointer hover:border-slate-700 transition">
                        <input
                          type="checkbox"
                          checked={Boolean(emailConfig.notifyOnStatusUpdate)}
                          onChange={e => setEmailConfig({ ...emailConfig, notifyOnStatusUpdate: e.target.checked })}
                          className="w-4 h-4 mt-0.5 accent-emerald-500"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-emerald-300 block">Applicant Status Email Alerts (Verified / Rejected)</span>
                          <span className="text-slate-400">Automatically email the applicant when their status changes to Verified or Rejected.</span>
                        </div>
                      </label>
                    </div>

                    {/* Optional Custom SMTP Configuration Accordion */}
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setShowSmtpConfig(!showSmtpConfig)}
                        className="w-full bg-slate-950 hover:bg-slate-800 text-slate-300 p-3 rounded-xl text-xs font-bold flex items-center justify-between border border-slate-800 transition">
                        <span>SMTP Delivery Server (Gmail App Password / SendGrid / SES)</span>
                        <span>{showSmtpConfig ? '▲ Hide' : '▼ Configure'}</span>
                      </button>

                      {showSmtpConfig && (
                        <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl mt-2 space-y-3 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setEmailConfig((prev: any) => ({
                                ...prev,
                                smtpHost: 'smtp.gmail.com',
                                smtpPort: 465,
                                smtpSecure: true,
                                smtpUser: prev.smtpUser || prev.ownerEmail || 'lakshyagamer6067@gmail.com'
                              }))
                            }
                            className="w-full bg-blue-500/15 hover:bg-blue-500/25 text-cyan-300 border border-blue-500/30 font-bold py-2 px-3 rounded-lg text-[11px] transition">
                            Auto-Fill Gmail SMTP (smtp.gmail.com : 465 SSL)
                          </button>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">SMTP Host</label>
                            <input
                              type="text"
                              placeholder="smtp.gmail.com or smtp.sendgrid.net"
                              value={emailConfig.smtpHost}
                              onChange={e => setEmailConfig({ ...emailConfig, smtpHost: e.target.value })}
                              className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">Port</label>
                              <input
                                type="number"
                                placeholder="587"
                                value={emailConfig.smtpPort}
                                onChange={e => setEmailConfig({ ...emailConfig, smtpPort: Number(e.target.value) })}
                                className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">TLS / Secure</label>
                              <select
                                value={emailConfig.smtpSecure ? 'true' : 'false'}
                                onChange={e => setEmailConfig({ ...emailConfig, smtpSecure: e.target.value === 'true' })}
                                className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white">
                                <option value="false">STARTTLS (587)</option>
                                <option value="true">SSL/TLS (465)</option>
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">SMTP Username / Email</label>
                            <input
                              type="text"
                              value={emailConfig.smtpUser}
                              onChange={e => setEmailConfig({ ...emailConfig, smtpUser: e.target.value })}
                              className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">SMTP App Password</label>
                            <input
                              type="password"
                              placeholder="Paste 16-char Gmail App Password"
                              value={emailConfig.smtpPassword}
                              onChange={e => setEmailConfig({ ...emailConfig, smtpPassword: e.target.value })}
                              className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={emailSaving}
                      className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black py-3.5 rounded-xl shadow transition text-sm flex items-center justify-center space-x-2">
                      {emailSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      <span>Save Email Notification Preferences</span>
                    </button>
                  </form>
                </div>
              </div>

              {/* Right Column: Live Email Dispatched Logs */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-slate-900 border border-slate-800 p-6 lg:p-7 rounded-3xl space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <h3 className="text-lg font-black text-white flex items-center space-x-2">
                        <Inbox className="w-5 h-5 text-cyan-400" />
                        <span>Dispatched Email Alerts Audit Trail</span>
                        <span className="text-xs bg-slate-800 text-cyan-300 font-bold px-2.5 py-0.5 rounded-full">
                          {emailLogs.length} Logged
                        </span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">Every automatic alert sent to the owner is archived with delivery timestamps and payload data.</p>
                    </div>

                    <input
                      type="text"
                      placeholder="Filter by name, ID, or subject..."
                      value={emailSearch}
                      onChange={e => setEmailSearch(e.target.value)}
                      className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400 w-full sm:w-56"
                    />
                  </div>

                  {/* Email Logs List */}
                  {emailLogs.length === 0 ? (
                    <div className="text-center py-12 space-y-4 bg-slate-950/60 rounded-2xl border border-slate-800/80 p-8">
                      <Mail className="w-12 h-12 text-slate-600 mx-auto" />
                      <div>
                        <h4 className="font-bold text-white text-base">No Notification Alerts Dispatched Yet</h4>
                        <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                          Automatic email alerts will appear here as soon as applicants submit their subsidy application or when you trigger a test alert.
                        </p>
                      </div>
                      <button
                        onClick={handleSendTestEmail}
                        disabled={emailTestLoading}
                        className="bg-[#7C3AED] hover:bg-blue-600 text-white font-bold px-5 py-2.5 rounded-xl text-xs transition inline-flex items-center space-x-2">
                        <Send className="w-3.5 h-3.5" />
                        <span>Dispatch Test Email Alert</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                      {emailLogs
                        .filter(l => {
                          const q = emailSearch.toLowerCase();
                          return !q || l.subject?.toLowerCase().includes(q) || l.applicantName?.toLowerCase().includes(q) || l.applicationId?.toLowerCase().includes(q) || l.recipient?.toLowerCase().includes(q);
                        })
                        .map(log => (
                          <div
                            key={log.id}
                            className="bg-slate-950 border border-slate-800/90 hover:border-slate-700 p-4 rounded-2xl space-y-3 transition group">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center space-x-2">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${log.recipientType === 'Applicant' ? 'bg-cyan-400' : 'bg-emerald-400'}`}></span>
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase shrink-0 ${log.recipientType === 'Applicant' ? (log.statusTrigger === 'Rejected' ? 'bg-red-500/20 text-red-300 border border-red-500/30' : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30') : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'}`}>
                                  {log.recipientType === 'Applicant' ? `Applicant • ${log.statusTrigger || 'Status'}` : (log.statusTrigger || 'Owner Alert')}
                                </span>
                                <span className="font-bold text-white text-sm truncate max-w-md">{log.subject}</span>
                              </div>
                              <div className="flex items-center space-x-2 shrink-0 text-xs">
                                <span className={`font-bold px-2 py-0.5 rounded-md border ${
                                  log.status === 'Delivered'
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                                    : log.status === 'Failed'
                                    ? 'bg-red-500/15 text-red-300 border-red-500/25'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-500/25'
                                }`}>
                                  {log.status === 'Delivered' ? '✓ Delivered' : log.status === 'Failed' ? '✕ Failed' : `⚠ ${log.status}`}
                                </span>
                                <span className="text-slate-500 font-semibold text-[11px]">
                                  {new Date(log.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            </div>

                            <p className="text-xs text-slate-300 line-clamp-1">
                              {log.previewText}
                            </p>
                            {log.errorMessage && (
                              <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1">
                                {log.errorMessage}
                              </p>
                            )}

                            <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-xs text-slate-400">
                              <div className="flex items-center space-x-3">
                                <span>To: <strong className="text-cyan-300">{log.recipient}</strong></span>
                                <span>via <strong className="text-slate-300">{log.deliveryType}</strong></span>
                                {log.applicationId && (
                                  <span className="font-mono bg-slate-900 px-2 py-0.5 rounded text-[11px] text-amber-300">
                                    {log.applicationId}
                                  </span>
                                )}
                              </div>
                              <button
                                onClick={() => setSelectedEmailLog(log)}
                                className="text-[#6EE7B7] hover:text-white font-bold flex items-center space-x-1 transition text-xs">
                                <Eye className="w-3.5 h-3.5" />
                                <span>View Email HTML</span>
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {activeTab === 'settings' && (
          <div className="max-w-xl bg-slate-900 border border-slate-800 p-8 rounded-3xl space-y-6">
            <h3 className="text-xl font-bold">Owner Password & Security</h3>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">New Admin Password</label>
                <input
                  type="password"
                  minLength={6}
                  required
                  placeholder="Minimum 6 characters"
                  value={newAdminPassword}
                  onChange={e => setNewAdminPassword(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold"
                />
              </div>
              <button
                type="submit"
                className="bg-[#7C3AED] hover:bg-blue-600 text-white font-bold px-6 py-3 rounded-xl text-sm">
                Update Password
              </button>
            </form>
          </div>
        )}

        {/* FULL APPLICATION DETAILS MODAL */}
        {selectedApp && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 lg:p-8 space-y-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <span className="text-xs font-bold text-cyan-400 uppercase">Complete Application & Subsidy Dossier</span>
                  <h2 className="text-2xl font-black text-white">{selectedApp.id} — {selectedApp.fullName}</h2>
                </div>
                <button
                  onClick={() => setSelectedApp(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                  <span className="text-xs font-bold text-slate-400 uppercase block">Applicant Contact</span>
                  <div><strong className="text-slate-400">Name:</strong> {selectedApp.fullName}</div>
                  <div>
                    <strong className="text-slate-400">Mobile:</strong>{' '}
                    <a href={`tel:${selectedApp.mobile}`} className="text-emerald-400 font-bold hover:underline">{selectedApp.mobile}</a>
                  </div>
                  <div>
                    <strong className="text-slate-400">Email:</strong>{' '}
                    <a href={`mailto:${selectedApp.email}`} className="text-cyan-400 font-bold hover:underline">{selectedApp.email}</a>
                  </div>
                  <div><strong className="text-slate-400">Address:</strong> {selectedApp.address}</div>
                  <div><strong className="text-slate-400">District / PIN:</strong> {selectedApp.district}, {selectedApp.state} - {selectedApp.pincode}</div>
                </div>

                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                  <span className="text-xs font-bold text-slate-400 uppercase block">TV Model & Monthly Subsidy Breakdown</span>
                  <div><strong className="text-slate-400">Category:</strong> {selectedApp.applicationType}</div>
                  <div><strong className="text-slate-400">TV Model:</strong> <span className="text-amber-300 font-bold">{selectedApp.tvModel}</span></div>
                  <div>
                    <strong className="text-slate-400">Subsidy Plan:</strong>{' '}
                    <span className="text-violet-300 font-black">{selectedApp.subsidyPercent || 70}% Subsidy ({selectedApp.subsidyMonths || 12} Months)</span>
                  </div>
                  <div>
                    <strong className="text-slate-400">Monthly Payout:</strong>{' '}
                    <span className="text-emerald-400 font-black">₹{(selectedApp.monthlySubsidyAmount || 0).toLocaleString()} / month</span>
                  </div>
                  <div><strong className="text-slate-400">Total Subsidy:</strong> ₹{(selectedApp.totalSubsidyAmount || 0).toLocaleString()}</div>
                  <div><strong className="text-slate-400">Exchange Included:</strong> {selectedApp.exchangeIncluded || 'No'}</div>
                  <div><strong className="text-slate-400">Invoice:</strong> {selectedApp.purchaseInvoiceDetails || 'N/A'} ({selectedApp.purchaseDate || 'N/A'})</div>
                </div>
              </div>

              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                <span className="text-xs font-bold text-slate-400 uppercase block">Attached Documents ({selectedApp.documents?.length || 0})</span>
                {selectedApp.documents && selectedApp.documents.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedApp.documents.map((doc: any, i: number) => (
                      <div key={i} className="flex items-center justify-between gap-2 bg-slate-900 p-3 rounded-xl border border-slate-800 text-xs">
                        <div className="flex items-center space-x-2 min-w-0">
                          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <span className="font-bold text-white block truncate">{doc.name}</span>
                            <span className="text-slate-400 text-[11px]">{doc.type} ({doc.size})</span>
                          </div>
                        </div>
                        {doc.storagePath && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await fetch(
                                  `/api/admin/applications/${encodeURIComponent(selectedApp.id)}/document-url?path=${encodeURIComponent(doc.storagePath)}`,
                                  { headers: { Authorization: `Bearer ${token}` } }
                                );
                                const data = await res.json();
                                if (!res.ok || !data.url) {
                                  showToast(data.error || 'Could not open document.');
                                  return;
                                }
                                if (data.isLocalRaw) {
                                  const rawRes = await fetch(data.url, {
                                    headers: { Authorization: `Bearer ${token}` }
                                  });
                                  if (!rawRes.ok) {
                                    showToast('Could not load document file.');
                                    return;
                                  }
                                  const blob = await rawRes.blob();
                                  const blobUrl = URL.createObjectURL(blob);
                                  const anchor = document.createElement('a');
                                  anchor.href = blobUrl;
                                  anchor.download = doc.name || 'document';
                                  anchor.target = '_blank';
                                  anchor.rel = 'noopener noreferrer';
                                  anchor.click();
                                  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
                                  return;
                                }
                                const anchor = document.createElement('a');
                                anchor.href = data.url;
                                anchor.target = '_blank';
                                anchor.rel = 'noopener noreferrer';
                                anchor.click();
                              } catch {
                                showToast('Failed to fetch document link.');
                              }
                            }}
                            className="shrink-0 inline-flex items-center space-x-1 bg-[#7C3AED] hover:bg-blue-600 text-white font-bold px-2.5 py-1.5 rounded-lg transition">
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No documents attached yet.</p>
                )}
              </div>

              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Update Status</label>
                    <select
                      value={statusDraft}
                      onChange={e => setStatusDraft(e.target.value)}
                      className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold">
                      <option value="Submitted">Pending (New)</option>
                      <option value="Under Review">Under Review (applicant sees Pending)</option>
                      <option value="Verified">Verified (applicant sees Pending)</option>
                      <option value="Approved">Approved (Auto-Email Applicant)</option>
                      <option value="Rejected">Rejected (Auto-Email Applicant)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Subsidy % (50–80%)</label>
                    <input
                      type="number"
                      min={50}
                      max={80}
                      value={subsidyPercentDraft}
                      onChange={e => setSubsidyPercentDraft(Number(e.target.value))}
                      className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Monthly Plan (8–12 Mo)</label>
                    <select
                      value={subsidyMonthsDraft}
                      onChange={e => setSubsidyMonthsDraft(Number(e.target.value))}
                      className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold">
                      {[8, 9, 10, 11, 12].map(m => (
                        <option key={m} value={m}>{m} Months</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Admin Remarks (the applicant sees this)</label>
                  <textarea
                    rows={2}
                    value={remarksDraft}
                    onChange={e => setRemarksDraft(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-semibold"
                  />
                </div>
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <button
                    onClick={() => handleDeleteApplication(selectedApp.id)}
                    className="bg-red-500/20 hover:bg-red-500/30 text-red-300 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-1.5">
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Application</span>
                  </button>
                  <div className="flex space-x-3">
                    <button
                      onClick={() => setSelectedApp(null)}
                      className="bg-slate-800 hover:bg-slate-700 px-5 py-2.5 rounded-xl text-xs font-bold">
                      Close
                    </button>
                    <button
                      onClick={() => handleUpdateApplication(selectedApp.id, statusDraft, remarksDraft, subsidyPercentDraft, subsidyMonthsDraft)}
                      disabled={savingAppId !== null}
                      className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-6 py-2.5 rounded-xl text-xs font-black">
                      {savingAppId === selectedApp.id ? 'Saving…' : 'Save Status, Subsidy & Remarks'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* EMAIL NOTIFICATION PREVIEW MODAL */}
        {selectedEmailLog && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 lg:p-8 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-[#6EE7B7] flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-cyan-400 uppercase">Owner Alert Email Preview</span>
                    <h3 className="text-lg font-black text-white">{selectedEmailLog.subject}</h3>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedEmailLog(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs space-y-1.5 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-bold">To Recipient:</span>
                  <span className="font-bold text-cyan-300">{selectedEmailLog.recipient}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-bold">Dispatched At:</span>
                  <span className="font-semibold text-slate-300">{new Date(selectedEmailLog.sentAt).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-bold">Delivery Status:</span>
                  <span className="text-emerald-400 font-bold">✓ {selectedEmailLog.status} via {selectedEmailLog.deliveryType}</span>
                </div>
              </div>

              {/* Rendered HTML Body Preview inside sandboxed iframe */}
              <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800 overflow-hidden">
                <iframe
                  title="Email Notification Preview"
                  srcDoc={selectedEmailLog.htmlBody || ''}
                  sandbox=""
                  className="w-full h-[500px] bg-white rounded-xl border-0"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setSelectedEmailLog(null)}
                  className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs">
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
