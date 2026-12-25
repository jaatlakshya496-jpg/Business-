import React, { useState, useEffect } from 'react';
import {
  Tv, ShieldCheck, Tag, Search, Phone, Mail, MapPin,
  CheckCircle2, Clock, ChevronRight, Menu, X, ArrowRight, Upload,
  Check, RefreshCw, HelpCircle, Sparkles, FileText, Percent, Calendar,
  Repeat, Gift, ChevronLeft, Calculator, Star, Quote, ThumbsUp, Award, Download, MessageCircle, Share2,
  Users, Copy, Link2, LogIn, LogOut, UserPlus
} from 'lucide-react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import AdminPortal from './components/AdminPortal';
import AiAssistantWidget from './components/AiAssistantWidget';
import ReferralLeaderboard from './components/ReferralLeaderboard';
import {
  auth,
  signInWithGooglePopup,
  signOutFirebaseUser,
  syncFirebaseUserProfile,
  saveApplicationToFirestore,
  fetchMyFirestoreApplications,
  saveEnquiryToFirestore,
} from './firebase';

// What an applicant sees: until the owner approves or rejects, an application is "Pending".
// ("Verified" / "Under Review" are owner-side steps only.)
const getPublicStatus = (status?: string): 'Pending' | 'Approved' | 'Rejected' =>
  status === 'Approved' ? 'Approved' : status === 'Rejected' ? 'Rejected' : 'Pending';

const publicStatusBadgeClass = (status?: string): string => {
  const publicStatus = getPublicStatus(status);
  return publicStatus === 'Approved'
    ? 'bg-emerald-100 text-emerald-800'
    : publicStatus === 'Rejected'
    ? 'bg-red-100 text-red-800'
    : 'bg-amber-100 text-amber-800';
};

// Questions shown in the FAQ section. The same list feeds the FAQ structured data below, so Google only ever sees
// questions that are really visible on the page.
const HOME_FAQS: { q: string; a: string }[] = [
  {
    q: 'What is the Sainex 50%–80% monthly subsidy program?',
    a: 'Sainex LED TV Manufacturing Point (Pune, Maharashtra) offers direct factory-direct subsidy ranging from 50% to 80% on 108+ LED, QLED, and OLED TVs (24" to 85"), credited in convenient monthly installments over 8 to 12 months.'
  },
  {
    q: 'Who is eligible to apply for the subsidy and offers?',
    a: 'All customers across Maharashtra (Pune, Mumbai, Thane, Nagpur, etc.) and surrounding regions purchasing an eligible Sainex LED TV model can apply instantly online by submitting their purchase invoice and address proof.'
  },
  {
    q: 'How do I choose between 8 and 12 months monthly payout?',
    a: 'During the application or when using our Subsidy Calculator, you can select any payout duration between 8 and 12 months. Our system automatically computes your exact ₹/month credit.'
  },
  {
    q: 'Can I combine old TV exchange bonus with the monthly subsidy?',
    a: 'Yes! You can trade in your old CRT, LCD, or LED TV to receive an additional exchange bonus up to ₹15,000 on top of your 50%–80% subsidy and festive discounts.'
  },
  {
    q: 'How long does application verification and status tracking take?',
    a: 'Applications submitted with a valid purchase invoice and ID proof are verified within 24 to 48 hours. You can track live status and monthly schedule using your unique Application ID.'
  },
  {
    q: 'What documents are required for successful approval?',
    a: 'You need to upload your purchase invoice (showing TV model and purchase date), address proof (Aadhaar, utility bill, or voter ID), and ID/exchange proof if opting for old TV trade-in.'
  }
];

// True only when the decision email for the current status really went out (not just "saved").
const wasStatusEmailDelivered = (application: any): boolean =>
  Array.isArray(application?.emailNotifications) &&
  application.emailNotifications.some(
    (n: any) => n.status === application.status && n.deliveryStatus === 'Delivered'
  );

const ALL_TV_SIZES = [
  'All',
  '24 Inch',
  '32 Inch',
  '40 Inch',
  '43 Inch',
  '50 Inch',
  '55 Inch',
  '65 Inch',
  '75 Inch',
  '85 Inch'
];

const MONTHLY_PLAN_OPTIONS = [8, 9, 10, 11, 12];
const SUBSIDY_PERCENT_OPTIONS = [50, 55, 60, 65, 70, 75, 80];

const MAHARASHTRA_DISTRICTS = [
  'Pune', 'Mumbai City', 'Mumbai Suburban', 'Thane', 'Nagpur', 'Nashik',
  'Chhatrapati Sambhajinagar', 'Solapur', 'Kolhapur', 'Satara', 'Sangli',
  'Ahilyanagar', 'Raigad', 'Palghar', 'Jalgaon', 'Amravati', 'Nanded',
  'Akola', 'Latur', 'Dhule', 'Ratnagiri', 'Sindhudurg'
];

const HARYANA_DISTRICT_OFFERS: Record<string, { eta: string; localOffer: string }> = {
  Gurugram: { eta: 'Same-Day Express Hub Delivery', localOffer: 'Free Wall-Mount + Priority Home Demo' },
  Faridabad: { eta: 'Same-Day Express Hub Delivery', localOffer: 'Extra ₹1,000 Exchange Bonus + Free Setup' },
  Panipat: { eta: '24-Hour Hub Dispatch', localOffer: 'Free HDMI Cable + Zero-Fee Installation' },
  Ambala: { eta: '24-Hour Hub Dispatch', localOffer: 'Priority Subsidy Verification Desk' },
  Hisar: { eta: '24-48 Hour Regional Dispatch', localOffer: 'Extra ₹1,200 Rural/Urban Exchange Bonus' },
  Rohtak: { eta: '24-Hour Hub Dispatch', localOffer: 'Free Extended Surge Protector + Installation' },
  Karnal: { eta: '24-Hour Hub Dispatch', localOffer: 'Free Soundbar Wall Bracket + Same-Day KYC' },
  Sonipat: { eta: 'Same-Day Express Hub Delivery', localOffer: 'Instant ₹750 Cashback on UPI Delivery' },
  Panchkula: { eta: '24-Hour Hub Dispatch', localOffer: 'VIP 4K Calibration & Wall Installation' },
  Kurukshetra: { eta: '24-48 Hour Regional Dispatch', localOffer: 'Free Wall-Mount + 48h Express Setup' },
  Sirsa: { eta: '48-Hour District Hub Delivery', localOffer: 'Extra ₹1,500 Old CRT/LED Exchange Bonus' },
  Bhiwani: { eta: '48-Hour District Hub Delivery', localOffer: 'Free Doorstep Document Pickup & Setup' },
  Yamunanagar: { eta: '24-48 Hour Regional Dispatch', localOffer: 'Free Surge Guard + Priority Installation' },
  Rewari: { eta: '24-Hour Hub Dispatch', localOffer: 'Extra ₹1,000 Exchange + Free Wall-Mount' },
  Jhajjar: { eta: '24-Hour Hub Dispatch', localOffer: 'Priority Subsidy Approval + Free Setup' },
  Kaithal: { eta: '24-48 Hour Regional Dispatch', localOffer: 'Extra ₹1,200 Exchange Bonus + Free Wall-Mount' }
};

const HARYANA_DISTRICTS = Object.keys(HARYANA_DISTRICT_OFFERS);

type PublicRoute =
  | 'home'
  | 'offers'
  | 'products'
  | 'eligibility'
  | 'apply'
  | 'documents'
  | 'track'
  | 'dashboard'
  | 'contact'
  | 'privacy'
  | 'terms';

interface ApplyNavigationOptions {
  model?: string;
  offer?: string;
  subsidyPercent?: number;
  subsidyMonths?: number;
  exchangeIncluded?: string;
  tvPrice?: number;
  state?: string;
  district?: string;
}

const DEFAULT_SITE_CONFIG = {
  brandName: 'Sainex LED TV',
  brandSub: 'Manufacturing Point • Pune, Maharashtra',
  topBannerEnabled: true,
  topBannerText: 'SAINEX LED TV MANUFACTURING POINT (PUNE, MAHARASHTRA): Up to 50% – 80% Subsidy (8 to 12 Months Monthly Plan) + Up to 45% Discount & ₹15,000 Exchange Bonus across 108+ LED TVs (24" to 85")!',
  heroBadge: 'Sainex LED TV Manufacturing Point • Pune, Maharashtra',
  heroTitle: 'Up to 80% Subsidy & Mega Discounts on 108+ LED TVs',
  heroSubtitle: 'Direct from Sainex LED TV Manufacturing Point, Pune, Maharashtra — Claim 50% to 80% monthly subsidy over 8 to 12 months, plus instant cashback, exchange bonuses up to ₹15,000 & factory-direct discounts (24" to 85").',
  heroPrimaryBtn: 'Explore 50%-80% Subsidy Offers',
  heroSecondaryBtn: 'Browse All 108 LED TVs',
  heroImageUrl: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=800&q=80',
  heroCardBadge: '50% - 80% SUBSIDY (8-12 MO)',
  heroCardTitle: 'Sainex Factory-Direct + Monthly Subsidy',
  heroCardFooter: 'Pune, Maharashtra • 108+ Models Across 24" to 85"',
  showTopOfferStrip: true,
  showQuickCards: true,
  showFeaturedProducts: true,
  showEligibilityBanner: true,
  showHowItWorks: true,
  howItWorksSteps: [
    { step: '01', title: 'Pick TV & Subsidy (50%-80%)', desc: 'Choose from 108+ Sainex LED TVs (24" to 85") and pick your 50% to 80% subsidy benefit.' },
    { step: '02', title: 'Select 8 to 12 Month Plan', desc: 'Pick your convenient monthly subsidy payout schedule from 8 to 12 months.' },
    { step: '03', title: 'Apply & Upload Invoice', desc: 'Submit your details, exchange/discount option, and attach invoice & ID proof.' },
    { step: '04', title: 'Get Monthly Subsidy Credit', desc: 'Track status live and receive your approved monthly benefit & cashback.' }
  ],
  contactPhone: '1800-123-4567',
  contactEmail: 'support@sainexledtv.in',
  contactAddress: 'Sainex LED TV Manufacturing Point, Pune, Maharashtra - 411001',
  footerDescription: 'Sainex LED TV Manufacturing Point, Pune, Maharashtra — Complete factory-direct portal featuring 108+ LED, QLED, Mini-LED & OLED models (24" to 85") with 50%–80% monthly subsidy plans (8–12 months), exchange bonuses & instant discounts.',
  navLabels: {
    home: 'Home',
    offers: 'Subsidy & Offers',
    products: 'All 108 TVs',
    eligibility: 'Subsidy Calculator',
    apply: 'Apply Now',
    track: 'Track',
    contact: 'Contact'
  },
  navVisibility: {
    home: true,
    offers: true,
    products: true,
    eligibility: true,
    apply: true,
    track: true,
    contact: true
  }
};

function isAdminLocation(): boolean {
  const path = window.location.pathname.toLowerCase();
  return path === '/admin' || path === '/admin/';
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(isAdminLocation);
  const [currentRoute, setCurrentRoute] = useState<PublicRoute>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('ref') ? 'apply' : 'home';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiChatOpenTrigger, setAiChatOpenTrigger] = useState(0);
  const [activeApplicantId, setActiveApplicantId] = useState<string>('');
  const [incomingReferralCode, setIncomingReferralCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('ref') || '').trim().toUpperCase();
  });

  const [applyPrefill, setApplyPrefill] = useState<ApplyNavigationOptions>({});
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [customerSession, setCustomerSession] = useState<{
    token: string;
    user: { id: string; email: string; fullName?: string };
  } | null>(null);

  const [siteConfig, setSiteConfig] = useState<any>(DEFAULT_SITE_CONFIG);
  const [offers, setOffers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [publicStats, setPublicStats] = useState({
    totalApplications: 0,
    approvedApplications: 0,
    totalProducts: 108,
    totalOffers: 36
  });

  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(isAdminLocation());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await syncFirebaseUserProfile(user);
          const idToken = await user.getIdToken();
          setCustomerSession({
            token: idToken,
            user: {
              id: user.uid,
              email: user.email || '',
              fullName: user.displayName || user.email?.split('@')[0] || 'Sainex Customer',
            },
          });
        } catch (err) {
          console.error('Firebase user sync warning:', err);
        }
      } else {
        setCustomerSession(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    fetch('/api/public-summary')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        if (data.siteConfig) setSiteConfig(data.siteConfig);
        if (Array.isArray(data.offers)) setOffers(data.offers);
        if (Array.isArray(data.products)) setProducts(data.products);
        if (data.publicStats) setPublicStats(data.publicStats);
      })
      .catch(() => {});
  }, []);

  const navigateTo = (route: PublicRoute, options?: ApplyNavigationOptions) => {
    if (options) {
      setApplyPrefill(options);
    }
    setCurrentRoute(route);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAdminPortal = () => {
    window.history.pushState({}, '', '/admin');
    setIsAdminRoute(true);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Private Owner-Only Admin Portal (opened from the footer button or the /admin address)
  if (isAdminRoute) {
    return (
      <AdminPortal
        onExitToPublic={() => {
          window.history.pushState({}, '', '/');
          setIsAdminRoute(false);
          setCurrentRoute('home');
        }}
        onSiteConfigUpdated={(updated) => setSiteConfig(updated)}
        onCatalogUpdated={(nextOffers, nextProducts) => {
          setOffers(nextOffers);
          setProducts(nextProducts);
        }}
      />
    );
  }

  const rawNavItems: Array<{ key: PublicRoute; label: string; visible: boolean }> = [
    { key: 'home', label: siteConfig.navLabels?.home || 'Home', visible: siteConfig.navVisibility?.home !== false },
    { key: 'offers', label: siteConfig.navLabels?.offers || 'Subsidy & Offers', visible: siteConfig.navVisibility?.offers !== false },
    { key: 'products', label: siteConfig.navLabels?.products || 'All 108 TVs', visible: siteConfig.navVisibility?.products !== false },
    { key: 'eligibility', label: siteConfig.navLabels?.eligibility || 'Subsidy Calculator', visible: siteConfig.navVisibility?.eligibility !== false },
    { key: 'apply', label: siteConfig.navLabels?.apply || 'Apply Now', visible: siteConfig.navVisibility?.apply !== false },
    { key: 'documents', label: 'Documents Required', visible: true },
    { key: 'track', label: siteConfig.navLabels?.track || 'Track', visible: siteConfig.navVisibility?.track !== false },
    { key: 'dashboard', label: 'User Dashboard', visible: true },
    { key: 'contact', label: siteConfig.navLabels?.contact || 'Contact', visible: siteConfig.navVisibility?.contact !== false },
  ];
  const navItems = rawNavItems.filter(item => item.visible);

  return (
    <div className="min-h-screen bg-[#F7F5FB] text-[#171923] font-sans flex flex-col selection:bg-[#6EE7B7] selection:text-white">
      {/* Top Promotional Banner */}
      {siteConfig.topBannerEnabled && (
        <div className="bg-gradient-to-r from-[#171923] via-[#30224A] to-[#171923] text-white text-xs sm:text-sm py-2.5 px-4 text-center font-bold border-b border-blue-800/60">
          <span>{siteConfig.topBannerText}</span>
        </div>
      )}

      {/* Public Navigation Header (No Customer Login & No Public Admin Link) */}
      <header className="bg-white sticky top-0 z-50 shadow-sm border-b border-blue-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Logo */}
            <div className="flex items-center space-x-3 cursor-pointer" onClick={() => navigateTo('home')}>
              <img
                src="/src/assets/images/sainex_brand_logo_1795849074666.jpg"
                alt="Sainex LED TV Manufacturing Point Logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-xl object-cover shadow-md border border-blue-200 shrink-0"
              />
              <div>
                <span className="text-xl font-black tracking-tight text-[#171923]">{siteConfig.brandName}</span>
                <span className="block text-xs font-semibold text-[#7C3AED] tracking-wider uppercase">{siteConfig.brandSub}</span>
              </div>
            </div>

            {/* Desktop Navigation Links */}
            <nav className="hidden min-[1340px]:flex items-center space-x-6 text-sm font-semibold text-slate-700">
              {navItems.map(item => (
                <button
                  key={item.key}
                  onClick={() => navigateTo(item.key)}
                  className={`hover:text-[#7C3AED] transition whitespace-nowrap ${currentRoute === item.key ? 'text-[#7C3AED] border-b-2 border-[#7C3AED] pb-1 font-bold' : ''}`}>
                  {item.label}
                </button>
              ))}
            </nav>

            {/* Primary CTA Button */}
            <div className="hidden md:flex items-center space-x-3">
              <button
                onClick={() => navigateTo('apply')}
                className="bg-gradient-to-r from-[#7C3AED] to-[#6EE7B7] text-white px-5 py-2.5 rounded-xl font-bold shadow-md hover:shadow-lg transition flex items-center space-x-2 text-sm">
                <span>Claim 80% Subsidy</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Mobile menu button */}
            <div className="min-[1340px]:hidden flex items-center space-x-2">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-xl text-slate-700 hover:bg-slate-100">
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        {mobileMenuOpen && (
          <div className="min-[1340px]:hidden bg-white border-b border-slate-200 px-4 pt-2 pb-6 space-y-3 shadow-xl">
            {navItems.map(item => (
              <button
                key={item.key}
                onClick={() => navigateTo(item.key)}
                className={`block w-full text-left py-2 font-semibold ${currentRoute === item.key ? 'text-[#7C3AED]' : 'text-slate-700 hover:text-[#7C3AED]'}`}>
                {item.label}
              </button>
            ))}
            <button
              onClick={() => navigateTo('apply')}
              className="w-full bg-[#7C3AED] text-white font-bold py-3 rounded-xl shadow mt-2">
              Claim 50%–80% Subsidy Now
            </button>
          </div>
        )}
      </header>

      {/* Main Content Body */}
      <main className="flex-grow">
        {currentRoute === 'home' && <HomePage navigateTo={navigateTo} stats={publicStats} products={products} offers={offers} siteConfig={siteConfig} />}
        {currentRoute === 'offers' && <OffersPage navigateTo={navigateTo} offers={offers} />}
        {currentRoute === 'products' && <ProductsPage navigateTo={navigateTo} products={products} />}
        {currentRoute === 'eligibility' && <EligibilityPage navigateTo={navigateTo} products={products} />}
        {currentRoute === 'apply' && (
          <ApplyPage
            navigateTo={navigateTo}
            products={products}
            offers={offers}
            prefill={applyPrefill}
            initialReferralCode={incomingReferralCode}
            customerUser={customerSession?.user}
            firebaseUser={firebaseUser}
            onApplicationCreated={(createdApp) => {
              if (createdApp?.id) {
                setActiveApplicantId(createdApp.id);
              }
              setIncomingReferralCode('');
              setPublicStats(prev => ({
                ...prev,
                totalApplications: prev.totalApplications + 1
              }));
            }}
          />
        )}
        {currentRoute === 'documents' && <DocumentsPage navigateTo={navigateTo} firebaseUser={firebaseUser} />}
        {currentRoute === 'track' && (
          <TrackPage
            initialTrackId={activeApplicantId}
            navigateTo={navigateTo}
            customerSession={customerSession}
            onOpenDashboard={(appId) => {
              setActiveApplicantId(appId);
              navigateTo('dashboard');
            }}
          />
        )}
        {currentRoute === 'dashboard' && (
          <UserDashboardPage
            initialQuery={activeApplicantId}
            navigateTo={navigateTo}
            onProfileLoaded={(id) => setActiveApplicantId(id)}
            customerSession={customerSession}
            firebaseUser={firebaseUser}
            authReady={authReady}
            onCustomerAuthSuccess={(session) => setCustomerSession(session)}
            onCustomerLogout={() => {
              setCustomerSession(null);
              setActiveApplicantId('');
            }}
          />
        )}
        {currentRoute === 'contact' && (
          <ContactPage
            siteConfig={siteConfig}
            firebaseUser={firebaseUser}
            onOpenLiveChat={() => setAiChatOpenTrigger(prev => prev + 1)}
          />
        )}
        {currentRoute === 'privacy' && <PrivacyPage siteConfig={siteConfig} />}
        {currentRoute === 'terms' && <TermsPage siteConfig={siteConfig} />}
      </main>

      {/* Footer */}
      <footer className="bg-[#171923] text-white pt-16 pb-12 border-t border-blue-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 mb-12">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center space-x-3">
                <img
                  src="/src/assets/images/sainex_brand_logo_1795849074666.jpg"
                  alt="Sainex LED TV Logo"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-cyan-400/50 shadow"
                />
                <span className="text-xl font-bold">{siteConfig.brandName} {siteConfig.brandSub}</span>
              </div>
              <p className="text-slate-300 text-sm leading-relaxed max-w-sm">
                {siteConfig.footerDescription}
              </p>
              <div className="text-xs text-slate-400">
                © 2026 {siteConfig.brandName} {siteConfig.brandSub}, All Rights Reserved.
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#6EE7B7] mb-4">Quick Links</h3>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li><button onClick={() => navigateTo('home')} className="hover:text-white transition">Home</button></li>
                <li><button onClick={() => navigateTo('offers')} className="hover:text-white transition">50%–80% Subsidy & Offers</button></li>
                <li><button onClick={() => navigateTo('products')} className="hover:text-white transition">All {products.length || 108} LED TVs (24"–85")</button></li>
                <li><button onClick={() => navigateTo('eligibility')} className="hover:text-white transition">Monthly Subsidy Calculator</button></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#6EE7B7] mb-4">Services & Support</h3>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li><button onClick={() => navigateTo('apply')} className="hover:text-white transition">Apply for Monthly Subsidy</button></li>
                <li><button onClick={() => navigateTo('documents')} className="hover:text-white transition">Upload Documents</button></li>
                <li><button onClick={() => navigateTo('track')} className="hover:text-white transition">Track Application</button></li>
                <li><button onClick={() => navigateTo('dashboard')} className="hover:text-white transition">User Dashboard & Refer a Friend</button></li>
                <li><button onClick={() => navigateTo('contact')} className="hover:text-white transition">Contact Helpline</button></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#6EE7B7] mb-4">Legal & Privacy</h3>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li><button onClick={() => navigateTo('privacy')} className="hover:text-white transition">Privacy Policy</button></li>
                <li><button onClick={() => navigateTo('terms')} className="hover:text-white transition">Terms & Conditions</button></li>
                <li><button onClick={() => navigateTo('terms')} className="hover:text-white transition">Monthly Payout Policy</button></li>
                <li>
                  <a href={`tel:${siteConfig.contactPhone}`} className="text-slate-300 hover:text-white block text-xs mt-2 font-semibold">
                    Helpline: {siteConfig.contactPhone}
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-blue-900/60 pt-8 flex flex-col md:flex-row items-center justify-between text-xs text-slate-400">
            <p>{siteConfig.brandName} {siteConfig.brandSub} | Pune, Maharashtra</p>
            <div className="flex space-x-6 mt-4 md:mt-0 md:pr-20">
              <button onClick={() => navigateTo('privacy')} className="hover:text-white">Privacy Policy</button>
              <button onClick={() => navigateTo('terms')} className="hover:text-white">Terms of Use</button>
              <button onClick={() => navigateTo('contact')} className="hover:text-white">Support</button>
              <button onClick={openAdminPortal} className="hover:text-white">Sitemap</button>
            </div>
          </div>

          {/* Keeps the last footer row clear of the floating WhatsApp / assistant buttons on phones */}
          <div className="h-24 md:h-0" aria-hidden="true" />
        </div>
      </footer>

      {/* Animated Bottom-Right AI Assistant Chatbot */}
      <AiAssistantWidget
        brandName={siteConfig.brandName}
        currentRoute={currentRoute}
        onNavigate={(r) => navigateTo(r)}
        openTrigger={aiChatOpenTrigger}
      />
    </div>
  );
}

// ----------------------------------------------------------------------
// HOME PAGE COMPONENT
// ----------------------------------------------------------------------
function HomePage({
  navigateTo,
  stats,
  products,
  offers,
  siteConfig
}: {
  navigateTo: (r: PublicRoute, opts?: ApplyNavigationOptions) => void;
  stats: any;
  products: any[];
  offers: any[];
  siteConfig: any;
}) {
  const [selectedSize, setSelectedSize] = useState('All');
  const [selectedOfferFilter, setSelectedOfferFilter] = useState('All');
  const [planMonths, setPlanMonths] = useState<number>(12);
  const [page, setPage] = useState(1);
  const pageSize = 9;

  const filteredProducts = products.filter(p => {
    const matchSize = selectedSize === 'All' || p.size === selectedSize;
    const matchOffer = selectedOfferFilter === 'All' || p.offerType === selectedOfferFilter;
    return matchSize && matchOffer;
  });

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const displayedProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-r from-[#171923] via-[#7C3AED] to-[#6EE7B7] text-white overflow-hidden py-16 lg:py-24">
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center space-x-2 bg-white/10 backdrop-blur-md px-4 py-2 rounded-full border border-white/20 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Sparkles className="w-4 h-4 text-emerald-300 animate-pulse" />
                <span>{siteConfig.heroBadge}</span>
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-tight">
                {siteConfig.heroTitle}
              </h1>
              <p className="text-base sm:text-lg text-slate-100 max-w-xl leading-relaxed">
                {siteConfig.heroSubtitle}
              </p>
              <div className="flex flex-wrap gap-4 pt-2">
                <button
                  onClick={() => navigateTo('offers')}
                  className="bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black px-7 py-4 rounded-2xl shadow-xl hover:scale-105 transition flex items-center space-x-3 text-base sm:text-lg">
                  <span>{siteConfig.heroPrimaryBtn}</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
                <button
                  onClick={() => navigateTo('products')}
                  className="bg-white/15 hover:bg-white/25 text-white border border-white/30 backdrop-blur-md font-extrabold px-7 py-4 rounded-2xl shadow-lg transition flex items-center space-x-3 text-base sm:text-lg">
                  <span>{siteConfig.heroSecondaryBtn}</span>
                  <Tv className="w-5 h-5 text-cyan-300" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-8 border-t border-white/15">
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-emerald-300">50%–80%</div>
                  <div className="text-xs text-slate-200 font-medium">Up To Monthly Subsidy</div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-cyan-300">8–12 Mo</div>
                  <div className="text-xs text-slate-200 font-medium">Flexible Payout Plans</div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-emerald-300">{products.length || 108}+ TVs</div>
                  <div className="text-xs text-slate-200 font-medium">All Sizes (24" to 85")</div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-pink-300">₹15,000</div>
                  <div className="text-xs text-slate-200 font-medium">Max Exchange Bonus</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-lg">
                <div className="absolute -inset-1 bg-gradient-to-r from-amber-400 to-cyan-400 rounded-3xl blur-xl opacity-30 animate-pulse"></div>
                <div className="relative bg-white/10 backdrop-blur-xl border border-white/25 p-4 rounded-3xl shadow-2xl">
                  <img
                    src={siteConfig.heroImageUrl}
                    alt="Smart LED TV"
                    className="rounded-2xl shadow-lg w-full object-cover h-72 sm:h-80"
                  />
                  <div className="absolute top-8 right-8 bg-emerald-300 text-[#171923] font-black px-4 py-2 rounded-2xl shadow-xl text-xs sm:text-sm border-2 border-white">
                    {siteConfig.heroCardBadge}
                  </div>
                  <div className="absolute top-8 left-8 bg-emerald-500 text-white font-black px-3 py-1.5 rounded-xl shadow-lg text-xs border border-white/50">
                    +₹15,000 EXCHANGE
                  </div>
                  <div className="mt-4 p-4 bg-white/95 text-[#171923] rounded-2xl shadow">
                    <div className="flex items-center space-x-2 text-xs font-bold text-[#7C3AED] uppercase">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>{siteConfig.heroCardTitle}</span>
                    </div>
                    <div className="text-sm font-bold mt-1">{siteConfig.heroCardFooter}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Prominent Top Offer, Discount, Exchange & 50%-80% Monthly Subsidy Highlight Strip (Front & Top) */}
      {siteConfig.showTopOfferStrip !== false && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 relative z-30">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div
              onClick={() => navigateTo('apply', { subsidyPercent: 80, subsidyMonths: 12 })}
              className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-6 rounded-3xl shadow-xl border border-emerald-400/30 cursor-pointer hover:-translate-y-1 transition group">
              <div className="flex items-center justify-between">
                <span className="bg-white/20 px-2.5 py-1 rounded-lg text-[11px] font-black uppercase">Top Benefit</span>
                <Percent className="w-6 h-6 text-emerald-300 group-hover:scale-110 transition" />
              </div>
              <h3 className="text-xl font-black mt-3">50% – 80% Subsidy</h3>
              <p className="text-emerald-100 text-xs mt-1">Credited monthly over 8 to 12 months directly on eligible LED TVs.</p>
              <div className="mt-4 text-xs font-black text-emerald-300 flex items-center space-x-1">
                <span>Claim 80% Subsidy</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>

            <div
              onClick={() => navigateTo('eligibility')}
              className="bg-gradient-to-br from-[#7C3AED] to-blue-700 text-white p-6 rounded-3xl shadow-xl border border-blue-400/30 cursor-pointer hover:-translate-y-1 transition group">
              <div className="flex items-center justify-between">
                <span className="bg-white/20 px-2.5 py-1 rounded-lg text-[11px] font-black uppercase">Monthly Plan</span>
                <Calendar className="w-6 h-6 text-cyan-300 group-hover:scale-110 transition" />
              </div>
              <h3 className="text-xl font-black mt-3">8 to 12 Month Payouts</h3>
              <p className="text-blue-100 text-xs mt-1">Choose 8, 9, 10, 11, or 12 months and calculate exact ₹/month credit.</p>
              <div className="mt-4 text-xs font-black text-cyan-200 flex items-center space-x-1">
                <span>Calculate Monthly Credit</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>

            <div
              onClick={() => navigateTo('offers')}
              className="bg-gradient-to-br from-amber-500 to-orange-600 text-white p-6 rounded-3xl shadow-xl border border-amber-300/30 cursor-pointer hover:-translate-y-1 transition group">
              <div className="flex items-center justify-between">
                <span className="bg-white/20 px-2.5 py-1 rounded-lg text-[11px] font-black uppercase">Exchange Deal</span>
                <Repeat className="w-6 h-6 text-white group-hover:scale-110 transition" />
              </div>
              <h3 className="text-xl font-black mt-3">Up to ₹15,000 Exchange</h3>
              <p className="text-amber-50 text-xs mt-1">Trade any old CRT, LCD, or LED TV + stack up to 45% festive discount.</p>
              <div className="mt-4 text-xs font-black text-white flex items-center space-x-1">
                <span>View {offers.length || 36}+ Offers</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>

            <div
              onClick={() => navigateTo('products')}
              className="bg-gradient-to-br from-[#171923] to-slate-900 text-white p-6 rounded-3xl shadow-xl border border-slate-700 cursor-pointer hover:-translate-y-1 transition group">
              <div className="flex items-center justify-between">
                <span className="bg-cyan-500/20 text-cyan-300 px-2.5 py-1 rounded-lg text-[11px] font-black uppercase">Mega Catalog</span>
                <Gift className="w-6 h-6 text-cyan-400 group-hover:scale-110 transition" />
              </div>
              <h3 className="text-xl font-black mt-3">{products.length || 108} LED TVs + Cashback</h3>
              <p className="text-slate-300 text-xs mt-1">All inches (24" to 85") with up to ₹10,000 instant cashback & free wall mount.</p>
              <div className="mt-4 text-xs font-black text-cyan-300 flex items-center space-x-1">
                <span>Browse All {products.length || 108} TVs</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Quick Access Dual Cards */}
      {siteConfig.showQuickCards && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div
              onClick={() => navigateTo('offers')}
              className="bg-white p-8 rounded-3xl shadow-xl border border-blue-100 hover:border-[#7C3AED] transition group cursor-pointer flex items-center space-x-6">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 text-[#7C3AED] flex items-center justify-center group-hover:scale-110 transition shrink-0">
                <Tag className="w-8 h-8" />
              </div>
              <div className="flex-grow">
                <div className="text-xs font-bold text-[#7C3AED] uppercase tracking-wider">50%–80% Subsidy + Discounts</div>
                <h2 className="text-2xl font-black text-[#171923] mt-1">Offers, Cashback & Exchange Deals</h2>
                <p className="text-slate-600 text-sm mt-1">Explore {offers.length || 36}+ deals with 8–12 month subsidy payouts, UPI cashback & old TV exchange.</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 text-[#7C3AED] flex items-center justify-center group-hover:bg-[#7C3AED] group-hover:text-white transition">
                <ChevronRight className="w-5 h-5" />
              </div>
            </div>

            <div
              onClick={() => navigateTo('products')}
              className="bg-white p-8 rounded-3xl shadow-xl border border-blue-100 hover:border-[#6EE7B7] transition group cursor-pointer flex items-center space-x-6">
              <div className="w-16 h-16 rounded-2xl bg-cyan-50 text-[#6EE7B7] flex items-center justify-center group-hover:scale-110 transition shrink-0">
                <Tv className="w-8 h-8" />
              </div>
              <div className="flex-grow">
                <div className="text-xs font-bold text-[#6EE7B7] uppercase tracking-wider">Complete {products.length || 108} TV Collection</div>
                <h2 className="text-2xl font-black text-[#171923] mt-1">All Inches LED, QLED & OLED TVs</h2>
                <p className="text-slate-600 text-sm mt-1">Browse 108+ models across 24", 32", 40", 43", 50", 55", 65", 75" & 85" screen sizes.</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-cyan-50 text-[#6EE7B7] flex items-center justify-center group-hover:bg-[#6EE7B7] group-hover:text-white transition">
                <ChevronRight className="w-5 h-5" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Featured 108+ LED TV Models with Interactive 8-12 Month Subsidy Preview */}
      {siteConfig.showFeaturedProducts && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">
                {products.length || 108} LED TVs • 50%–80% Monthly Subsidy + Exchange + Cashback
              </span>
              <h2 className="text-3xl font-black text-[#171923] mt-1">All Inch LED TV Models & Monthly Subsidy Plans</h2>
            </div>

            {/* Monthly Duration Preview Selector (8 to 12 Months) */}
            <div className="bg-white border border-blue-200 rounded-2xl p-2 flex flex-wrap items-center gap-1.5 shadow-sm">
              <span className="text-xs font-bold text-slate-500 px-2 flex items-center space-x-1">
                <Calendar className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>Subsidy Plan:</span>
              </span>
              {MONTHLY_PLAN_OPTIONS.map(m => (
                <button
                  key={m}
                  onClick={() => setPlanMonths(m)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${planMonths === m ? 'bg-[#7C3AED] text-white shadow' : 'text-slate-600 hover:bg-blue-50'}`}>
                  {m} Mo
                </button>
              ))}
            </div>
          </div>

          {/* Screen Size Filter Pills + Offer Type Pills */}
          <div className="space-y-3 mb-8">
            <div className="flex flex-wrap gap-2">
              {ALL_TV_SIZES.map((size) => (
                <button
                  key={size}
                  onClick={() => { setSelectedSize(size); setPage(1); }}
                  className={`px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition ${selectedSize === size ? 'bg-[#7C3AED] text-white shadow-md' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'}`}>
                  {size}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {['All', 'Up to 80% Subsidy', 'Exchange Offer', 'Instant Cashback', 'Mega Discount', 'Special Combo'].map(offerCat => (
                  <button
                    key={offerCat}
                    onClick={() => { setSelectedOfferFilter(offerCat); setPage(1); }}
                    className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition ${selectedOfferFilter === offerCat ? 'bg-emerald-300 text-[#171923] shadow' : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}`}>
                    {offerCat}
                  </button>
                ))}
              </div>
              <button
                onClick={() => navigateTo('products')}
                className="text-[#7C3AED] hover:text-[#171923] font-bold text-sm flex items-center space-x-1.5">
                <span>Explore Full {products.length || 108} TVs Catalog</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {displayedProducts.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-blue-100 shadow-md space-y-4">
              <p className="text-slate-600 font-bold">No LED TV models matched the selected screen size and offer filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedSize('All');
                  setSelectedOfferFilter('All');
                  setPage(1);
                }}
                className="bg-[#7C3AED] hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition">
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {displayedProducts.map((item, idx) => {
                const subPct = Number(item.subsidyPercent || 70);
                const totalSub = Math.round(((item.price || 0) * subPct) / 100);
                const monthlyPayout = Math.round(totalSub / planMonths);

                return (
                  <div key={item.id || idx} className="bg-white rounded-3xl overflow-hidden shadow-lg border border-blue-50 hover:shadow-xl hover:border-blue-200 transition flex flex-col">
                    {/* Prominent Top Offer Banner inside Card */}
                    <div className="bg-gradient-to-r from-[#171923] to-[#7C3AED] text-white px-4 py-2 flex items-center justify-between text-[11px] font-black">
                      <span className="text-emerald-300">{subPct}% SUBSIDY • {planMonths} MO PLAN</span>
                      <span className="bg-white/15 px-2 py-0.5 rounded-md">{item.offerType || 'Special Deal'}</span>
                    </div>

                    <div className="relative h-48 bg-slate-100 overflow-hidden">
                      <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover hover:scale-105 transition duration-500" />
                      <span className="absolute top-3 right-3 bg-red-600 text-white text-xs font-black px-3 py-1.5 rounded-xl shadow">
                        {item.discount}
                      </span>
                      <span className="absolute top-3 left-3 bg-emerald-600 text-white text-xs font-black px-3 py-1.5 rounded-xl shadow">
                        ₹{monthlyPayout.toLocaleString()}/mo
                      </span>
                      <span className="absolute bottom-3 left-3 bg-[#171923]/90 backdrop-blur-md text-white text-xs font-bold px-3 py-1 rounded-lg">
                        {item.size}
                      </span>
                      {item.extraBadge && (
                        <span className="absolute bottom-3 right-3 bg-emerald-300 text-[#171923] text-[10px] font-black px-2.5 py-1 rounded-lg shadow">
                          {item.extraBadge}
                        </span>
                      )}
                    </div>

                    <div className="p-5 flex flex-col flex-grow justify-between space-y-4">
                      <div>
                        <h3 className="font-bold text-[#171923] text-base sm:text-lg line-clamp-2">{item.name}</h3>
                        <p className="text-xs text-slate-500 mt-1">{item.resolution}</p>

                        <div className="flex items-baseline space-x-2 mt-3">
                          <span className="text-2xl font-black text-[#7C3AED]">₹{item.price?.toLocaleString()}</span>
                          <span className="text-sm text-slate-400 line-through">₹{item.originalPrice?.toLocaleString()}</span>
                        </div>

                        <div className="mt-3 bg-emerald-50 border border-emerald-200 rounded-2xl p-3 space-y-1 text-xs">
                          <div className="flex justify-between font-bold text-emerald-900">
                            <span>{subPct}% Monthly Subsidy ({planMonths} mo):</span>
                            <span>₹{monthlyPayout.toLocaleString()}/mo</span>
                          </div>
                          <div className="flex justify-between text-emerald-700 font-semibold">
                            <span>Total Subsidy Credit:</span>
                            <span>₹{totalSub.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between text-amber-800 font-semibold pt-1 border-t border-emerald-200/70">
                            <span>Exchange: +₹{(item.exchangeBonus || 0).toLocaleString()}</span>
                            <span>Cashback: +₹{(item.cashback || 0).toLocaleString()}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => navigateTo('apply', {
                          model: item.name,
                          offer: `${item.size} ${item.brandSeries || ''} — ${subPct}% Subsidy`,
                          subsidyPercent: subPct,
                          subsidyMonths: planMonths,
                          tvPrice: item.price
                        })}
                        className="w-full bg-[#7C3AED] hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow transition flex items-center justify-center space-x-2 text-sm">
                        <span>Apply for {subPct}% Subsidy</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Controls */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-blue-100 shadow-sm">
            <span className="text-xs sm:text-sm font-bold text-slate-600">
              Showing {displayedProducts.length} of {filteredProducts.length} LED TVs (Page {currentPage} of {totalPages})
            </span>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold disabled:opacity-40 hover:bg-slate-50 flex items-center space-x-1">
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold disabled:opacity-40 hover:bg-slate-50 flex items-center space-x-1">
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigateTo('products')}
                className="px-4 py-2 rounded-xl bg-[#171923] text-white text-xs font-bold hover:bg-[#7C3AED] transition">
                View All {products.length} TVs
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Eligibility & Monthly Subsidy Calculator Banner */}
      {siteConfig.showEligibilityBanner && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="bg-gradient-to-r from-[#171923] to-[#7C3AED] text-white rounded-3xl p-8 lg:p-12 shadow-2xl relative overflow-hidden flex flex-col lg:flex-row items-center justify-between">
            <div className="absolute right-0 top-0 opacity-10 translate-x-12 -translate-y-12">
              <Calculator className="w-96 h-96" />
            </div>
            <div className="space-y-4 max-w-2xl relative z-10">
              <span className="bg-[#6EE7B7] text-white text-xs font-extrabold px-3 py-1.5 rounded-lg uppercase tracking-wider">
                50%–80% Monthly Subsidy Calculator
              </span>
              <h2 className="text-3xl lg:text-4xl font-black tracking-tight">Calculate Your 8 to 12 Month Subsidy Payout</h2>
              <p className="text-slate-200 text-sm lg:text-base leading-relaxed">
                Pick any TV from our 108+ catalog (24" to 85"), choose 50% to 80% subsidy, select 8 to 12 months duration, and add old TV exchange bonus in 30 seconds.
              </p>
            </div>
            <div className="mt-8 lg:mt-0 relative z-10">
              <button
                onClick={() => navigateTo('eligibility')}
                className="bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black px-8 py-4 rounded-2xl shadow-xl text-lg transition flex items-center space-x-3">
                <span>Open Subsidy Calculator</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* How It Works */}
      {siteConfig.showHowItWorks && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">Simple 4-Step Process</span>
            <h2 className="text-3xl font-black text-[#171923] mt-1">How 50%–80% Monthly Subsidy Works</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {(siteConfig.howItWorksSteps || []).map((item: any, idx: number) => (
              <div key={idx} className="bg-white p-8 rounded-3xl shadow-lg border border-blue-50 relative">
                <div className="text-5xl font-black text-[#6EE7B7]/20 absolute top-4 right-6">{item.step}</div>
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#7C3AED] font-black text-lg flex items-center justify-center mb-6">
                  {item.step}
                </div>
                <h3 className="text-lg font-bold text-[#171923] mb-2">{item.title}</h3>
                <p className="text-slate-600 text-sm">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Frequently Asked Questions (FAQ) Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">Common Questions & Answers</span>
          <h2 className="text-3xl font-black text-[#171923] mt-1">Frequently Asked Questions</h2>
          <p className="text-slate-600 text-sm mt-2">Everything you need to know about Sainex LED TV 50%–80% monthly subsidy plans, eligibility, and application steps.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {HOME_FAQS.map((faq, i) => (
            <div key={i} className="bg-white p-7 rounded-3xl shadow-lg border border-blue-50 space-y-2.5">
              <h3 className="font-black text-[#171923] text-base sm:text-lg flex items-start space-x-3">
                <span className="w-7 h-7 rounded-xl bg-blue-50 text-[#7C3AED] font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                  Q{i + 1}
                </span>
                <span>{faq.q}</span>
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed pl-10">
                {faq.a}
              </p>
            </div>
          ))}
        </div>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: HOME_FAQS.map(faq => ({
                '@type': 'Question',
                name: faq.q,
                acceptedAnswer: { '@type': 'Answer', text: faq.a }
              }))
            })
          }}
        />
      </section>
    </div>
  );
}

// ----------------------------------------------------------------------
// OFFERS & SUBSIDY DEALS PAGE (36+ Offers across 24" to 85")
// ----------------------------------------------------------------------
function OffersPage({ navigateTo, offers }: { navigateTo: (r: PublicRoute, opts?: ApplyNavigationOptions) => void; offers: any[] }) {
  const [filterType, setFilterType] = useState('All');
  const [filterSize, setFilterSize] = useState('All');
  const [previewMonths, setPreviewMonths] = useState<number>(12);

  const filteredOffers = offers.filter(o => {
    const matchesType = filterType === 'All' || o.type === filterType;
    const matchesSize = filterSize === 'All' || o.size === filterSize;
    return matchesType && matchesSize;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="bg-gradient-to-r from-[#171923] to-[#7C3AED] text-white p-8 lg:p-12 rounded-3xl shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-4">
          <span className="bg-emerald-300 text-[#171923] text-xs font-black px-3 py-1.5 rounded-lg uppercase tracking-wider">
            50% – 80% Subsidy + Discounts + Exchange
          </span>
          <h1 className="text-3xl lg:text-4xl font-black">All LED TV Offers & Monthly Subsidy Plans (24" to 85")</h1>
          <p className="text-slate-200 text-sm max-w-2xl">
            Compare {offers.length}+ verified deals featuring 50% to 80% monthly subsidy plans (8 to 12 months), exchange bonuses up to ₹15,000, and instant cashback.
          </p>
        </div>
        <div className="bg-white/10 backdrop-blur-md p-5 rounded-2xl border border-white/20 space-y-2 shrink-0">
          <span className="block text-xs font-bold uppercase text-cyan-200">Select Monthly Payout Preview:</span>
          <div className="flex space-x-1.5">
            {MONTHLY_PLAN_OPTIONS.map(m => (
              <button
                key={m}
                onClick={() => setPreviewMonths(m)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${previewMonths === m ? 'bg-emerald-300 text-[#171923]' : 'bg-white/15 text-white hover:bg-white/25'}`}>
                {m} Mo
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap gap-3">
          {['All', '50%-80% Subsidy', 'Exchange Offer', 'Cashback', 'Special Discount'].map((type) => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`px-5 py-2.5 rounded-xl font-bold text-sm transition ${filterType === type ? 'bg-[#7C3AED] text-white shadow-md' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'}`}>
              {type}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {ALL_TV_SIZES.map((size) => (
            <button
              key={size}
              onClick={() => setFilterSize(size)}
              className={`px-4 py-2 rounded-xl font-bold text-xs transition ${filterSize === size ? 'bg-[#171923] text-white shadow' : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}`}>
              {size}
            </button>
          ))}
        </div>
      </div>

      {filteredOffers.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-blue-100 shadow-md space-y-4">
          <p className="text-slate-600 font-bold">No offers matched your selected category and screen size.</p>
          <button
            type="button"
            onClick={() => {
              setFilterType('All');
              setFilterSize('All');
            }}
            className="bg-[#7C3AED] hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition">
            Reset Offer Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredOffers.map((offer, idx) => {
            const subPct = Number(offer.subsidyPercent || 70);
            const totalSub = offer.totalSubsidy || Math.round(((offer.offerPrice || 0) * subPct) / 100);
            const monthlyAmt = Math.round(totalSub / previewMonths);

            return (
              <div key={offer.id || idx} className="bg-white rounded-3xl overflow-hidden shadow-lg border border-blue-50 flex flex-col justify-between">
                <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-5 py-2.5 flex items-center justify-between text-xs font-black">
                  <span>UP TO {subPct}% SUBSIDY</span>
                  <span>₹{monthlyAmt.toLocaleString()}/mo × {previewMonths} Mo</span>
                </div>

                <div className="p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <span className="bg-red-600 text-white text-xs font-black px-3 py-1 rounded-xl">
                        {offer.discountBadge || `${offer.discountPercentage}% OFF`}
                      </span>
                      {offer.size && (
                        <span className="bg-[#171923] text-white text-xs font-bold px-2.5 py-1 rounded-lg">
                          {offer.size}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">Valid till {offer.validUntil}</span>
                  </div>

                  <h3 className="text-xl font-black text-[#171923]">{offer.title}</h3>
                  <p className="text-xs font-bold text-[#7C3AED]">{offer.model}</p>
                  <p className="text-slate-600 text-sm leading-relaxed">{offer.description}</p>

                  <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-3 text-xs space-y-1">
                    <div className="flex justify-between font-bold text-[#171923]">
                      <span>Total Subsidy ({subPct}%):</span>
                      <span className="text-emerald-700">₹{totalSub.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 font-semibold">
                      <span>Exchange Bonus:</span>
                      <span>Up to ₹{(offer.exchangeBonus || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 font-semibold">
                      <span>Instant Cashback:</span>
                      <span>₹{(offer.cashback || 0).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-baseline space-x-2 pt-1">
                    <span className="text-2xl font-black text-[#7C3AED]">₹{offer.offerPrice?.toLocaleString()}</span>
                    <span className="text-sm text-slate-400 line-through">₹{offer.originalPrice?.toLocaleString()}</span>
                  </div>
                </div>

                <div className="p-6 pt-0">
                  <button
                    onClick={() => navigateTo('apply', {
                      model: offer.model,
                      offer: offer.title,
                      subsidyPercent: subPct,
                      subsidyMonths: previewMonths,
                      tvPrice: offer.offerPrice
                    })}
                    className="w-full bg-[#7C3AED] hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow transition flex items-center justify-center space-x-2">
                    <span>Book Offer & {subPct}% Subsidy</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// PRODUCTS CATALOG PAGE (ALL 108+ LED TVs WITH PAGINATION, SORT & FILTERS)
// ----------------------------------------------------------------------
function ProductsPage({ navigateTo, products }: { navigateTo: (r: PublicRoute, opts?: ApplyNavigationOptions) => void; products: any[] }) {
  const [selectedSize, setSelectedSize] = useState('All');
  const [selectedOfferType, setSelectedOfferType] = useState('All');
  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'subsidy_desc' | 'price_asc' | 'price_desc' | 'exchange_desc'>('default');
  const [planMonths, setPlanMonths] = useState<number>(12);
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const pageSize = 12;

  const filteredProducts = products
    .filter(p => {
      const matchesSize = selectedSize === 'All' || p.size === selectedSize;
      const matchesOffer = selectedOfferType === 'All' || p.offerType === selectedOfferType;
      const matchesDistrict =
        selectedDistrict === 'All' ||
        !Array.isArray(p.availableDistricts) ||
        p.availableDistricts.includes(selectedDistrict);
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch = !q
        || (p.name || '').toLowerCase().includes(q)
        || (p.resolution || '').toLowerCase().includes(q)
        || (p.size || '').toLowerCase().includes(q)
        || (p.sku || '').toLowerCase().includes(q)
        || (p.brandSeries || '').toLowerCase().includes(q);
      return matchesSize && matchesOffer && matchesDistrict && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'subsidy_desc') return (b.subsidyPercent || 0) - (a.subsidyPercent || 0);
      if (sortBy === 'price_asc') return (a.price || 0) - (b.price || 0);
      if (sortBy === 'price_desc') return (b.price || 0) - (a.price || 0);
      if (sortBy === 'exchange_desc') return (b.exchangeBonus || 0) - (a.exchangeBonus || 0);
      return 0;
    });

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleProducts = showAll
    ? filteredProducts
    : filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const activeDistrictInfo = selectedDistrict !== 'All' ? HARYANA_DISTRICT_OFFERS[selectedDistrict] : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white p-8 rounded-3xl shadow-md border border-blue-50 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">
            Complete {products.length} LED TV Collection (24" to 85")
          </span>
          <h1 className="text-3xl font-black text-[#171923] mt-1">All {products.length} LED TV Models & Monthly Subsidy</h1>
          <p className="text-slate-600 text-sm mt-1">
            Compare 50%–80% subsidy payouts (8–12 months), instant discounts up to 45%, cashback, and Haryana district hub offers.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
          <div className="relative flex-grow sm:w-72">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Search model, series, SKU, size..."
              value={searchTerm}
              onChange={e => { setSearchTerm(e.target.value); setPage(1); }}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-medium"
            />
          </div>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            className="px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-[#171923]">
            <option value="default">Sort: Featured</option>
            <option value="subsidy_desc">Highest Subsidy (80% First)</option>
            <option value="exchange_desc">Highest Exchange Bonus</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Filters & 8-12 Month Plan Switcher */}
      <div className="bg-white p-5 rounded-3xl border border-blue-100 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-2">
          {ALL_TV_SIZES.map((size) => {
            const count = size === 'All' ? products.length : products.filter(p => p.size === size).length;
            return (
              <button
                key={size}
                onClick={() => { setSelectedSize(size); setPage(1); }}
                className={`px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition ${selectedSize === size ? 'bg-[#7C3AED] text-white shadow-md' : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'}`}>
                {size} ({count})
              </button>
            );
          })}
        </div>

        {/* Haryana District Availability & Local Offer Filter */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <MapPin className="w-4 h-4 text-[#7C3AED]" />
              <span className="text-xs font-black uppercase tracking-wider text-[#171923]">
                Haryana District Availability & Local Hub Offers
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <select
                aria-label="Filter by Haryana District"
                value={selectedDistrict}
                onChange={e => { setSelectedDistrict(e.target.value); setPage(1); }}
                className="px-4 py-2 rounded-xl border border-blue-200 bg-blue-50/70 text-xs sm:text-sm font-bold text-[#171923] focus:outline-none focus:border-[#7C3AED]">
                <option value="All">All Haryana Districts ({products.length} Models)</option>
                {HARYANA_DISTRICTS.map(dist => {
                  const distCount = products.filter(p => !Array.isArray(p.availableDistricts) || p.availableDistricts.includes(dist)).length;
                  return (
                    <option key={dist} value={dist}>
                      {dist} ({distCount} Models In Stock)
                    </option>
                  );
                })}
              </select>
              {selectedDistrict !== 'All' && (
                <button
                  onClick={() => { setSelectedDistrict('All'); setPage(1); }}
                  className="text-xs font-bold text-red-600 hover:text-red-700 px-2.5 py-2 rounded-xl bg-red-50">
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => { setSelectedDistrict('All'); setPage(1); }}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs transition ${selectedDistrict === 'All' ? 'bg-[#171923] text-white shadow' : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'}`}>
              All Haryana
            </button>
            {HARYANA_DISTRICTS.map(dist => (
              <button
                key={dist}
                onClick={() => { setSelectedDistrict(dist); setPage(1); }}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition ${selectedDistrict === dist ? 'bg-[#7C3AED] text-white shadow' : 'bg-slate-50 text-slate-600 hover:bg-blue-50 border border-slate-200'}`}>
                {dist}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap gap-2">
            {['All', 'Up to 80% Subsidy', 'Exchange Offer', 'Instant Cashback', 'Mega Discount', 'Special Combo'].map(offerCat => (
              <button
                key={offerCat}
                onClick={() => { setSelectedOfferType(offerCat); setPage(1); }}
                className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition ${selectedOfferType === offerCat ? 'bg-emerald-300 text-[#171923] shadow' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}>
                {offerCat}
              </button>
            ))}
          </div>

          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-slate-500">Monthly Plan:</span>
            {MONTHLY_PLAN_OPTIONS.map(m => (
              <button
                key={m}
                onClick={() => setPlanMonths(m)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${planMonths === m ? 'bg-emerald-600 text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                {m} Mo
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Haryana District Hub Banner */}
      {selectedDistrict !== 'All' && activeDistrictInfo && (
        <div className="bg-gradient-to-r from-[#171923] via-[#7C3AED] to-[#6EE7B7] text-white p-6 rounded-3xl shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-emerald-300">
              <MapPin className="w-4 h-4" />
              <span>Haryana Hub Active • {selectedDistrict} District</span>
            </div>
            <h2 className="text-xl font-black">
              {filteredProducts.length} LED TVs Ready for Dispatch in {selectedDistrict}
            </h2>
            <p className="text-xs sm:text-sm text-cyan-100">
              <strong>Hub Delivery:</strong> {activeDistrictInfo.eta} &nbsp;•&nbsp; <strong>District Exclusive Offer:</strong> {activeDistrictInfo.localOffer}
            </p>
          </div>
          <span className="bg-white/15 border border-white/25 backdrop-blur px-4 py-2.5 rounded-2xl text-xs font-black shrink-0 self-start md:self-center">
            ✓ Verified Haryana Subsidy Coverage
          </span>
        </div>
      )}

      {/* Results Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm font-bold text-slate-600">
          Displaying {visibleProducts.length} of {filteredProducts.length} matching LED TVs
          {selectedDistrict !== 'All' ? ` available in ${selectedDistrict}, Haryana` : ''}
        </p>
        <button
          onClick={() => setShowAll(!showAll)}
          className="text-xs font-black px-4 py-2 rounded-xl bg-white border border-blue-200 text-[#7C3AED] hover:bg-blue-50 transition self-start">
          {showAll ? 'Switch to Paginated View (12 / page)' : `Show All ${filteredProducts.length} TVs on One Page`}
        </button>
      </div>

      {/* Product Grid */}
      {visibleProducts.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-blue-100 shadow-md space-y-4">
          <p className="text-slate-600 font-bold text-base">No LED TVs matched your current search or filter settings.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedSize('All');
              setSelectedOfferType('All');
              setSelectedDistrict('All');
              setSearchTerm('');
              setSortBy('default');
              setPage(1);
            }}
            className="bg-[#7C3AED] hover:bg-blue-700 text-white font-bold px-6 py-3 rounded-xl text-sm transition">
            Reset All Catalog Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {visibleProducts.map((prod, idx) => {
            const subPct = Number(prod.subsidyPercent || 70);
            const totalSub = Math.round(((prod.price || 0) * subPct) / 100);
            const monthlyAmt = Math.round(totalSub / planMonths);
            const hubMeta = selectedDistrict !== 'All'
              ? (prod.districtHubOffers?.[selectedDistrict] || {
                  ...(HARYANA_DISTRICT_OFFERS[selectedDistrict] || { eta: '24-48h Delivery', localOffer: 'Free Wall-Mount' }),
                  stockCount: 8
                })
              : null;

            return (
              <div key={prod.id || idx} className="bg-white rounded-3xl overflow-hidden shadow-lg border border-blue-50 flex flex-col">
                <div className="bg-gradient-to-r from-[#171923] to-[#7C3AED] text-white px-4 py-2 flex items-center justify-between text-xs font-black">
                  <span className="text-emerald-300">{subPct}% SUBSIDY • {planMonths} MO</span>
                  <span className="text-cyan-200">{prod.sku || prod.size}</span>
                </div>

                <div className="relative h-56 bg-slate-100 overflow-hidden">
                  <img src={prod.imageUrl} alt={prod.name} className="w-full h-full object-cover hover:scale-105 transition duration-500" />
                  <span className="absolute top-3 right-3 bg-red-600 text-white text-xs font-black px-3 py-1.5 rounded-xl">
                    {prod.discount}
                  </span>
                  <span className="absolute top-3 left-3 bg-emerald-600 text-white text-xs font-black px-3 py-1.5 rounded-xl shadow">
                    ₹{monthlyAmt.toLocaleString()}/mo
                  </span>
                  <span className="absolute bottom-3 left-3 bg-[#171923] text-white text-xs font-bold px-3 py-1 rounded-lg">
                    {prod.size}
                  </span>
                  {prod.extraBadge && (
                    <span className="absolute bottom-3 right-3 bg-emerald-300 text-[#171923] text-[10px] font-black px-2.5 py-1 rounded-lg shadow">
                      {prod.extraBadge}
                    </span>
                  )}
                </div>

                <div className="p-6 flex flex-col flex-grow justify-between space-y-5">
                  <div className="space-y-3">
                    <h3 className="text-lg font-black text-[#171923]">{prod.name}</h3>
                    <div className="space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center space-x-2"><Check className="w-4 h-4 text-[#7C3AED]" /><span>{prod.resolution}</span></div>
                      <div className="flex items-center space-x-2"><Check className="w-4 h-4 text-[#7C3AED]" /><span>{prod.sound}</span></div>
                      <div className="flex items-center space-x-2"><Check className="w-4 h-4 text-[#7C3AED]" /><span>{prod.warranty || prod.connectivity}</span></div>
                    </div>

                    {hubMeta ? (
                      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between font-black text-[#7C3AED]">
                          <span className="flex items-center space-x-1">
                            <MapPin className="w-3.5 h-3.5" />
                            <span>{selectedDistrict} Hub: In Stock ({hubMeta.stockCount} units)</span>
                          </span>
                        </div>
                        <p className="text-slate-700 font-semibold">{hubMeta.eta}</p>
                        <p className="text-emerald-700 font-bold">District Offer: {hubMeta.localOffer}</p>
                      </div>
                    ) : Array.isArray(prod.availableDistricts) && (
                      <div className="text-[11px] font-bold text-[#7C3AED] bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-1.5 flex items-center space-x-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>Available across {prod.availableDistricts.length} Haryana Districts</span>
                      </div>
                    )}

                    <div className="flex items-baseline space-x-3 pt-1">
                      <span className="text-3xl font-black text-[#7C3AED]">₹{prod.price?.toLocaleString()}</span>
                      <span className="text-sm text-slate-400 line-through">₹{prod.originalPrice?.toLocaleString()}</span>
                    </div>

                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-xs space-y-1">
                      <div className="flex justify-between font-bold text-emerald-900">
                        <span>{subPct}% Monthly Subsidy ({planMonths} mo):</span>
                        <span>₹{monthlyAmt.toLocaleString()}/month</span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Total Subsidy Benefit:</span>
                        <span>₹{totalSub.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-amber-800 font-semibold pt-1 border-t border-emerald-200/70">
                        <span>Exchange: +₹{(prod.exchangeBonus || 0).toLocaleString()}</span>
                        <span>Cashback: +₹{(prod.cashback || 0).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => navigateTo('apply', {
                      model: prod.name,
                      offer: `${prod.size} ${prod.brandSeries || ''} — ${subPct}% Monthly Subsidy`,
                      subsidyPercent: subPct,
                      subsidyMonths: planMonths,
                      tvPrice: prod.price,
                      state: selectedDistrict !== 'All' ? 'Haryana' : undefined,
                      district: selectedDistrict !== 'All' ? selectedDistrict : undefined
                    })}
                    className="w-full bg-[#7C3AED] hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl shadow transition flex items-center justify-center space-x-2">
                    <span>Apply ({subPct}% Subsidy • {planMonths} Mo)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Bar */}
      {!showAll && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold disabled:opacity-40 hover:bg-slate-50">
            Previous
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(pNum => (
            <button
              key={pNum}
              onClick={() => setPage(pNum)}
              className={`w-9 h-9 rounded-xl text-xs font-black transition ${currentPage === pNum ? 'bg-[#7C3AED] text-white shadow' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
              {pNum}
            </button>
          ))}
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold disabled:opacity-40 hover:bg-slate-50">
            Next
          </button>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// SUBSIDY CALCULATOR (50%-80%, 8-12 MONTHS) & ELIGIBILITY CHECKER PAGE
// ----------------------------------------------------------------------
function EligibilityPage({ navigateTo, products }: { navigateTo: (r: PublicRoute, opts?: ApplyNavigationOptions) => void; products: any[] }) {
  const [tvSize, setTvSize] = useState('43 Inch');
  const sizeModels = products.filter(p => p.size === tvSize);
  const [selectedModelName, setSelectedModelName] = useState('');
  const [subsidyPercent, setSubsidyPercent] = useState<number>(80);
  const [subsidyMonths, setSubsidyMonths] = useState<number>(12);
  const [includeExchange, setIncludeExchange] = useState<boolean>(true);
  const [district, setDistrict] = useState('Pune');
  const [result, setResult] = useState<any>(null);

  const activeModel =
    sizeModels.find(p => p.name === selectedModelName)
    || sizeModels[0]
    || products[0]
    || { name: 'Apex 43" 120Hz Gaming HDMI 2.1 Gaming TV', price: 22990, exchangeBonus: 5000, cashback: 2500 };

  const tvPrice = Number(activeModel.price || 22990);
  const totalSubsidy = Math.round((tvPrice * subsidyPercent) / 100);
  const monthlyPayout = Math.round(totalSubsidy / subsidyMonths);
  const exchangeBonus = includeExchange ? Number(activeModel.exchangeBonus || 4000) : 0;
  const cashback = Number(activeModel.cashback || 2000);
  const netCost = Math.max(0, tvPrice - totalSubsidy - exchangeBonus - cashback);

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    setResult({
      eligible: true,
      district,
      tvSize,
      model: activeModel.name,
      tvPrice,
      subsidyPercent,
      subsidyMonths,
      totalSubsidy,
      monthlyPayout,
      exchangeBonus,
      cashback,
      netCost
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="bg-white p-8 rounded-3xl shadow-md border border-blue-50">
        <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">50%–80% Monthly Subsidy Calculator (8 to 12 Months)</span>
        <h1 className="text-3xl font-black text-[#171923] mt-1">Check Eligibility & Calculate Monthly Subsidy</h1>
        <p className="text-slate-600 text-sm mt-1">
          Select any TV size (24" to 85"), pick 50% to 80% subsidy, choose an 8 to 12 month payout duration, and add old TV exchange bonus.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white p-8 rounded-3xl shadow-lg border border-blue-100">
          <form onSubmit={handleCheck} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">LED TV Screen Size</label>
                <select
                  value={tvSize}
                  onChange={e => {
                    setTvSize(e.target.value);
                    setSelectedModelName('');
                  }}
                  className="w-full p-3.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] font-semibold text-sm bg-slate-50">
                  {ALL_TV_SIZES.filter(s => s !== 'All').map(size => (
                    <option key={size} value={size}>{size} LED / QLED / OLED</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">District (Maharashtra)</label>
                <select
                  value={district}
                  onChange={e => setDistrict(e.target.value)}
                  className="w-full p-3.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] font-semibold text-sm bg-slate-50">
                  {MAHARASHTRA_DISTRICTS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">Select LED TV Model ({sizeModels.length} Models in {tvSize})</label>
              <select
                value={activeModel.name}
                onChange={e => setSelectedModelName(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] font-semibold text-sm bg-slate-50">
                {sizeModels.map(p => (
                  <option key={p.id} value={p.name}>
                    {p.name} — ₹{p.price?.toLocaleString()} (Up to {p.subsidyPercent}% Subsidy)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">Choose Subsidy Percentage (50% to 80%)</label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {SUBSIDY_PERCENT_OPTIONS.map(pct => (
                  <button
                    type="button"
                    key={pct}
                    onClick={() => setSubsidyPercent(pct)}
                    className={`py-2.5 rounded-xl text-xs font-black transition ${subsidyPercent === pct ? 'bg-[#7C3AED] text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">Select Monthly Payout Duration (8 to 12 Months)</label>
              <div className="grid grid-cols-5 gap-2">
                {MONTHLY_PLAN_OPTIONS.map(m => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setSubsidyMonths(m)}
                    className={`py-2.5 rounded-xl text-xs font-black transition ${subsidyMonths === m ? 'bg-emerald-600 text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                    {m} Months
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center space-x-3 bg-amber-50 border border-amber-200 rounded-2xl p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExchange}
                onChange={e => setIncludeExchange(e.target.checked)}
                className="w-5 h-5 accent-[#7C3AED]"
              />
              <span className="text-sm font-bold text-amber-950">
                Include Old TV Exchange Bonus (+₹{(activeModel.exchangeBonus || 4000).toLocaleString()})
              </span>
            </label>

            <button
              type="submit"
              className="w-full bg-[#7C3AED] hover:bg-blue-700 text-white font-black py-4 rounded-xl shadow-lg transition flex items-center justify-center space-x-2 text-lg">
              <span>Verify Eligibility & Monthly Payout</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-center">
          <div className={`p-8 rounded-3xl shadow-xl space-y-5 ${result ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white' : 'bg-gradient-to-br from-[#171923] to-[#7C3AED] text-white'}`}>
            <div className="flex items-center justify-between">
              <span className="bg-white/20 px-3 py-1 rounded-lg text-xs font-black uppercase">
                {result ? 'Eligible & Verified' : 'Live Subsidy Preview'}
              </span>
              <CheckCircle2 className="w-7 h-7 text-emerald-300" />
            </div>

            <div>
              <div className="text-xs text-white/80 font-semibold">Monthly Subsidy Payout ({subsidyMonths} Months)</div>
              <div className="text-4xl font-black text-emerald-300 mt-1">₹{monthlyPayout.toLocaleString()}/month</div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/20 text-sm">
              <div className="flex justify-between"><span>Selected Model:</span><span className="font-bold text-right max-w-[200px] truncate">{activeModel.name}</span></div>
              <div className="flex justify-between"><span>TV Offer Price:</span><span className="font-bold">₹{tvPrice.toLocaleString()}</span></div>
              <div className="flex justify-between"><span>Subsidy Rate:</span><span className="font-bold text-emerald-300">{subsidyPercent}% Up To Subsidy</span></div>
              <div className="flex justify-between"><span>Total Subsidy ({subsidyMonths} Mo):</span><span className="font-bold">₹{totalSubsidy.toLocaleString()}</span></div>
              <div className="flex justify-between"><span>Exchange + Cashback:</span><span className="font-bold">₹{(exchangeBonus + cashback).toLocaleString()}</span></div>
              <div className="flex justify-between pt-2 border-t border-white/20 text-base font-black">
                <span>Net Effective Cost:</span>
                <span className="text-emerald-200">₹{netCost.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-xs text-white/80"><span>District:</span><span>{district}, Maharashtra</span></div>
            </div>

            <button
              onClick={() => navigateTo('apply', {
                model: activeModel.name,
                offer: `${tvSize} — ${subsidyPercent}% Subsidy (${subsidyMonths} Mo Plan)`,
                subsidyPercent,
                subsidyMonths,
                exchangeIncluded: includeExchange ? `Yes (₹${exchangeBonus.toLocaleString()} Bonus)` : 'No',
                tvPrice,
                state: 'Maharashtra',
                district
              })}
              className="w-full bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black py-4 rounded-xl shadow transition text-center">
              Continue to Apply With This Plan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// APPLY FOR SUBSIDY / OFFER FORM PAGE (50%-80%, 8-12 MONTHS + INSTANT ADMIN STREAM)
// ----------------------------------------------------------------------
function ApplyPage({
  navigateTo,
  products,
  offers,
  prefill,
  initialReferralCode,
  customerUser,
  firebaseUser,
  onApplicationCreated
}: {
  navigateTo: (r: PublicRoute) => void;
  products: any[];
  offers: any[];
  prefill?: ApplyNavigationOptions;
  initialReferralCode?: string;
  customerUser?: { id: string; email: string; fullName?: string } | null;
  firebaseUser?: FirebaseUser | null;
  onApplicationCreated: (app: any) => void;
}) {
  const defaultModel = prefill?.model || (products[3]?.name || 'Apex 43" 120Hz Gaming HDMI 2.1 Gaming TV');
  const defaultOffer = prefill?.offer || (offers[0]?.title || '43 Inch Apex — UP TO 80% SUBSIDY');

  const [sizeFilter, setSizeFilter] = useState('All');
  const [formData, setFormData] = useState({
    fullName: customerUser?.fullName || '',
    mobile: '',
    email: customerUser?.email || '',
    address: '',
    state: prefill?.state || 'Maharashtra',
    district: prefill?.district || (prefill?.state === 'Haryana' ? 'Gurugram' : 'Pune'),
    pincode: '',
    applicationType: '50%-80% Monthly Subsidy',
    selectedItem: defaultOffer,
    tvModel: defaultModel,
    subsidyPercent: prefill?.subsidyPercent || 80,
    subsidyMonths: prefill?.subsidyMonths || 12,
    exchangeIncluded: prefill?.exchangeIncluded || 'Yes (Up to ₹15,000 Bonus)',
    purchaseDate: '',
    purchaseInvoiceDetails: 'INV-2026-' + Math.floor(1000 + Math.random() * 9000),
    referralCode: initialReferralCode || ''
  });

  const [attachedDocs, setAttachedDocs] = useState<Array<{ name: string; type: string; size: string; mimeType?: string; contentBase64?: string }>>([]);
  const [submittedApp, setSubmittedApp] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      fullName: prev.fullName || customerUser?.fullName || '',
      email: prev.email || customerUser?.email || '',
      state: prefill?.state || prev.state,
      district: prefill?.district || prev.district,
      tvModel: prefill?.model || (products.some(p => p.name === prev.tvModel) ? prev.tvModel : (products[3]?.name || prev.tvModel)),
      selectedItem: prefill?.offer || (offers.some(o => o.title === prev.selectedItem) ? prev.selectedItem : (offers[0]?.title || prev.selectedItem)),
      subsidyPercent: prefill?.subsidyPercent ?? prev.subsidyPercent,
      subsidyMonths: prefill?.subsidyMonths ?? prev.subsidyMonths,
      exchangeIncluded: prefill?.exchangeIncluded || prev.exchangeIncluded,
      referralCode: initialReferralCode || prev.referralCode
    }));
  }, [prefill, initialReferralCode, customerUser?.fullName, customerUser?.email, products, offers]);

  const filteredModels = sizeFilter === 'All'
    ? products
    : products.filter(p => p.size === sizeFilter);

  const matchedProduct = products.find(p => p.name === formData.tvModel);
  const activePrice = matchedProduct ? Number(matchedProduct.price) : (prefill?.tvPrice || 24990);
  const estimatedTotalSubsidy = Math.round((activePrice * Number(formData.subsidyPercent)) / 100);
  const estimatedMonthlySubsidy = Math.round(estimatedTotalSubsidy / Number(formData.subsidyMonths));

  const handleFileAttach = (docType: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Each file must be under 5MB.');
      return;
    }
    setErrorMsg('');
    const sizeKb = `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const reader = new FileReader();
    reader.onload = () => {
      const contentBase64 = typeof reader.result === 'string' ? reader.result : undefined;
      setAttachedDocs(prev => [
        ...prev.filter(d => d.type !== docType),
        { name: file.name, type: docType, size: sizeKb, mimeType: file.type, contentBase64 }
      ]);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseUser ? { Authorization: `Bearer ${await firebaseUser.getIdToken()}` } : {})
        },
        body: JSON.stringify({
          ...formData,
          tvPrice: activePrice,
          documents: attachedDocs
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit application.');
        return;
      }
      if (firebaseUser) {
        try {
          await syncFirebaseUserProfile(firebaseUser, {
            displayName: formData.fullName,
            district: formData.district,
            state: formData.state,
            mobile: formData.mobile,
            address: formData.address,
            pincode: formData.pincode,
          });
          await saveApplicationToFirestore(firebaseUser, data);
        } catch (fsErr) {
          console.error('Firestore application sync notice:', fsErr);
        }
      }
      setSubmittedApp(data);
      onApplicationCreated(data);
    } catch {
      setErrorMsg('Network error submitting application. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadReceipt = () => {
    if (!submittedApp) return;
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const htmlReceipt = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Sainex LED TV Subsidy Receipt - ${esc(submittedApp.id)}</title>
    <style>
      body { font-family: sans-serif; padding: 40px; color: #171923; background: #f8fafc; }
      .header { text-align: center; border-bottom: 2px solid #7C3AED; padding-bottom: 20px; margin-bottom: 30px; }
      .brand { font-size: 14px; font-weight: bold; color: #7C3AED; text-transform: uppercase; }
      .title { font-size: 24px; font-weight: 900; margin-top: 5px; }
      .receipt-card { background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; max-width: 600px; margin: 0 auto; }
      .row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
      .label { color: #64748b; font-weight: 600; }
      .value { font-weight: 700; color: #0f172a; text-align: right; }
      .footer { text-align: center; margin-top: 40px; font-size: 12px; color: #94a3b8; }
    </style>
  </head>
  <body>
    <div class="header">
      <div class="brand">Sainex LED TV Manufacturing Point • Pune, Maharashtra</div>
      <div class="title">Official Subsidy Application Receipt</div>
    </div>
    <div class="receipt-card">
      <div class="row"><span class="label">Application ID:</span><span class="value" style="color: #7C3AED;">${esc(submittedApp.id)}</span></div>
      <div class="row"><span class="label">Applicant Name:</span><span class="value">${esc(submittedApp.fullName)}</span></div>
      <div class="row"><span class="label">Mobile Number:</span><span class="value">${esc(submittedApp.mobile)}</span></div>
      <div class="row"><span class="label">Email Address:</span><span class="value">${esc(submittedApp.email)}</span></div>
      <div class="row"><span class="label">District & State:</span><span class="value">${esc(submittedApp.district)}, ${esc(submittedApp.state)} (PIN: ${esc(submittedApp.pincode)})</span></div>
      <div class="row"><span class="label">Selected LED TV Model:</span><span class="value">${esc(submittedApp.tvModel)}</span></div>
      <div class="row"><span class="label">Subsidy Plan:</span><span class="value">${esc(submittedApp.subsidyPercent)}% Subsidy (${esc(submittedApp.subsidyMonths)} Months Plan)</span></div>
      <div class="row"><span class="label">Monthly Subsidy Payout:</span><span class="value" style="color: #047857;">₹${(Number(submittedApp.monthlySubsidyAmount) || 0).toLocaleString()} / month</span></div>
      <div class="row"><span class="label">Total Subsidy Benefit:</span><span class="value" style="color: #7C3AED;">₹${(Number(submittedApp.totalSubsidyAmount) || 0).toLocaleString()}</span></div>
      <div class="row"><span class="label">Old TV Exchange:</span><span class="value">${esc(submittedApp.exchangeIncluded || 'No')}</span></div>
      <div class="row"><span class="label">Submission Status:</span><span class="value">${esc(getPublicStatus(submittedApp.status))}</span></div>
      <div class="row"><span class="label">Submission Date:</span><span class="value">${esc(submittedApp.date || new Date().toLocaleDateString('en-GB'))}</span></div>
    </div>
    <div class="footer">
      Sainex LED TV Manufacturing Point, Pune, Maharashtra • Official Verified Receipt<br>
      Generated on ${esc(new Date().toLocaleString())}
    </div>
  </body>
</html>`;
    const blob = new Blob([htmlReceipt], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Sainex-Receipt-${submittedApp.id}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  if (submittedApp) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-lg">
          <CheckCircle2 className="w-12 h-12" />
        </div>
        <h1 className="text-4xl font-black text-[#171923]">Application Submitted Successfully!</h1>
        <p className="text-slate-600">Your LED TV monthly subsidy application has been received and delivered instantly for verification.</p>

        <div className="bg-white p-8 rounded-3xl shadow-xl border border-blue-100 max-w-lg mx-auto text-left space-y-4">
          <div className="flex justify-between border-b pb-3">
            <span className="text-slate-500 font-semibold">Application ID:</span>
            <span className="font-black text-[#7C3AED] text-lg">{submittedApp.id}</span>
          </div>
          <div className="flex justify-between border-b pb-3">
            <span className="text-slate-500 font-semibold">Applicant Name:</span>
            <span className="font-bold text-[#171923]">{submittedApp.fullName}</span>
          </div>
          <div className="flex justify-between border-b pb-3">
            <span className="text-slate-500 font-semibold">Selected TV Model:</span>
            <span className="font-bold text-[#171923] text-right max-w-[230px]">{submittedApp.tvModel}</span>
          </div>
          <div className="flex justify-between border-b pb-3">
            <span className="text-slate-500 font-semibold">Subsidy Plan:</span>
            <span className="font-black text-emerald-700">
              {submittedApp.subsidyPercent}% • {submittedApp.subsidyMonths} Months
            </span>
          </div>
          <div className="flex justify-between border-b pb-3">
            <span className="text-slate-500 font-semibold">Monthly Credit:</span>
            <span className="font-black text-[#7C3AED]">
              ₹{(submittedApp.monthlySubsidyAmount || 0).toLocaleString()}/mo (Total ₹{(submittedApp.totalSubsidyAmount || 0).toLocaleString()})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 font-semibold">Status:</span>
            <span className="bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1 rounded-full">{getPublicStatus(submittedApp.status)}</span>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-4 pt-4">
          <button
            type="button"
            onClick={handleDownloadReceipt}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-3.5 rounded-xl shadow transition flex items-center space-x-2">
            <Download className="w-5 h-5" />
            <span>Download Official Receipt</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black px-6 py-3.5 rounded-xl shadow transition flex items-center space-x-2">
            <Users className="w-5 h-5" />
            <span>Open User Dashboard & Refer a Friend</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('track')}
            className="bg-[#7C3AED] text-white font-bold px-6 py-3.5 rounded-xl shadow hover:bg-blue-700 transition">
            Track Application Status
          </button>
          <button
            type="button"
            onClick={() => navigateTo('documents')}
            className="bg-slate-100 text-[#7C3AED] font-bold px-6 py-3.5 rounded-xl shadow hover:bg-slate-200 transition">
            Upload Documents
          </button>
          <button
            type="button"
            onClick={() => {
              setSubmittedApp(null);
              setAttachedDocs([]);
            }}
            className="bg-white border border-slate-300 text-slate-700 font-bold px-6 py-3.5 rounded-xl shadow-sm hover:bg-slate-50 transition">
            Submit Another Application
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white p-8 rounded-3xl shadow-md border border-blue-50">
        <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">50% – 80% Monthly Subsidy Application</span>
        <h1 className="text-3xl font-black text-[#171923] mt-1">Apply for LED TV Subsidy, Exchange & Discount</h1>
        <p className="text-slate-600 text-sm mt-1">
          Choose any model from {products.length || 108}+ LED TVs (24" to 85"), select 50%–80% subsidy & 8–12 month payout duration.
        </p>
      </div>

      {/* Live Monthly Subsidy Summary Card */}
      <div className="bg-gradient-to-r from-[#171923] to-[#7C3AED] text-white p-6 rounded-3xl shadow-lg grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase text-cyan-200">TV Offer Price</span>
          <div className="text-2xl font-black mt-0.5">₹{activePrice.toLocaleString()}</div>
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase text-emerald-300">Subsidy Rate</span>
          <div className="text-2xl font-black text-emerald-300 mt-0.5">{formData.subsidyPercent}% Up To</div>
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase text-emerald-200">Monthly Payout ({formData.subsidyMonths} Mo)</span>
          <div className="text-2xl font-black text-emerald-300 mt-0.5">₹{estimatedMonthlySubsidy.toLocaleString()}/mo</div>
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase text-cyan-200">Total Subsidy Credit</span>
          <div className="text-2xl font-black mt-0.5">₹{estimatedTotalSubsidy.toLocaleString()}</div>
        </div>
      </div>

      <div className="bg-white p-8 lg:p-12 rounded-3xl shadow-xl border border-blue-100">
        {errorMsg && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-semibold">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">Full Name *</label>
              <input
                type="text"
                required
                placeholder="Enter your full name"
                value={formData.fullName}
                onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">Mobile Number *</label>
              <input
                type="tel"
                required
                placeholder="Enter 10-digit mobile number"
                value={formData.mobile}
                onChange={e => setFormData({ ...formData, mobile: e.target.value })}
                className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">Email Address *</label>
              <input
                type="email"
                required
                placeholder="Enter email address"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">Benefit Category *</label>
              <select
                value={formData.applicationType}
                onChange={e => setFormData({ ...formData, applicationType: e.target.value })}
                className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold bg-slate-50">
                <option value="50%-80% Monthly Subsidy">50%–80% Monthly Subsidy</option>
                <option value="50%-80% Monthly Subsidy + Cashback">Monthly Subsidy + Instant Cashback</option>
                <option value="Exchange Bonus + 80% Subsidy">Old TV Exchange Bonus + Subsidy</option>
                <option value="Festive Mega Discount">Festive Mega Discount (Up to 45% OFF)</option>
              </select>
            </div>
          </div>

          {/* Subsidy % & Monthly Duration (8 to 12 Months) */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-xs font-black text-emerald-900 uppercase mb-2">Subsidy Tier (50% to 80%) *</label>
              <select
                value={formData.subsidyPercent}
                onChange={e => setFormData({ ...formData, subsidyPercent: Number(e.target.value) })}
                className="w-full p-3.5 rounded-xl border border-emerald-300 bg-white text-sm font-black text-emerald-900">
                {SUBSIDY_PERCENT_OPTIONS.map(pct => (
                  <option key={pct} value={pct}>{pct}% Subsidy</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-black text-emerald-900 uppercase mb-2">Monthly Plan (8 to 12 Months) *</label>
              <select
                value={formData.subsidyMonths}
                onChange={e => setFormData({ ...formData, subsidyMonths: Number(e.target.value) })}
                className="w-full p-3.5 rounded-xl border border-emerald-300 bg-white text-sm font-black text-emerald-900">
                {MONTHLY_PLAN_OPTIONS.map(m => (
                  <option key={m} value={m}>{m} Months Monthly Payout</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-black text-emerald-900 uppercase mb-2">Old TV Exchange Bonus</label>
              <select
                value={formData.exchangeIncluded}
                onChange={e => setFormData({ ...formData, exchangeIncluded: e.target.value })}
                className="w-full p-3.5 rounded-xl border border-emerald-300 bg-white text-sm font-bold text-emerald-900">
                <option value="Yes (Up to ₹15,000 Bonus)">Yes — Include Old TV Exchange</option>
                <option value="No">No — Fresh Purchase Only</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#171923] mb-2">Complete Address *</label>
            <textarea
              required
              rows={3}
              placeholder="House/Plot No, Street, Locality, Landmark"
              value={formData.address}
              onChange={e => setFormData({ ...formData, address: e.target.value })}
              className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
            ></textarea>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">State *</label>
              <select
                value={formData.state}
                onChange={e => {
                  const nextState = e.target.value;
                  setFormData({
                    ...formData,
                    state: nextState,
                    district: nextState === 'Haryana' ? HARYANA_DISTRICTS[0] : MAHARASHTRA_DISTRICTS[0]
                  });
                }}
                className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold bg-slate-50">
                <option value="Maharashtra">Maharashtra</option>
                <option value="Haryana">Haryana</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">District *</label>
              <select
                value={formData.district}
                onChange={e => setFormData({ ...formData, district: e.target.value })}
                className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold bg-slate-50">
                {(formData.state === 'Haryana' ? HARYANA_DISTRICTS : MAHARASHTRA_DISTRICTS).map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-[#171923] mb-2">PIN Code *</label>
              <input
                type="text"
                required
                placeholder="6-digit PIN"
                value={formData.pincode}
                onChange={e => setFormData({ ...formData, pincode: e.target.value })}
                className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 mr-1">Filter TV List by Size:</span>
              {ALL_TV_SIZES.map(sz => (
                <button
                  type="button"
                  key={sz}
                  onClick={() => setSizeFilter(sz)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${sizeFilter === sz ? 'bg-[#7C3AED] text-white' : 'bg-slate-100 text-slate-700'}`}>
                  {sz}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">Selected Offer *</label>
                <select
                  value={formData.selectedItem}
                  onChange={e => setFormData({ ...formData, selectedItem: e.target.value })}
                  className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold bg-slate-50">
                  {offers.length > 0 ? (
                    offers.map(o => (
                      <option key={o.id} value={o.title}>{o.size ? `[${o.size}] ` : ''}{o.title}</option>
                    ))
                  ) : (
                    <option value={formData.selectedItem}>{formData.selectedItem}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">
                  LED TV Model ({filteredModels.length} Models) *
                </label>
                <select
                  value={formData.tvModel}
                  onChange={e => setFormData({ ...formData, tvModel: e.target.value })}
                  className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold bg-slate-50">
                  {filteredModels.length > 0 ? (
                    filteredModels.map(p => (
                      <option key={p.id} value={p.name}>
                        {p.size} — {p.name} (₹{p.price?.toLocaleString()} • {p.subsidyPercent}% Sub)
                      </option>
                    ))
                  ) : (
                    <option value={formData.tvModel}>{formData.tvModel}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">Purchase / Booking Date *</label>
                <input
                  type="date"
                  required
                  value={formData.purchaseDate}
                  onChange={e => setFormData({ ...formData, purchaseDate: e.target.value })}
                  className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">Purchase Invoice Number *</label>
                <input
                  type="text"
                  required
                  value={formData.purchaseInvoiceDetails}
                  onChange={e => setFormData({ ...formData, purchaseInvoiceDetails: e.target.value })}
                  className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
                />
              </div>
            </div>
          </div>

          {/* Attach Supporting Documents */}
          <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-6 space-y-4">
            <h3 className="font-bold text-[#171923] text-sm flex items-center space-x-2">
              <FileText className="w-4 h-4 text-[#7C3AED]" />
              <span>Attach Documents (Optional — JPG, PNG, PDF up to 5MB)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {['Purchase Invoice', 'Address Proof', 'ID / Exchange Proof'].map(docType => {
                const attached = attachedDocs.find(d => d.type === docType);
                return (
                  <div key={docType} className="bg-white border border-slate-200 rounded-xl p-4 hover:border-[#7C3AED] transition space-y-2">
                    <label className="cursor-pointer block">
                      <span className="block text-xs font-bold text-[#171923] mb-1">{docType}</span>
                      <span className="text-xs text-slate-500 block truncate">
                        {attached ? `Attached: ${attached.name} (${attached.size})` : 'Click to choose file'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={e => {
                          handleFileAttach(docType, e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {attached && (
                      <button
                        type="button"
                        onClick={() => setAttachedDocs(prev => prev.filter(d => d.type !== docType))}
                        className="text-[11px] font-bold text-red-600 hover:text-red-700">
                        Remove file
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Friend Referral Code Field */}
          <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center space-x-1.5">
                <Gift className="w-4 h-4 text-amber-600" />
                <span>Have a Friend&apos;s Referral Code? (Optional)</span>
              </label>
              <p className="text-xs text-amber-800">
                Enter a Sainex Referral Code to unlock +250 Welcome Loyalty Points and reward your friend +500 Points!
              </p>
            </div>
            <input
              type="text"
              placeholder="e.g. SNX-REF-123456"
              value={formData.referralCode}
              onChange={e => setFormData({ ...formData, referralCode: e.target.value.toUpperCase() })}
              className="sm:w-60 p-3.5 rounded-xl border border-amber-300 bg-white text-sm font-black uppercase text-[#171923] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#7C3AED] hover:bg-blue-700 text-white font-black py-5 rounded-2xl shadow-xl text-lg transition flex items-center justify-center space-x-3">
            {loading
              ? <RefreshCw className="w-6 h-6 animate-spin" />
              : <span>Submit Application ({formData.subsidyPercent}% Subsidy • ₹{estimatedMonthlySubsidy.toLocaleString()}/mo × {formData.subsidyMonths} Mo)</span>}
          </button>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// DOCUMENTS REQUIRED & UPLOAD PAGE
// ----------------------------------------------------------------------
function DocumentsPage({
  navigateTo,
  firebaseUser
}: {
  navigateTo: (r: PublicRoute, opts?: ApplyNavigationOptions) => void;
  firebaseUser: FirebaseUser | null;
}) {
  const [applicationId, setApplicationId] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<Array<{ name: string; type: string; size: string; mimeType?: string; contentBase64?: string }>>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [signInRequired, setSignInRequired] = useState(false);

  const handleFileSelect = (files: FileList | null) => {
    if (!files) return;
    const filesToRead: File[] = [];
    const oversized: string[] = [];
    for (let i = 0; i < files.length; i++) {
      if (files[i].size <= 5 * 1024 * 1024) {
        filesToRead.push(files[i]);
      } else {
        oversized.push(files[i].name);
      }
    }
    if (oversized.length > 0) {
      setErrorMsg(`Skipped file(s) over 5MB limit: ${oversized.join(', ')}`);
    } else {
      setErrorMsg('');
    }
    Promise.all(
      filesToRead.map(
        f =>
          new Promise<{ name: string; type: string; size: string; mimeType?: string; contentBase64?: string }>(resolve => {
            const reader = new FileReader();
            reader.onload = () => {
              resolve({
                name: f.name,
                type: 'Uploaded Document',
                size: `${Math.max(1, Math.round(f.size / 1024))} KB`,
                mimeType: f.type,
                contentBase64: typeof reader.result === 'string' ? reader.result : undefined
              });
            };
            reader.onerror = () => {
              resolve({
                name: f.name,
                type: 'Uploaded Document',
                size: `${Math.max(1, Math.round(f.size / 1024))} KB`
              });
            };
            reader.readAsDataURL(f);
          })
      )
    ).then(valid => setSelectedFiles(valid));
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    setSignInRequired(false);
    if (!applicationId.trim() || selectedFiles.length === 0) {
      setErrorMsg('Please enter your Application ID and select at least one file.');
      return;
    }
    try {
      const res = await fetch(`/api/applications/${encodeURIComponent(applicationId.trim())}/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseUser ? { Authorization: `Bearer ${await firebaseUser.getIdToken()}` } : {})
        },
        body: JSON.stringify({ documents: selectedFiles })
      });
      const data = await res.json();
      if (!res.ok) {
        setSignInRequired(res.status === 401);
        setErrorMsg(data.error || 'Could not attach documents.');
        return;
      }
      setStatusMsg(`Documents uploaded and attached to ${data.id} successfully!`);
      setSelectedFiles([]);
    } catch {
      setErrorMsg('Upload failed. Please verify your Application ID.');
    }
  };

  const requiredDocumentsList = [
    {
      title: 'Purchase Invoice / Booking Slip',
      desc: 'Original purchase invoice from Sainex LED TV Manufacturing Point or authorized dealer showing model name, serial number, and purchase date.',
      icon: FileText,
      badge: 'Mandatory',
      formats: 'PDF, JPG, PNG (Max 5MB)'
    },
    {
      title: 'Residential Address Proof',
      desc: 'Aadhaar Card, Voter ID, Electricity Bill, or Ration Card showing residential address in Maharashtra.',
      icon: MapPin,
      badge: 'Mandatory',
      formats: 'PDF, JPG, PNG (Max 5MB)'
    },
    {
      title: 'Identity Proof (Applicant ID)',
      desc: 'Government-issued photo ID such as Aadhaar Card, PAN Card, Driving License, or Passport.',
      icon: ShieldCheck,
      badge: 'Mandatory',
      formats: 'PDF, JPG, PNG (Max 5MB)'
    },
    {
      title: 'Old TV Exchange Proof (Optional)',
      desc: 'Photograph or bill of your old CRT, LCD, or LED TV if applying for the exchange bonus up to ₹15,000.',
      icon: Repeat,
      badge: 'Optional (Exchange Deal)',
      formats: 'JPG, PNG (Max 5MB)'
    },
    {
      title: 'Bank Details / Passbook Copy',
      desc: 'Canceled cheque or bank passbook front page for direct monthly subsidy credit installments over 8 to 12 months.',
      icon: CheckCircle2,
      badge: 'Required for Payout',
      formats: 'PDF, JPG, PNG (Max 5MB)'
    }
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      {/* Header */}
      <div className="bg-white p-8 rounded-3xl shadow-md border border-blue-50 space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">Checklist & Document Verification</span>
        <h1 className="text-3xl font-black text-[#171923]">Documents Required Before Application</h1>
        <p className="text-slate-600 text-sm leading-relaxed">
          Review this clear, icon-based checklist of required documents before starting your 50%–80% monthly subsidy application. Securely upload files below using your Application ID.
        </p>
      </div>

      {/* Dedicated Icon-Based Checklist Section */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-black text-[#171923]">Official Document Checklist</h2>
          <button
            onClick={() => navigateTo('apply')}
            className="bg-[#7C3AED] hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow transition flex items-center space-x-1.5">
            <span>Start Subsidy Application</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {requiredDocumentsList.map((doc, idx) => {
            const IconComponent = doc.icon;
            return (
              <div key={idx} className="bg-white p-7 rounded-3xl shadow-lg border border-blue-50 hover:border-blue-200 transition space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#7C3AED] flex items-center justify-center shadow-inner">
                      <IconComponent className="w-6 h-6" />
                    </div>
                    <span className={`text-xs font-black px-3 py-1 rounded-xl ${doc.badge.includes('Mandatory') ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'}`}>
                      {doc.badge}
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-[#171923]">{doc.title}</h3>
                  <p className="text-slate-600 text-sm leading-relaxed">{doc.desc}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Accepted Formats:</span>
                  <span className="text-[#7C3AED] font-bold">{doc.formats}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Document Upload Form */}
      <div className="bg-white p-8 lg:p-12 rounded-3xl shadow-xl border border-blue-100 space-y-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">Secure Upload Portal</span>
          <h2 className="text-2xl font-black text-[#171923] mt-1">Upload Documents With Application ID</h2>
          <p className="text-slate-600 text-sm mt-1">Already applied? Enter your Application ID and attach your documents below.</p>
        </div>

        <form onSubmit={handleUploadSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-bold text-[#171923] mb-2">Your Application ID *</label>
            <input
              type="text"
              required
              placeholder="e.g. SNX-2026-XXXX"
              value={applicationId}
              onChange={e => setApplicationId(e.target.value)}
              className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] font-bold text-sm"
            />
          </div>

          <label className="border-2 border-dashed border-blue-300 bg-blue-50/50 rounded-3xl p-12 text-center space-y-4 block cursor-pointer hover:bg-blue-50 transition">
            <div className="w-16 h-16 rounded-2xl bg-blue-100 text-[#7C3AED] flex items-center justify-center mx-auto">
              <Upload className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#171923]">Click to choose files</h3>
              <p className="text-slate-500 text-sm mt-1">Supported: JPG, PNG, PDF (Max 5MB each)</p>
            </div>
            <input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              onChange={e => {
                handleFileSelect(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          {selectedFiles.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 p-4 rounded-2xl space-y-2 text-sm">
              <span className="font-bold text-[#171923] block">Selected Files:</span>
              {selectedFiles.map((f, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs font-semibold text-slate-700 gap-2">
                  <span className="truncate">{f.name} ({f.size})</span>
                  <button
                    type="button"
                    onClick={() => setSelectedFiles(prev => prev.filter((_, i) => i !== idx))}
                    className="text-red-600 hover:text-red-700 font-bold shrink-0">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          {statusMsg && (
            <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl flex items-center space-x-3 text-emerald-800 font-bold text-sm">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 p-4 rounded-2xl text-red-700 font-semibold text-sm">
              {errorMsg}
              {signInRequired && (
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className="ml-2 underline font-black">
                  Sign in
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-4">
            <button
              type="submit"
              className="flex-grow bg-[#7C3AED] hover:bg-blue-700 text-white font-black py-4 rounded-xl shadow-lg transition">
              Upload & Attach Documents
            </button>
            <button
              type="button"
              onClick={() => navigateTo('track')}
              className="bg-slate-100 hover:bg-slate-200 text-[#7C3AED] font-bold px-8 py-4 rounded-xl transition">
              Track Application
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// TRACK APPLICATION PAGE
// ----------------------------------------------------------------------
function TrackPage({
  initialTrackId,
  navigateTo,
  customerSession,
  onOpenDashboard
}: {
  initialTrackId?: string;
  navigateTo?: (r: PublicRoute) => void;
  customerSession: { token: string } | null;
  onOpenDashboard?: (appId: string) => void;
}) {
  const [searchId, setSearchId] = useState(initialTrackId || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [signInRequired, setSignInRequired] = useState(false);
  const [appResult, setAppResult] = useState<any>(null);
  const [whatsappSent, setWhatsappSent] = useState(false);

  const lookupApplication = async (idToFetch: string) => {
    const clean = idToFetch.trim();
    if (!clean) return;
    setErrorMsg('');
    setSignInRequired(false);
    setAppResult(null);
    setWhatsappSent(false);
    try {
      const res = await fetch(`/api/applications/${encodeURIComponent(clean)}`, {
        headers: customerSession?.token
          ? { Authorization: `Bearer ${customerSession.token}` }
          : undefined
      });
      if (res.ok) {
        const data = await res.json();
        setAppResult(data);
      } else {
        if (res.status === 401) {
          setSignInRequired(true);
          setErrorMsg('Sign in with your verified customer account to view this application.');
        } else {
          setErrorMsg('Application not found. Please verify your Application ID and account.');
        }
      }
    } catch {
      setErrorMsg('Unable to check status right now.');
    }
  };

  useEffect(() => {
    if (initialTrackId) {
      setSearchId(initialTrackId);
      lookupApplication(initialTrackId);
    }
  }, [initialTrackId, customerSession?.token]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupApplication(searchId);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="bg-white p-8 rounded-3xl shadow-md border border-blue-50">
        <h1 className="text-3xl font-black text-[#171923]">Track Your Application</h1>
        <p className="text-slate-600 text-sm mt-1">Check live verification status and your 50%–80% monthly subsidy schedule (8–12 months).</p>
      </div>

      <div className="bg-white p-8 lg:p-12 rounded-3xl shadow-xl border border-blue-100 space-y-8">
        <form onSubmit={handleTrack} className="flex gap-4">
          <div className="relative flex-grow">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-4" />
            <input
              type="text"
              required
              placeholder="Enter your Application ID"
              value={searchId}
              onChange={e => setSearchId(e.target.value)}
              className="w-full pl-12 pr-4 py-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] font-bold text-sm"
            />
          </div>
          <button
            type="submit"
            className="bg-[#7C3AED] hover:bg-blue-700 text-white font-bold px-8 py-4 rounded-xl shadow transition">
            Track Status
          </button>
        </form>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-semibold">
            {errorMsg}
            {signInRequired && (
              <button
                type="button"
                onClick={() => navigateTo?.('dashboard')}
                className="ml-2 underline font-black">
                Sign in
              </button>
            )}
          </div>
        )}

        {appResult && (
          <div className="space-y-8 pt-6 border-t">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-blue-50/60 p-6 rounded-2xl gap-4">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase">Application ID</span>
                <h3 className="text-2xl font-black text-[#7C3AED]">{appResult.id}</h3>
              </div>
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase">Applicant Name</span>
                <p className="font-bold text-[#171923]">{appResult.fullName}</p>
              </div>
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase">Current Status</span>
                <span className={`block ${publicStatusBadgeClass(appResult.status)} text-xs font-black px-3 py-1.5 rounded-full text-center mt-1`}>
                  {getPublicStatus(appResult.status)}
                </span>
              </div>
            </div>

            {/* Decision banner: Pending until the owner approves or rejects */}
            {(() => {
              const publicStatus = getPublicStatus(appResult.status);
              const boxClass =
                publicStatus === 'Approved'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : publicStatus === 'Rejected'
                  ? 'bg-red-50 border-red-300 text-red-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900';
              const message =
                publicStatus === 'Approved'
                  ? 'Congratulations! Your application has been approved.'
                  : publicStatus === 'Rejected'
                  ? 'Sorry, your application was rejected. The reason is shown under Admin Remarks below.'
                  : 'Your application is pending. The Sainex team is reviewing it, and the decision will show here as soon as it is approved or rejected.';
              return (
                <div className={`p-4 rounded-2xl border text-sm font-bold ${boxClass}`}>
                  {message}
                </div>
              );
            })()}

            {/* Monthly Subsidy Schedule Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-emerald-50 border border-emerald-200 p-5 rounded-2xl">
              <div>
                <span className="text-xs font-bold text-emerald-700 uppercase">Subsidy Rate</span>
                <p className="text-xl font-black text-emerald-950">{appResult.subsidyPercent || 70}% Subsidy</p>
              </div>
              <div>
                <span className="text-xs font-bold text-emerald-700 uppercase">Monthly Credit ({appResult.subsidyMonths || 12} Mo)</span>
                <p className="text-xl font-black text-emerald-950">₹{(appResult.monthlySubsidyAmount || 0).toLocaleString()}/mo</p>
              </div>
              <div>
                <span className="text-xs font-bold text-emerald-700 uppercase">Total Subsidy Amount</span>
                <p className="text-xl font-black text-emerald-950">₹{(appResult.totalSubsidyAmount || 0).toLocaleString()}</p>
              </div>
            </div>

            {/* Automated Email Notification Card for Approved or Rejected Status */}
            {(appResult.status === 'Approved' || appResult.status === 'Rejected') && wasStatusEmailDelivered(appResult) && (
              <div className={`p-6 rounded-3xl space-y-4 shadow-md border ${
                appResult.status === 'Approved'
                  ? 'bg-cyan-50 border-cyan-300'
                  : 'bg-red-50 border-red-300'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <div className={`w-10 h-10 rounded-full text-white flex items-center justify-center font-bold shrink-0 ${
                      appResult.status === 'Approved' ? 'bg-[#7C3AED]' : 'bg-red-600'
                    }`}>
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className={`font-black text-base ${
                        appResult.status === 'Approved' ? 'text-[#171923]' : 'text-red-950'
                      }`}>
                        Automated Email Alert Dispatched ({appResult.status})
                      </h4>
                      <p className={`text-xs ${
                        appResult.status === 'Approved' ? 'text-slate-700' : 'text-red-800'
                      }`}>
                        Sent automatically to applicant email: <strong>{appResult.email || 'Registered Email'}</strong>
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs font-black px-3 py-1.5 rounded-full self-start sm:self-center ${
                    appResult.status === 'Approved'
                      ? 'bg-cyan-200 text-[#171923]'
                      : 'bg-red-200 text-red-900'
                  }`}>
                    ✓ Email Delivered
                  </span>
                </div>

                {Array.isArray(appResult.emailNotifications) && appResult.emailNotifications.length > 0 ? (
                  <div className="space-y-2">
                    {appResult.emailNotifications
                      .filter((n: any) => n.status === 'Approved' || n.status === 'Rejected')
                      .slice(0, 2)
                      .map((notif: any) => (
                        <div key={notif.id} className="bg-white p-4 rounded-2xl border border-slate-200 text-xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-black text-[#171923]">{notif.subject}</span>
                            <span className="text-[11px] font-bold text-slate-500">
                              {new Date(notif.sentAt).toLocaleString()} • via {notif.deliveryType}
                            </span>
                          </div>
                          <p className="text-slate-600">{notif.previewText}</p>
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 text-xs text-slate-700">
                    An automated status email for <strong>{appResult.status}</strong> has been dispatched to <strong>{appResult.email}</strong>.
                  </div>
                )}
              </div>
            )}

            {/* WhatsApp Notification Card for Verified, Rejected, or Approved Status */}
            {(appResult.status === 'Approved' || appResult.status === 'Rejected') && (() => {
              const isRejected = appResult.status === 'Rejected';
              const isVerified = appResult.status === 'Verified';
              const waText = isRejected
                ? `⚠️ Update on your Sainex LED TV Subsidy (${appResult.id}) for ${appResult.tvModel}: Your application status is currently REJECTED (${appResult.adminRemarks || 'Please re-check attached documents'}). Visit the portal to upload updated documents. - Sainex LED TV Manufacturing Point`
                : isVerified
                ? `✅ Great News ${appResult.fullName}! Your Sainex LED TV Subsidy (${appResult.id}) for ${appResult.tvModel} has passed Document Verification (VERIFIED)! Final payout scheduling for ${appResult.subsidyPercent}% Subsidy (₹${(appResult.monthlySubsidyAmount || 0).toLocaleString()}/mo) is next. - Sainex LED TV Manufacturing Point`
                : `🎉 Congratulations ${appResult.fullName}! Your Sainex LED TV Subsidy (${appResult.id}) for ${appResult.tvModel} has been APPROVED! Your ${appResult.subsidyPercent}% Monthly Subsidy (₹${(appResult.monthlySubsidyAmount || 0).toLocaleString()}/mo for ${appResult.subsidyMonths} months) is active. - Sainex LED TV Manufacturing Point, Pune`;

              return (
                <div className={`p-6 rounded-3xl space-y-4 shadow-md border ${
                  isRejected ? 'bg-amber-50 border-amber-300' : 'bg-emerald-50 border-emerald-300'
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                      <div className={`w-10 h-10 rounded-full text-white flex items-center justify-center font-bold shrink-0 ${
                        isRejected ? 'bg-amber-600' : 'bg-emerald-600'
                      }`}>
                        <MessageCircle className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className={`font-black text-base ${isRejected ? 'text-amber-950' : 'text-emerald-950'}`}>
                          Automated WhatsApp {appResult.status} Notification
                        </h4>
                        <p className={`text-xs ${isRejected ? 'text-amber-800' : 'text-emerald-800'}`}>
                          Dispatch instant WhatsApp alert to registered mobile: +91 {appResult.mobile}
                        </p>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-3 py-1.5 rounded-full self-start sm:self-center ${
                      isRejected ? 'bg-amber-200 text-amber-900' : 'bg-emerald-200 text-emerald-900'
                    }`}>
                      {whatsappSent ? '✓ WhatsApp Dispatched' : `${appResult.status} Alert Ready`}
                    </span>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-emerald-200 text-xs text-slate-700 font-mono space-y-1">
                    <p className="font-bold text-[#171923]">💬 WhatsApp Message Preview:</p>
                    <p>{waText}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <a
                      href={`https://api.whatsapp.com/send?phone=${encodeURIComponent(String(appResult.mobile || '').replace(/\D/g, ''))}&text=${encodeURIComponent(waText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setWhatsappSent(true)}
                      className={`text-white font-bold px-6 py-3.5 rounded-xl text-sm shadow transition inline-flex items-center space-x-2 ${
                        isRejected ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}>
                      <MessageCircle className="w-5 h-5" />
                      <span>Send Automated WhatsApp Notification</span>
                    </a>
                    {whatsappSent && (
                      <span className="text-xs font-bold text-emerald-700 flex items-center space-x-1">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>WhatsApp notification triggered to +91 {appResult.mobile}!</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Visual Milestone Progress Bar */}
            <div className="bg-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Application Milestones</span>
                  <h4 className="text-lg font-black mt-0.5">Subsidy Verification & Payout Progress</h4>
                </div>
                <span className="text-xs bg-cyan-500/20 text-cyan-300 font-bold px-3 py-1.5 rounded-xl border border-cyan-500/30 w-fit">
                  {appResult.status === 'Approved' ? 'Milestone: Active Payout' : `Status: ${getPublicStatus(appResult.status)}`}
                </span>
              </div>

              {(() => {
                const status = (appResult.status || '').toLowerCase();
                const isVerified = status === 'approved'; // "Verified" is owner-only; applicants stay Pending until the decision
                const isApproved = status === 'approved';
                const isScheduled = isApproved;
                const isReleased = isApproved; // Active monthly schedule

                const milestones = [
                  { title: 'Document Verification', desc: 'Invoice & ID Check', done: isVerified, current: status !== 'approved' && status !== 'rejected' },
                  { title: 'Approved', desc: 'Subsidy Tier Cleared', done: isApproved, current: isVerified && !isApproved },
                  { title: 'Subsidy Scheduled', desc: `${appResult.subsidyMonths || 12} Mo Plan Set`, done: isScheduled, current: isApproved },
                  { title: 'Payment Released', desc: `₹${(appResult.monthlySubsidyAmount || 0).toLocaleString()}/mo Active`, done: isReleased, current: isReleased }
                ];

                const completedCount = milestones.filter(m => m.done).length;
                const progressPct = Math.round((completedCount / milestones.length) * 100);

                return (
                  <div className="space-y-6">
                    {/* Progress Bar Track */}
                    <div className="relative w-full bg-slate-800 h-3 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 h-full transition-all duration-700 rounded-full"
                        style={{ width: `${Math.max(15, progressPct)}%` }}
                      />
                    </div>

                    {/* Milestone Cards Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {milestones.map((m, idx) => {
                        return (
                          <div
                            key={idx}
                            className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-2 ${
                              m.done
                                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                                : m.current
                                ? 'bg-blue-950/50 border-blue-400 text-blue-200 shadow-lg'
                                : 'bg-slate-950/60 border-slate-800 text-slate-500'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-wider opacity-80">Step 0{idx + 1}</span>
                              {m.done ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                              ) : (
                                <Clock className="w-5 h-5 text-slate-500" />
                              )}
                            </div>
                            <div>
                              <h5 className="font-bold text-sm text-white">{m.title}</h5>
                              <p className="text-xs mt-0.5 font-medium opacity-90">{m.desc}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="bg-slate-50 p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="font-bold text-[#171923] text-sm mb-1">Admin Remarks</h4>
                <p className="text-slate-600 text-sm">{appResult.adminRemarks}</p>
              </div>
              {navigateTo && (
                <button
                  type="button"
                  onClick={() => navigateTo('documents')}
                  className="bg-white border border-blue-200 hover:bg-blue-50 text-[#7C3AED] font-bold px-4 py-2.5 rounded-xl text-xs transition shrink-0">
                  Upload / Add Documents ({appResult.documentsCount || 0})
                </button>
              )}
            </div>

            {onOpenDashboard && (
              <div className="bg-gradient-to-r from-[#171923] to-[#7C3AED] text-white p-6 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
                <div className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center space-x-1.5">
                    <Users className="w-4 h-4" />
                    <span>Refer a Friend & Earn +500 Bonus Loyalty Points</span>
                  </span>
                  <p className="text-sm text-cyan-100">
                    Open your User Dashboard to generate your unique referral link, track loyalty coins, and redeem discount vouchers.
                  </p>
                </div>
                <button
                  onClick={() => onOpenDashboard(appResult.id)}
                  className="bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black px-6 py-3.5 rounded-xl shadow transition shrink-0 flex items-center space-x-2 text-sm">
                  <Gift className="w-4 h-4" />
                  <span>Open User Dashboard</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// USER DASHBOARD (LOYALTY POINTS + REFER A FRIEND UNIQUE LINK GENERATOR)
// ----------------------------------------------------------------------
function UserDashboardPage({
  initialQuery,
  navigateTo,
  onProfileLoaded,
  customerSession,
  firebaseUser,
  authReady,
  onCustomerAuthSuccess,
  onCustomerLogout
}: {
  initialQuery?: string;
  navigateTo: (r: PublicRoute, opts?: ApplyNavigationOptions) => void;
  onProfileLoaded?: (id: string) => void;
  customerSession: { token: string; user: { id: string; email: string; fullName?: string } } | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  onCustomerAuthSuccess: (session: { token: string; user: { id: string; email: string; fullName?: string } }) => void;
  onCustomerLogout: () => void;
}) {
  const [lookupInput, setLookupInput] = useState(initialQuery || '');
  const [profile, setProfile] = useState<any>(null);
  const [userApplications, setUserApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [generatingLink, setGeneratingLink] = useState(false);
  const [referralLinkGenerated, setReferralLinkGenerated] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedVoucherId, setCopiedVoucherId] = useState<string | null>(null);
  const [redeemingCode, setRedeemingCode] = useState<string | null>(null);
  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);
  const [authLoading, setAuthLoading] = useState(false);

  const loadProfile = async (queryStr: string) => {
    const trimmed = queryStr.trim();
    if (!trimmed) return;
    setLoading(true);
    setErrorMsg('');
    setActionMsg('');
    try {
      if (!customerSession?.token) {
        setProfile(null);
        setErrorMsg('Sign in with your verified customer account to access your dashboard.');
        return;
      }
      const res = await fetch(`/api/loyalty/${encodeURIComponent(trimmed)}`, {
        headers: { Authorization: `Bearer ${customerSession.token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        setProfile(null);
        setErrorMsg(data.error || 'Applicant profile not found.');
        return;
      }
      setProfile(data);
      setReferralLinkGenerated(Boolean(data.referralCode));
      if (onProfileLoaded && data.id) onProfileLoaded(data.id);
    } catch {
      setErrorMsg('Unable to load your User Dashboard right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      setLookupInput(initialQuery);
      loadProfile(initialQuery);
    }
  }, [initialQuery, customerSession?.token]);

  useEffect(() => {
    if (!authReady || !customerSession?.token) {
      setUserApplications([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const serverAppsPromise = fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${customerSession.token}` }
      })
        .then(res => (res.ok ? res.json() : null))
        .catch(() => null);

      const firestoreAppsPromise = firebaseUser?.uid
        ? fetchMyFirestoreApplications(firebaseUser.uid).catch(() => [])
        : Promise.resolve([]);

      const [serverData, fsApps] = await Promise.all([serverAppsPromise, firestoreAppsPromise]);
      if (cancelled) return;

      const serverApps: any[] = Array.isArray(serverData?.applications) ? serverData.applications : [];
      const seenIds = new Set(serverApps.map(a => String(a.id)));
      const normalizedFsApps = (Array.isArray(fsApps) ? fsApps : [])
        .filter((fa: any) => fa && fa.applicationId && !seenIds.has(String(fa.applicationId)))
        .map((fa: any) => {
          const pct = Number(fa.subsidyPercent) || 70;
          const subsidyBonusCoins = pct >= 75 ? 1000 : 500;
          const totalPoints = 250 + 1000 + subsidyBonusCoins;
          return {
            id: fa.applicationId,
            fullName: fa.fullName,
            mobile: fa.mobile,
            email: fa.email,
            district: fa.district,
            state: fa.state,
            status: fa.status || 'Submitted',
            tvModel: fa.tvModel,
            subsidyPercent: pct,
            subsidyMonths: Number(fa.subsidyMonths) || 12,
            monthlySubsidyAmount: Number(fa.monthlySubsidyAmount) || 0,
            totalSubsidyAmount: Number(fa.totalSubsidyAmount) || 0,
            tier: totalPoints >= 1000 ? 'Silver Member' : 'Bronze Member',
            tierInfo: { name: totalPoints >= 1000 ? 'Silver' : 'Bronze' },
            totalPoints,
            availablePoints: totalPoints,
            redeemedPoints: 0,
            referralCode: fa.referralCode || `SNX-REF-${String(fa.applicationId).slice(-6)}`,
            referralsCount: 0,
            referralBonusPoints: 0,
            referredFriends: [],
            redeemedCoupons: [],
            breakdown: {
              signupBonus: 250,
              purchaseCoins: 1000,
              subsidyBonusCoins,
              referralBonusPoints: 0,
              welcomeReferralBonus: 0,
            },
            redeemableCoupons: [
              { code: 'SAINEX100', discount: '₹100 OFF', pointsRequired: 200 },
              { code: 'SAINEX500', discount: '₹500 OFF', pointsRequired: 800 },
              { code: 'SAINEX1500', discount: '₹1,500 OFF', pointsRequired: 2000 }
            ]
          };
        });

      const merged = [...serverApps, ...normalizedFsApps];
      setUserApplications(merged);
      if (!initialQuery && merged.length > 0 && !profile) {
        setProfile(merged[0]);
        setReferralLinkGenerated(Boolean(merged[0].referralCode));
        if (onProfileLoaded && merged[0].id) {
          onProfileLoaded(merged[0].id);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, customerSession?.token, firebaseUser?.uid]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setErrorMsg('');
    setActionMsg('');
    try {
      const user = await signInWithGooglePopup();
      await syncFirebaseUserProfile(user);
      const idToken = await user.getIdToken();
      onCustomerAuthSuccess({
        token: idToken,
        user: {
          id: user.uid,
          email: user.email || '',
          fullName: user.displayName || user.email?.split('@')[0] || 'Sainex Customer',
        },
      });
      setActionMsg(`Signed in with Google as ${user.displayName || user.email}!`);
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setErrorMsg(err?.message || 'Could not complete Google Sign-In.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGenerateReferralLink = async (regenerate = false) => {
    if (!profile?.id) return;
    setGeneratingLink(true);
    setActionMsg('');
    try {
      const res = await fetch(`/api/loyalty/${encodeURIComponent(profile.id)}/referral`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(customerSession?.token ? { Authorization: `Bearer ${customerSession.token}` } : {})
        },
        body: JSON.stringify({ regenerate })
      });
      const data = await res.json();
      if (res.ok) {
        setProfile(data);
        setReferralLinkGenerated(true);
        setLeaderboardRefresh(prev => prev + 1);
        setActionMsg(regenerate ? 'Generated a brand-new unique referral link!' : 'Your unique referral link is ready to share!');
      } else {
        setErrorMsg(data.error || 'Could not generate referral link.');
      }
    } catch {
      setErrorMsg('Failed to generate referral link.');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleRedeemCoupon = async (code: string) => {
    if (!profile?.id) return;
    setRedeemingCode(code);
    setActionMsg('');
    setErrorMsg('');
    try {
      const res = await fetch(`/api/loyalty/${encodeURIComponent(profile.id)}/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(customerSession?.token ? { Authorization: `Bearer ${customerSession.token}` } : {})
        },
        body: JSON.stringify({ code })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not redeem coupon.');
        return;
      }
      if (data.profile) setProfile(data.profile);
      setActionMsg(data.message || 'Reward redeemed!');
    } catch {
      setErrorMsg('Network error redeeming loyalty reward.');
    } finally {
      setRedeemingCode(null);
    }
  };

  const uniqueReferralUrl = profile?.referralCode
    ? `${window.location.origin}/?ref=${profile.referralCode}`
    : '';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-gradient-to-r from-[#171923] via-[#30224A] to-[#7C3AED] text-white p-8 rounded-3xl shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="bg-emerald-300 text-[#171923] text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider inline-flex items-center space-x-1.5">
            <Award className="w-3.5 h-3.5" />
            <span>Applicant Rewards & Referral Hub</span>
          </span>
          <h1 className="text-3xl font-black">User Dashboard, Loyalty Points & Refer a Friend</h1>
          <p className="text-cyan-100 text-sm max-w-2xl">
            Sign in with your customer account or look up by Application ID to view your subsidy status, Sainex Loyalty Points wallet, and Refer a Friend bonus link.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadProfile(lookupInput);
          }}
          className="flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto shrink-0"
        >
          <input
            type="text"
            required
            placeholder="Application ID, Mobile, or Email"
            value={lookupInput}
            onChange={e => setLookupInput(e.target.value)}
            className="px-4 py-3.5 rounded-xl bg-white text-[#171923] text-sm font-bold focus:outline-none sm:w-64"
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black px-6 py-3.5 rounded-xl shadow transition flex items-center justify-center space-x-2 text-sm">
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Load Dashboard</span>
          </button>
        </form>
      </div>

      {customerSession && (
        <div className="bg-white border border-blue-200 px-6 py-4 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#7C3AED] flex items-center justify-center font-black">
              {(customerSession.user.fullName || customerSession.user.email)[0]?.toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-black text-[#171923]">
                {customerSession.user.fullName || 'Sainex Customer'}
              </div>
              <div className="text-xs font-semibold text-slate-500">
                Signed in as {customerSession.user.email}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {userApplications.length > 1 && userApplications.map(appItem => (
              <button
                key={appItem.id}
                onClick={() => {
                  setProfile(appItem);
                  setReferralLinkGenerated(Boolean(appItem.referralCode));
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                  profile?.id === appItem.id
                    ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                    : 'bg-slate-50 text-[#171923] border-slate-200 hover:bg-blue-50'
                }`}>
                {appItem.id}
              </button>
            ))}
            <button
              onClick={async () => {
                try {
                  await signOutFirebaseUser();
                } catch {
                  // ignore signOut errors
                }
                setProfile(null);
                onCustomerLogout();
                setActionMsg('Signed out successfully.');
              }}
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-700 font-bold text-xs transition">
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-5 py-4 rounded-2xl text-sm font-bold">
          {errorMsg}
        </div>
      )}

      {actionMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-5 py-4 rounded-2xl text-sm font-bold flex items-center space-x-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {!profile ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {!customerSession && (
            <div className="bg-white p-8 rounded-3xl shadow-lg border border-blue-100 flex flex-col justify-between space-y-6">
              <div className="space-y-2">
                <span className="inline-flex items-center space-x-1.5 bg-blue-50 text-[#7C3AED] text-[11px] font-black px-3 py-1 rounded-full uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Firebase Cloud Sync</span>
                </span>
                <h2 className="text-xl font-black text-[#171923] flex items-center space-x-2">
                  <LogIn className="w-5 h-5 text-[#7C3AED]" />
                  <span>Customer Google Sign-In</span>
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Sign in securely with your Google account to save your Sainex LED TV subsidy applications, loyalty rewards, and referral links across devices.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs text-slate-600">
                <div className="flex items-center space-x-2 font-bold text-[#171923]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Instant Firestore sync for submitted applications</span>
                </div>
                <div className="flex items-center space-x-2 font-bold text-[#171923]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Automatic linking by verified Google email address</span>
                </div>
              </div>

              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
                className="w-full bg-[#7C3AED] hover:bg-blue-700 text-white font-bold py-3.5 px-5 rounded-xl shadow transition text-sm flex items-center justify-center space-x-2.5"
              >
                {authLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>{authLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
              </button>
            </div>
          )}

          <div className={`bg-white p-8 sm:p-10 rounded-3xl shadow-lg border border-blue-100 text-center flex flex-col justify-center space-y-5 ${customerSession ? 'lg:col-span-2' : ''}`}>
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-[#7C3AED] flex items-center justify-center mx-auto">
              <Users className="w-8 h-8" />
            </div>
            <div className="max-w-lg mx-auto space-y-2">
              <h2 className="text-2xl font-black text-[#171923]">
                {customerSession ? 'No Subsidy Application Linked Yet' : 'Access Your Applicant Dashboard'}
              </h2>
              <p className="text-sm text-slate-600">
                {customerSession
                  ? `We checked applications under ${customerSession.user.email}. Submit your first LED TV subsidy application or search by Application ID / Mobile above.`
                  : 'Enter your Application ID (e.g. APP2025...), registered mobile number, or email above to access your Loyalty Wallet and generate your Refer-a-Friend link.'}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                onClick={() => navigateTo('apply')}
                className="bg-[#7C3AED] hover:bg-blue-700 text-white font-bold px-6 py-3 rounded-xl shadow transition text-sm">
                New Application (Earn Instant Points)
              </button>
            </div>
          </div>
          <div className="lg:col-span-2">
            <ReferralLeaderboard
              refreshTrigger={leaderboardRefresh}
              onNavigateApply={() => navigateTo('apply')}
              onApplyDistrictOffer={(offer) =>
                navigateTo('apply', {
                  model: offer.name,
                  offer: `${offer.localOffer} (${offer.discount} + ${offer.subsidyPercent}% Subsidy)`,
                  subsidyPercent: offer.subsidyPercent,
                  subsidyMonths: offer.defaultMonths,
                  tvPrice: offer.price,
                  district: offer.district,
                  state: offer.state,
                })
              }
            />
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Top Metrics Row */}
          {(() => {
            const totalPts = Number(profile.totalPoints) || 0;
            const tierName =
              profile.tierInfo?.name ||
              (totalPts >= 3500 ? 'Platinum' : totalPts >= 2000 ? 'Gold' : totalPts >= 1000 ? 'Silver' : 'Bronze');
            const tierMeta: Record<string, { badgeCls: string; cardAccent: string; range: string; desc: string }> = {
              Bronze: {
                badgeCls: 'bg-amber-700 text-amber-50 border border-amber-400/60',
                cardAccent: 'from-amber-800 via-amber-700 to-orange-700',
                range: '0 – 999 pts',
                desc: 'Starter Rewards Tier — Earn points from your TV purchase, subsidy bonus & friend referrals.'
              },
              Silver: {
                badgeCls: 'bg-slate-100 text-slate-900 border border-slate-300',
                cardAccent: 'from-slate-600 via-slate-700 to-slate-800',
                range: '1,000 – 1,999 pts',
                desc: 'Active Rewards Tier — Unlocks ₹500 OFF discount vouchers & fast-track KYC verification.'
              },
              Gold: {
                badgeCls: 'bg-amber-300 text-amber-950 border border-yellow-200',
                cardAccent: 'from-amber-500 via-yellow-500 to-amber-600',
                range: '2,000 – 3,499 pts',
                desc: 'VIP Savings Tier — Unlocks ₹1,500 OFF mega vouchers, priority delivery & bonus exchange perks.'
              },
              Platinum: {
                badgeCls: 'bg-cyan-200 text-[#171923] border border-white',
                cardAccent: 'from-[#171923] via-[#7C3AED] to-cyan-600',
                range: '3,500+ pts',
                desc: 'Elite Factory Ambassador — Maximum rewards priority, VIP warranty support & mega vouchers.'
              }
            };
            const activeMeta = tierMeta[tierName] || tierMeta.Bronze;
            const tierDesc = profile.tierInfo?.description || activeMeta.desc;
            const nextTierName = profile.tierInfo?.nextTierName ?? (tierName === 'Bronze' ? 'Silver' : tierName === 'Silver' ? 'Gold' : tierName === 'Gold' ? 'Platinum' : null);
            const nextTierPts = profile.tierInfo?.nextTierPoints ?? (tierName === 'Bronze' ? 1000 : tierName === 'Silver' ? 2000 : tierName === 'Gold' ? 3500 : null);
            const pointsToNext = nextTierPts !== null ? Math.max(0, nextTierPts - totalPts) : 0;
            const tierFloor = tierName === 'Platinum' ? 3500 : tierName === 'Gold' ? 2000 : tierName === 'Silver' ? 1000 : 0;
            const progressPct = nextTierPts
              ? Math.min(100, Math.max(6, Math.round(((totalPts - tierFloor) / (nextTierPts - tierFloor)) * 100)))
              : 100;

            const allTiers = [
              { key: 'Bronze', threshold: '0 – 999 pts', summary: 'Welcome bonus + ₹100 OFF vouchers' },
              { key: 'Silver', threshold: '1,000 – 1,999 pts', summary: '₹500 OFF vouchers + fast-track KYC' },
              { key: 'Gold', threshold: '2,000 – 3,499 pts', summary: '₹1,500 OFF vouchers + priority dispatch' },
              { key: 'Platinum', threshold: '3,500+ pts', summary: 'Elite Ambassador + VIP warranty & payouts' }
            ];

            return (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white p-6 rounded-3xl shadow-md border border-blue-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-slate-400">Applicant & Model</span>
                      <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1 ${activeMeta.badgeCls}`}>
                        <Award className="w-3 h-3" />
                        <span>{tierName}</span>
                      </span>
                    </div>
                    <h3 className="text-xl font-black text-[#171923]">{profile.fullName}</h3>
                    <p className="text-xs font-bold text-[#7C3AED]">{profile.id} • {getPublicStatus(profile.status)}</p>
                    <p className="text-xs text-slate-600">{profile.tvModel}</p>
                  </div>

                  <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-6 rounded-3xl shadow-md space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-emerald-100">Available Loyalty Points</span>
                      <span className={`text-[11px] font-black px-3 py-1 rounded-full inline-flex items-center space-x-1 shadow-sm ${activeMeta.badgeCls}`}>
                        <Star className="w-3 h-3 fill-current" />
                        <span>{tierName} Badge</span>
                      </span>
                    </div>
                    <div className="text-4xl font-black">{(profile.availablePoints ?? profile.totalPoints).toLocaleString()} pts</div>
                    <p className="text-xs text-emerald-100">
                      Total Earned: {totalPts.toLocaleString()} pts • Redeemed: {(profile.redeemedPoints || 0).toLocaleString()} pts
                    </p>
                  </div>

                  <div className="bg-gradient-to-br from-amber-400 to-orange-500 text-[#171923] p-6 rounded-3xl shadow-md space-y-2">
                    <span className="text-xs font-black uppercase tracking-wider">Referral Rewards Earned</span>
                    <div className="text-4xl font-black">+{profile.referralBonusPoints || 0} pts</div>
                    <p className="text-xs font-bold">
                      {profile.referralsCount || 0} Friend(s) Referred • +500 pts per referral
                    </p>
                  </div>
                </div>

                {/* DESCRIPTIVE LOYALTY TIER BADGES & THRESHOLD PROGRESS */}
                <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-lg border border-blue-100 space-y-6">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center space-x-4">
                      <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${activeMeta.cardAccent} text-white flex items-center justify-center shrink-0 shadow-md`}>
                        <Award className="w-7 h-7" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-xs font-black px-3 py-1 rounded-full inline-flex items-center space-x-1 ${activeMeta.badgeCls}`}>
                            <Star className="w-3.5 h-3.5 fill-current" />
                            <span>{tierName} Member ({activeMeta.range})</span>
                          </span>
                          {nextTierName && (
                            <span className="text-xs font-bold text-[#7C3AED]">
                              {pointsToNext.toLocaleString()} pts to {nextTierName}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600 font-medium">{tierDesc}</p>
                      </div>
                    </div>

                    <div className="w-full lg:w-72 space-y-1.5 shrink-0">
                      <div className="flex justify-between text-xs font-bold text-[#171923]">
                        <span>{tierName}</span>
                        <span>{nextTierName ? `${totalPts.toLocaleString()} / ${nextTierPts?.toLocaleString()} pts` : 'Max Tier Unlocked'}</span>
                      </div>
                      <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                        <div
                          className="h-full bg-gradient-to-r from-[#7C3AED] to-emerald-500 rounded-full transition-all duration-500"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {allTiers.map(t => {
                      const isCurrent = t.key === tierName;
                      const meta = tierMeta[t.key];
                      return (
                        <div
                          key={t.key}
                          className={`p-4 rounded-2xl border transition space-y-2 ${
                            isCurrent
                              ? 'bg-blue-50/70 border-[#7C3AED] ring-2 ring-blue-200 shadow-sm'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${meta.badgeCls}`}>
                              {t.key}
                            </span>
                            {isCurrent && (
                              <span className="text-[10px] font-black uppercase text-[#7C3AED]">Active Badge</span>
                            )}
                          </div>
                          <div className="text-xs font-black text-[#171923]">{t.threshold}</div>
                          <p className="text-xs text-slate-600 leading-relaxed">{t.summary}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            );
          })()}

          {/* REFER A FRIEND SECTION */}
          <div className="bg-white p-8 rounded-3xl shadow-xl border-2 border-blue-200 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div className="space-y-1">
                <span className="bg-blue-100 text-[#7C3AED] text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider inline-flex items-center space-x-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>Refer a Friend Program</span>
                </span>
                <h2 className="text-2xl font-black text-[#171923] mt-2">
                  Invite Friends & Earn +500 Bonus Loyalty Points Each
                </h2>
                <p className="text-sm text-slate-600 max-w-2xl">
                  Generate your unique referral link below. Whenever a friend applies for a Sainex LED TV subsidy through your link, you instantly earn <strong>+500 Bonus Loyalty Points</strong> and your friend receives <strong>+250 Welcome Points</strong>!
                </p>
              </div>

              <button
                onClick={() => handleGenerateReferralLink(referralLinkGenerated)}
                disabled={generatingLink}
                className="bg-[#7C3AED] hover:bg-blue-700 text-white font-black px-6 py-3.5 rounded-xl shadow-lg transition flex items-center justify-center space-x-2 shrink-0 text-sm">
                {generatingLink ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                <span>{referralLinkGenerated ? 'Generate New Unique Link' : 'Generate Unique Referral Link'}</span>
              </button>
            </div>

            {referralLinkGenerated && uniqueReferralUrl && (
              <div className="bg-blue-50/70 border border-blue-200 p-6 rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#171923]">
                    Your Unique Referral Code: <span className="text-[#7C3AED] font-mono text-sm">{profile.referralCode}</span>
                  </span>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full w-fit">
                    Active • +500 Pts Per Friend
                  </span>
                </div>

                <div className="flex flex-col md:flex-row gap-3">
                  <input
                    type="text"
                    readOnly
                    value={uniqueReferralUrl}
                    aria-label="Unique Referral Link"
                    className="flex-grow px-4 py-3.5 rounded-xl border border-blue-200 bg-white font-mono text-xs sm:text-sm font-bold text-[#171923]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await copyTextSafe(uniqueReferralUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2500);
                    }}
                    className="bg-[#171923] hover:bg-slate-800 text-white font-bold px-5 py-3.5 rounded-xl shadow transition flex items-center justify-center space-x-2 text-xs sm:text-sm shrink-0">
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'Copied Link!' : 'Copy Referral Link'}</span>
                  </button>
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                      `Hey! Use my Sainex LED TV referral link (${profile.referralCode}) to claim 50%–80% monthly subsidy on 108+ LED TVs and get +250 Welcome Loyalty Points! Apply here: ${uniqueReferralUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-3.5 rounded-xl shadow transition flex items-center justify-center space-x-2 text-xs sm:text-sm shrink-0">
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(uniqueReferralUrl)}&quote=${encodeURIComponent(
                      `Use my Sainex LED TV referral code (${profile.referralCode}) to claim 50%–80% monthly subsidy & +250 Welcome Loyalty Points!`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-3.5 rounded-xl shadow transition flex items-center justify-center space-x-2 text-xs sm:text-sm shrink-0">
                    <Share2 className="w-4 h-4" />
                    <span>Facebook</span>
                  </a>
                </div>
              </div>
            )}

            {/* Referral Activity History */}
            <div className="space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-[#171923]">
                Referred Friends & Earned Bonus Points ({profile.referralsCount || 0})
              </h3>
              {Array.isArray(profile.referredFriends) && profile.referredFriends.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {profile.referredFriends.map((rf: any, idx: number) => (
                    <div key={idx} className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center justify-between text-xs">
                      <div>
                        <span className="font-black text-[#171923] block">{rf.friendName}</span>
                        <span className="text-slate-500">{rf.applicationId} • {rf.date}</span>
                      </div>
                      <span className="bg-emerald-600 text-white font-black px-2.5 py-1 rounded-lg">
                        +{rf.bonusPoints} pts
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  No friends referred yet. Share your unique referral link above to start earning +500 bonus loyalty points per applicant!
                </p>
              )}
            </div>
          </div>

          {/* Loyalty Points Breakdown & Coupon Redemption */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-white p-7 rounded-3xl shadow-lg border border-blue-100 space-y-4">
              <h3 className="text-lg font-black text-[#171923] flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-[#7C3AED]" />
                <span>Points Earning Breakdown</span>
              </h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between p-3 rounded-xl bg-slate-50">
                  <span className="font-semibold text-slate-600">Application Signup Bonus</span>
                  <span className="font-black text-[#171923]">+{profile.breakdown?.signupBonus ?? 250} pts</span>
                </div>
                <div className="flex justify-between p-3 rounded-xl bg-slate-50">
                  <span className="font-semibold text-slate-600">TV Purchase Coins (5% Value)</span>
                  <span className="font-black text-[#171923]">+{profile.breakdown?.purchaseCoins || 0} pts</span>
                </div>
                <div className="flex justify-between p-3 rounded-xl bg-slate-50">
                  <span className="font-semibold text-slate-600">Subsidy Tier Bonus ({profile.subsidyPercent}%)</span>
                  <span className="font-black text-[#171923]">+{profile.breakdown?.subsidyBonusCoins || 0} pts</span>
                </div>
                <div className="flex justify-between p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="font-bold text-amber-900">Refer a Friend Bonus ({profile.referralsCount || 0} referrals)</span>
                  <span className="font-black text-amber-900">+{profile.breakdown?.referralBonusPoints || 0} pts</span>
                </div>
                {(profile.breakdown?.welcomeReferralBonus || 0) > 0 && (
                  <div className="flex justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="font-bold text-emerald-900">Friend Referral Welcome Bonus</span>
                    <span className="font-black text-emerald-800">+{profile.breakdown.welcomeReferralBonus} pts</span>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white p-7 rounded-3xl shadow-lg border border-blue-100 space-y-4">
              <h3 className="text-lg font-black text-[#171923] flex items-center space-x-2">
                <Gift className="w-5 h-5 text-emerald-600" />
                <span>Redeem Points for Future Discounts</span>
              </h3>
              <div className="space-y-3">
                {(profile.redeemableCoupons || []).map((coupon: any) => {
                  const canAfford = (profile.availablePoints ?? profile.totalPoints) >= coupon.pointsRequired;
                  return (
                    <div key={coupon.code} className="p-4 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-black text-[#171923] text-base block">{coupon.discount}</span>
                        <span className="text-xs text-slate-500 font-semibold">
                          Code: <span className="font-mono text-[#7C3AED]">{coupon.code}</span> • {coupon.pointsRequired} pts
                        </span>
                      </div>
                      <button
                        disabled={!canAfford || redeemingCode === coupon.code}
                        onClick={() => handleRedeemCoupon(coupon.code)}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition shrink-0">
                        {redeemingCode === coupon.code ? 'Redeeming...' : canAfford ? 'Redeem Now' : 'Need More Pts'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {Array.isArray(profile.redeemedCoupons) && profile.redeemedCoupons.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="text-xs font-black uppercase text-emerald-700 block">Your Active Redeemed Vouchers</span>
                  {profile.redeemedCoupons.map((v: any, idx: number) => (
                    <div key={idx} className="bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs font-bold text-emerald-900">
                      <span>{v.discount} ({v.voucherId})</span>
                      <div className="flex items-center space-x-2">
                        <span>-{v.pointsUsed} pts</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await copyTextSafe(v.voucherId);
                            setCopiedVoucherId(v.voucherId);
                            setTimeout(() => setCopiedVoucherId(null), 2000);
                          }}
                          className="bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg text-[11px] font-bold transition">
                          {copiedVoucherId === v.voucherId ? 'Copied!' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <ReferralLeaderboard
            currentReferralCode={profile.referralCode}
            userDistrict={profile.district}
            userState={profile.state}
            refreshTrigger={leaderboardRefresh}
            onNavigateApply={() => navigateTo('apply')}
            onApplyDistrictOffer={(offer) =>
              navigateTo('apply', {
                model: offer.name,
                offer: `${offer.localOffer} (${offer.discount} + ${offer.subsidyPercent}% Subsidy)`,
                subsidyPercent: offer.subsidyPercent,
                subsidyMonths: offer.defaultMonths,
                tvPrice: offer.price,
                district: offer.district,
                state: offer.state,
              })
            }
          />
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// CONTACT US & FEEDBACK PAGE
// ----------------------------------------------------------------------
function ContactPage({
  siteConfig,
  firebaseUser,
  onOpenLiveChat
}: {
  siteConfig: any;
  firebaseUser?: FirebaseUser | null;
  onOpenLiveChat?: () => void;
}) {
  const [form, setForm] = useState({ name: '', email: '', mobile: '', message: '' });
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [contactError, setContactError] = useState('');

  const [feedbackForm, setFeedbackForm] = useState({ name: '', rating: '5', feedback: '' });
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setContactError('');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setContactError(data.error || 'Could not send message. Please check all fields.');
        return;
      }
      if (firebaseUser) {
        try {
          await saveEnquiryToFirestore(firebaseUser, {
            name: form.name,
            email: form.email,
            mobile: form.mobile,
            enquiryType: 'Contact',
            message: form.message,
          });
        } catch (fsErr) {
          console.error('Firestore enquiry sync notice:', fsErr);
        }
      }
      setSent(true);
      setForm({ name: '', email: '', mobile: '', message: '' });
    } catch {
      setContactError('Network error sending message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackSending(true);
    setFeedbackError('');
    try {
      const feedbackMsg = `[Rating: ${feedbackForm.rating}/5 Stars] Feedback: ${feedbackForm.feedback}`;
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: feedbackForm.name,
          email: 'feedback@sainexcustomer.in',
          mobile: '',
          message: feedbackMsg
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedbackError(data.error || 'Could not submit feedback.');
        return;
      }
      if (firebaseUser) {
        try {
          await saveEnquiryToFirestore(firebaseUser, {
            name: feedbackForm.name,
            email: firebaseUser.email || 'feedback@sainexcustomer.in',
            mobile: '',
            enquiryType: 'Feedback',
            message: feedbackMsg,
          });
        } catch (fsErr) {
          console.error('Firestore feedback sync notice:', fsErr);
        }
      }
      setFeedbackSent(true);
      setFeedbackForm({ name: '', rating: '5', feedback: '' });
    } catch {
      setFeedbackError('Network error submitting feedback. Please try again.');
    } finally {
      setFeedbackSending(false);
    }
  };

  const portalShareUrl = window.location.href;
  const portalShareText = 'Check out Sainex LED TV Manufacturing Point — Get 50%–80% monthly subsidy (8–12 months) on 108+ LED TVs (24" to 85") with exchange bonuses & instant cashback!';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="bg-white p-8 rounded-3xl shadow-md border border-blue-50">
        <h1 className="text-3xl font-black text-[#171923]">Contact Us & Customer Feedback</h1>
        <p className="text-slate-600 text-sm mt-1">We are here to help you at Sainex LED TV Manufacturing Point, Pune, Maharashtra with 50%–80% monthly subsidies, exchange deals, and 108+ LED TV inquiries. Share your feedback below!</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-8 lg:p-12 rounded-3xl shadow-xl border border-blue-100 space-y-8">
          <h2 className="text-2xl font-black text-[#171923]">Send Us a Message</h2>
          {sent ? (
            <div className="bg-emerald-50 border border-emerald-200 p-6 rounded-2xl text-emerald-800 font-bold space-y-4">
              <p>Thank you! Your message has been sent to our support desk.</p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition">
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {contactError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-bold">
                  {contactError}
                </div>
              )}
              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">Your Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-[#171923] mb-2">Email *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#171923] mb-2">Mobile Number</label>
                  <input
                    type="tel"
                    value={form.mobile}
                    onChange={e => setForm({ ...form, mobile: e.target.value })}
                    className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-[#171923] mb-2">Message *</label>
                <textarea
                  required
                  rows={4}
                  value={form.message}
                  onChange={e => setForm({ ...form, message: e.target.value })}
                  className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-[#7C3AED] text-sm font-semibold"
                ></textarea>
              </div>
              <button
                type="submit"
                disabled={sending}
                className="w-full bg-[#7C3AED] hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-4 rounded-xl shadow transition">
                {sending ? 'Sending Message...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white p-8 rounded-3xl shadow-xl border border-blue-100 space-y-6">
            <h3 className="text-xl font-black text-[#171923]">Helpline & Information</h3>
            <div className="space-y-4 text-sm text-slate-700">
              <a href={`tel:${siteConfig.contactPhone}`} className="flex items-center space-x-4 p-4 rounded-2xl bg-blue-50 hover:bg-blue-100 transition">
                <Phone className="w-6 h-6 text-[#7C3AED]" />
                <div>
                  <span className="block text-xs text-slate-500 font-bold uppercase">Toll Free Helpline</span>
                  <span className="font-black text-lg text-[#171923]">{siteConfig.contactPhone}</span>
                </div>
              </a>
              <a href={`mailto:${siteConfig.contactEmail}`} className="flex items-center space-x-4 p-4 rounded-2xl bg-blue-50 hover:bg-blue-100 transition">
                <Mail className="w-6 h-6 text-[#7C3AED]" />
                <div>
                  <span className="block text-xs text-slate-500 font-bold uppercase">Support Email</span>
                  <span className="font-black text-[#171923]">{siteConfig.contactEmail}</span>
                </div>
              </a>
              <div className="flex items-center space-x-4 p-4 rounded-2xl bg-blue-50">
                <MapPin className="w-6 h-6 text-[#7C3AED]" />
                <div>
                  <span className="block text-xs text-slate-500 font-bold uppercase">Office Location</span>
                  <span className="font-black text-[#171923]">{siteConfig.contactAddress}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Live Chat Support Card */}
          <div className="bg-gradient-to-r from-blue-900 to-[#7C3AED] text-white p-6 rounded-3xl shadow-xl space-y-4">
            <h4 className="font-black text-white text-base flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-emerald-300" />
              <span>Need Immediate Assistance?</span>
            </h4>
            <p className="text-xs text-blue-100 leading-relaxed">
              Launch our 24×7 AI Assistant live chat widget for instant answers on LED TVs, 50%–80% monthly subsidies, document uploads, and application tracking.
            </p>
            <button
              type="button"
              onClick={() => {
                if (onOpenLiveChat) onOpenLiveChat();
              }}
              className="bg-emerald-300 hover:bg-emerald-200 text-[#171923] font-black px-6 py-3.5 rounded-xl shadow-lg transition flex items-center justify-center space-x-2 w-full text-sm">
              <MessageCircle className="w-5 h-5" />
              <span>Open Live Chat Support</span>
            </button>
          </div>

          {/* Haryana Service Coverage Map Card */}
          <div className="bg-white p-6 rounded-3xl shadow-xl border border-blue-100 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-black text-[#171923] text-base flex items-center space-x-2">
                <MapPin className="w-5 h-5 text-[#7C3AED]" />
                <span>Haryana Service Coverage Map</span>
              </h4>
              <span className="bg-emerald-100 text-emerald-800 text-[11px] font-black px-2.5 py-1 rounded-full">
                All Districts Active
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Displaying statewide delivery hubs and subsidy verification centers across Gurgaon, Faridabad, Panipat, Ambala, Hisar, Rohtak, Kaithal, and all Haryana districts.
            </p>
            <div className="rounded-2xl overflow-hidden shadow-md border border-blue-200">
              <img
                src="/src/assets/images/haryana_service_map_1795854301525.jpg"
                alt="Haryana Service Coverage Map"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-cover hover:scale-105 transition duration-500"
              />
            </div>
          </div>

          {/* Social Media Sharing Card */}
          <div className="bg-white p-6 rounded-3xl shadow-xl border border-blue-100 space-y-4">
            <h4 className="font-black text-[#171923] text-base flex items-center space-x-2">
              <Share2 className="w-5 h-5 text-[#7C3AED]" />
              <span>Share Portal with Friends & Family</span>
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Help others claim up to 50%–80% monthly subsidy on 108+ LED TVs from Sainex LED TV Manufacturing Point, Pune.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${portalShareText} ${portalShareUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold p-3 rounded-xl text-xs flex flex-col items-center justify-center space-y-1 transition shadow">
                <MessageCircle className="w-5 h-5" />
                <span>WhatsApp</span>
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(portalShareUrl)}&quote=${encodeURIComponent(portalShareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold p-3 rounded-xl text-xs flex flex-col items-center justify-center space-y-1 transition shadow">
                <Share2 className="w-5 h-5" />
                <span>Facebook</span>
              </a>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent('Claim 50%–80% monthly subsidy on 108+ LED TVs at Sainex LED TV Manufacturing Point!')}&url=${encodeURIComponent(portalShareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-sky-500 hover:bg-sky-600 text-white font-bold p-3 rounded-xl text-xs flex flex-col items-center justify-center space-y-1 transition shadow">
                <ArrowRight className="w-5 h-5" />
                <span>Twitter / X</span>
              </a>
              <button
                type="button"
                onClick={async () => {
                  await copyTextSafe(portalShareUrl);
                  setCopiedPortalLink(true);
                  setTimeout(() => setCopiedPortalLink(false), 2500);
                }}
                className="bg-slate-800 hover:bg-slate-900 text-white font-bold p-3 rounded-xl text-xs flex flex-col items-center justify-center space-y-1 transition shadow">
                {copiedPortalLink ? <Check className="w-5 h-5 text-emerald-400" /> : <Copy className="w-5 h-5" />}
                <span>{copiedPortalLink ? 'Copied!' : 'Copy Link'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Customer Feedback & Rating Section at the Very Bottom */}
      <div className="bg-gradient-to-br from-[#171923] to-[#7C3AED] text-white p-8 lg:p-12 rounded-3xl shadow-xl space-y-6">
        <div className="max-w-2xl">
          <span className="bg-emerald-300 text-[#171923] text-xs font-black px-3 py-1.5 rounded-lg uppercase tracking-wider">
            We Value Your Experience
          </span>
          <h2 className="text-2xl lg:text-3xl font-black mt-2">Submit Your Customer Feedback</h2>
          <p className="text-slate-200 text-sm mt-1">
            Share your experience with Sainex LED TV Manufacturing Point, monthly subsidy plans, or delivery.
          </p>
        </div>

        {feedbackSent ? (
          <div className="bg-emerald-600 text-white p-6 rounded-2xl font-bold text-center space-y-4">
            <p>Thank you! Your feedback has been received and logged in our quality assurance system.</p>
            <button
              type="button"
              onClick={() => setFeedbackSent(false)}
              className="bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-black px-5 py-2.5 rounded-xl transition">
              Submit Another Feedback
            </button>
          </div>
        ) : (
          <form onSubmit={handleFeedbackSubmit} className="space-y-6 bg-white/10 backdrop-blur-md p-6 lg:p-8 rounded-2xl border border-white/20">
            {feedbackError && (
              <div className="bg-red-500/20 border border-red-300/40 text-red-100 px-4 py-3 rounded-xl text-xs font-bold">
                {feedbackError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-cyan-200 mb-2">Your Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Enter your name"
                  value={feedbackForm.name}
                  onChange={e => setFeedbackForm({ ...feedbackForm, name: e.target.value })}
                  className="w-full p-4 rounded-xl bg-white/90 text-[#171923] text-sm font-semibold focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-cyan-200 mb-2">Rating (1 to 5 Stars) *</label>
                <select
                  value={feedbackForm.rating}
                  onChange={e => setFeedbackForm({ ...feedbackForm, rating: e.target.value })}
                  className="w-full p-4 rounded-xl bg-white/90 text-[#171923] text-sm font-bold focus:outline-none">
                  <option value="5">★★★★★ (5/5 Stars - Excellent)</option>
                  <option value="4">★★★★☆ (4/5 Stars - Very Good)</option>
                  <option value="3">★★★☆☆ (3/5 Stars - Good)</option>
                  <option value="2">★★☆☆☆ (2/5 Stars - Fair)</option>
                  <option value="1">★☆☆☆☆ (1/5 Stars - Needs Improvement)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-cyan-200 mb-2">Your Feedback / Review *</label>
              <textarea
                required
                rows={3}
                placeholder="Tell us about your LED TV model, monthly subsidy payout, or factory service..."
                value={feedbackForm.feedback}
                onChange={e => setFeedbackForm({ ...feedbackForm, feedback: e.target.value })}
                className="w-full p-4 rounded-xl bg-white/90 text-[#171923] text-sm font-semibold focus:outline-none"
              ></textarea>
            </div>
            <button
              type="submit"
              disabled={feedbackSending}
              className="bg-emerald-300 hover:bg-emerald-200 disabled:opacity-60 text-[#171923] font-black px-8 py-4 rounded-xl shadow-lg transition text-base">
              {feedbackSending ? 'Submitting...' : 'Submit Customer Feedback'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// LEGAL PAGES
// ----------------------------------------------------------------------
function PrivacyPage({ siteConfig }: { siteConfig: any }) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6 bg-white my-12 rounded-3xl shadow-lg border">
      <h1 className="text-3xl font-black text-[#171923]">Privacy Policy</h1>
      <p className="text-slate-600 text-sm leading-relaxed">
        {siteConfig.brandName} {siteConfig.brandSub} uses the information you submit to review applications, respond to support requests, administer rewards, and manage related records. Uploaded customer documents are kept in private object storage and are accessible only to authorized administrators.
      </p>
    </div>
  );
}

function TermsPage({ siteConfig }: { siteConfig: any }) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6 bg-white my-12 rounded-3xl shadow-lg border">
      <h1 className="text-3xl font-black text-[#171923]">Terms and Conditions</h1>
      <p className="text-slate-600 text-sm leading-relaxed">
        By accessing {siteConfig.brandName} ({siteConfig.brandSub}), you agree to abide by all verification guidelines of Sainex LED TV Manufacturing Point, Pune, Maharashtra regarding LED TV monthly subsidy plans (50%–80% over 8–12 months), cashback benefits, exchange deals, and product catalog applications.
      </p>
    </div>
  );
}
