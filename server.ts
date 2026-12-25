import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { isVerifiedApplicationOwner, type VerifiedCustomer } from './src/customer-security.ts';
import { InvalidDocumentError, validateDocumentUpload } from './src/document-security.ts';
import { shouldCreditReferralReward } from './src/referral-security.ts';
import {
  deleteApplicationRecord,
  deletePrivateDocument,
  downloadPrivateDocument,
  isSupabaseConfigured,
  loadApplications,
  persistApplication,
  uploadPrivateDocument,
} from './supabase-store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '36mb' }));

// Production sessions must use an independently provisioned secret, never the admin passcode.
const configuredSessionSecret = String(process.env.SESSION_SECRET || '').trim();
if (process.env.NODE_ENV === 'production' && configuredSessionSecret.length < 32) {
  throw new Error('SESSION_SECRET must be set to at least 32 characters in production.');
}
const SESSION_SECRET =
  configuredSessionSecret || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Server-side admin passcode and optional updated hash credentials
// The admin passcode comes ONLY from the server environment (ADMIN_PASSCODE).
// Never commit a real passcode: this repository is public.
const DEFAULT_ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || crypto.randomBytes(24).toString('hex');
if (!process.env.ADMIN_PASSCODE) {
  console.warn('[security] ADMIN_PASSCODE is not set: admin login stays locked until it is set in the server environment.');
}

// Brute-force slow-down: the more recent failed admin logins, the longer each attempt waits (max 5s).
const adminLoginFailures: number[] = [];
function recentAdminLoginFailures(): number {
  const cutoff = Date.now() - 10 * 60 * 1000;
  while (adminLoginFailures.length && adminLoginFailures[0] < cutoff) adminLoginFailures.shift();
  return adminLoginFailures.length;
}
function noteAdminLoginFailure(): void {
  adminLoginFailures.push(Date.now());
  if (adminLoginFailures.length > 1000) adminLoginFailures.shift();
}
const adminCredentials: {
  email: string | null;
  salt: string | null;
  hash: string | null;
  passcodeVersion?: number;
} = {
  email: 'admin@sainex.in',
  salt: null,
  hash: null,
  passcodeVersion: 1,
};

function hashPassword(password: string, salt?: string) {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createSessionToken(email: string): string {
  const payload = JSON.stringify({
    email,
    role: 'admin',
    exp: Date.now() + TOKEN_TTL_MS,
  });
  const encoded = Buffer.from(payload).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): { email: string; role: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    if (!timingSafeMatch(sig, expectedSig)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!decoded || decoded.role !== 'admin' || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return { email: decoded.email, role: 'admin' };
  } catch {
    return null;
  }
}

async function getStoredDocument(appId: string, storagePath: string) {
  const safeAppId = String(appId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanPath = String(storagePath || '').trim();
  const appItem = db.applications.find(application => application.id === safeAppId);
  const document = Array.isArray(appItem?.documents)
    ? appItem.documents.find((item: any) => item.storagePath === cleanPath)
    : null;
  if (!safeAppId || !cleanPath.startsWith(`applications/${safeAppId}/`) || !document) {
    return null;
  }
  const stored = await downloadPrivateDocument(cleanPath);
  if (!stored) return null;
  return {
    buffer: stored.bytes,
    mimeType: String(document.mimeType || stored.mimeType),
    filename: String(document.name || 'document'),
  };
}

async function storeUploadedDocument(
  appId: string,
  docItem: Record<string, unknown>
): Promise<{ name: string; type: string; size: string; mimeType: string; storagePath: string }> {
  const validated = validateDocumentUpload(docItem);
  const safeAppId = String(appId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeAppId) throw new Error('Invalid application ID for document storage.');
  const storagePath = `applications/${safeAppId}/${crypto.randomBytes(16).toString('hex')}-${validated.name}`;
  await uploadPrivateDocument(storagePath, validated.bytes, validated.mimeType);
  return {
    name: validated.name,
    type: validated.type,
    size: validated.size,
    mimeType: validated.mimeType,
    storagePath,
  };
}

async function cleanupStoredDocuments(documents: Array<{ storagePath: string }>): Promise<void> {
  const results = await Promise.allSettled(
    documents.map(document => deletePrivateDocument(document.storagePath))
  );
  const failedCount = results.filter(result => result.status === 'rejected').length;
  if (failedCount > 0) {
    console.error(`Failed to clean up ${failedCount} unreferenced private document(s).`);
  }
}

function resolveDocumentDownloadUrl(appId: string, storagePath: string): string | null {
  const safeAppId = String(appId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanPath = String(storagePath || '').trim();
  const appItem = db.applications.find(application => application.id === safeAppId);
  const documents = Array.isArray(appItem?.documents) ? appItem.documents : [];
  if (
    safeAppId &&
    cleanPath.startsWith(`applications/${safeAppId}/`) &&
    documents.some((item: any) => item.storagePath === cleanPath)
  ) {
    return `/api/admin/applications/${encodeURIComponent(safeAppId)}/document-raw?path=${encodeURIComponent(cleanPath)}`;
  }
  return null;
}

function getFirebaseApiKey(): string {
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      return String(parsed?.apiKey || '').trim();
    }
  } catch {
    // ignore missing config
  }
  return '';
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedCustomer | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey || !idToken) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data: any = await res.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user || !user.localId || !user.email) return null;
    return {
      id: String(user.localId),
      email: String(user.email),
      fullName: String(user.displayName || String(user.email).split('@')[0] || ''),
      emailVerified: user.emailVerified === true,
    };
  } catch {
    return null;
  }
}

async function resolveCustomerFromRequest(req: express.Request): Promise<VerifiedCustomer | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const customer = await verifyFirebaseIdToken(token);
  return customer?.emailVerified ? customer : null;
}

async function respondWithCustomerAuth(
  req: express.Request,
  res: express.Response,
  statusCode: number
) {
  const authorization = req.headers.authorization;
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const customer = token ? await verifyFirebaseIdToken(token) : null;
  if (!customer?.emailVerified) {
    return res.status(401).json({ error: 'Sign in with a verified customer account to continue.' });
  }

  const requestedEmail = String(req.body?.email || '').trim().toLowerCase();
  if (requestedEmail && requestedEmail !== customer.email.toLowerCase()) {
    return res.status(403).json({ error: 'The verified account does not match the requested email.' });
  }

  const matchedApps = db.applications.filter(a =>
    isVerifiedApplicationOwner(customer, { email: a.email })
  );
  return res.status(statusCode).json({
    token,
    user: { id: customer.id, email: customer.email, fullName: customer.fullName },
    applications: matchedApps.map(buildLoyaltyProfile),
  });
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Admin authentication required.' });
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
  }
  (req as any).admin = session;
  next();
}

function sanitizeUrl(url: unknown, fallback = ''): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

// SSE clients for instant real-time admin alerts
const adminSseClients = new Set<express.Response>();

function broadcastAdminEvent(eventName: string, data: unknown) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of adminSseClients) {
    try {
      client.write(payload);
    } catch {
      adminSseClients.delete(client);
    }
  }
}

// ----------------------------------------------------------------------
// GENERATE 108 LED TVs (12 MODELS x 9 SCREEN SIZES: 24" TO 85") + 36 OFFERS
// ----------------------------------------------------------------------
const TV_IMAGES = [
  'https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1601944179066-29786cb9d32a?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1571415060716-eebbb263a233?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1543512214-318c7553f230?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1461151304267-38535e780c79?auto=format&fit=crop&w=600&q=80'
];

const SIZE_SPECS = [
  { size: '24 Inch', baseMrp: 12990, basePrice: 8490, resPrefix: '1366x768 HD Ready', soundBase: 16, exchangeMax: 2000, cashbackBase: 800 },
  { size: '32 Inch', baseMrp: 19990, basePrice: 12990, resPrefix: '1366x768 HD / FHD Ready', soundBase: 20, exchangeMax: 3000, cashbackBase: 1500 },
  { size: '40 Inch', baseMrp: 26990, basePrice: 17990, resPrefix: '1920x1080 Full HD', soundBase: 24, exchangeMax: 4000, cashbackBase: 2000 },
  { size: '43 Inch', baseMrp: 32990, basePrice: 22990, resPrefix: '3840x2160 4K Ultra HD', soundBase: 30, exchangeMax: 5000, cashbackBase: 2500 },
  { size: '50 Inch', baseMrp: 42990, basePrice: 29490, resPrefix: '3840x2160 4K QLED / UHD', soundBase: 36, exchangeMax: 6500, cashbackBase: 3500 },
  { size: '55 Inch', baseMrp: 54990, basePrice: 35990, resPrefix: '4K UHD HDR10+ Dolby Vision', soundBase: 40, exchangeMax: 8000, cashbackBase: 4500 },
  { size: '65 Inch', baseMrp: 74990, basePrice: 46990, resPrefix: '4K QLED 120Hz Pro', soundBase: 50, exchangeMax: 10000, cashbackBase: 6000 },
  { size: '75 Inch', baseMrp: 114990, basePrice: 71990, resPrefix: '4K QLED Mini-LED Cinema', soundBase: 65, exchangeMax: 12500, cashbackBase: 8000 },
  { size: '85 Inch', baseMrp: 184990, basePrice: 109990, resPrefix: '4K Mini-LED 144Hz Flagship', soundBase: 80, exchangeMax: 15000, cashbackBase: 10000 }
];

const SERIES_TEMPLATES = [
  { series: 'LiteView', tag: 'Essential Smart', panel: 'A+ LED', subsidy: 50, months: 8, offerType: 'Up to 80% Subsidy', discountPct: 28, extraBadge: '50% Subsidy • 8 Mo Plan' },
  { series: 'VisionPro', tag: '4K Bezel-Less', panel: '4K IPS LED', subsidy: 55, months: 9, offerType: 'Mega Discount', discountPct: 30, extraBadge: '55% Subsidy • Free Wall Mount' },
  { series: 'Quantum', tag: 'QLED Vivid', panel: 'Quantum Dot QLED', subsidy: 60, months: 10, offerType: 'Instant Cashback', discountPct: 32, extraBadge: '60% Subsidy + Cashback' },
  { series: 'CineMax', tag: 'Dolby Cinema', panel: 'HDR10+ LED', subsidy: 65, months: 10, offerType: 'Exchange Offer', discountPct: 35, extraBadge: '65% Subsidy + Exchange' },
  { series: 'Apex', tag: '120Hz Gaming', panel: 'HDMI 2.1 Gaming', subsidy: 70, months: 12, offerType: 'Up to 80% Subsidy', discountPct: 38, extraBadge: '70% Subsidy • 12 Mo Plan' },
  { series: 'GrandCinema', tag: 'Theatre Pro', panel: 'QLED Dolby Vision', subsidy: 75, months: 12, offerType: 'Exchange Offer', discountPct: 40, extraBadge: '75% Subsidy + Big Exchange' },
  { series: 'Imperial', tag: 'Mini-LED Flagship', panel: 'Mini-LED Local Dimming', subsidy: 80, months: 12, offerType: 'Up to 80% Subsidy', discountPct: 42, extraBadge: '80% MAX Subsidy!' },
  { series: 'Lumina', tag: 'Google TV Edition', panel: 'Crystal UHD', subsidy: 55, months: 8, offerType: 'Instant Cashback', discountPct: 29, extraBadge: '55% Subsidy • 8 Mo Plan' },
  { series: 'NovaView', tag: 'Frameless Voice', panel: '4K Smart LED', subsidy: 62, months: 9, offerType: 'Mega Discount', discountPct: 33, extraBadge: '62% Subsidy + Voice Remote' },
  { series: 'UltraBright', tag: 'SunBright Outdoor', panel: 'High-Nit QLED', subsidy: 68, months: 11, offerType: 'Exchange Offer', discountPct: 36, extraBadge: '68% Subsidy + Exchange' },
  { series: 'AuraSmart', tag: 'Soundbar Edition', panel: 'Dolby Atmos QLED', subsidy: 72, months: 12, offerType: 'Special Combo', discountPct: 39, extraBadge: '72% Subsidy + Free Soundbar' },
  { series: 'TitanOLED', tag: 'Self-Lit OLED', panel: 'OLED Infinite Contrast', subsidy: 80, months: 12, offerType: 'Up to 80% Subsidy', discountPct: 45, extraBadge: '80% Subsidy + VIP Warranty' }
];

const HARYANA_HUBS: Array<{
  district: string;
  eta: string;
  localOffer: string;
}> = [
  { district: 'Gurugram', eta: 'Same-Day Express Hub Delivery', localOffer: 'Free Wall-Mount + Priority Home Demo' },
  { district: 'Faridabad', eta: 'Same-Day Express Hub Delivery', localOffer: 'Extra ₹1,000 Exchange Bonus + Free Setup' },
  { district: 'Panipat', eta: '24-Hour Hub Dispatch', localOffer: 'Free HDMI Cable + Zero-Fee Installation' },
  { district: 'Ambala', eta: '24-Hour Hub Dispatch', localOffer: 'Priority Subsidy Verification Desk' },
  { district: 'Hisar', eta: '24-48 Hour Regional Dispatch', localOffer: 'Extra ₹1,200 Rural/Urban Exchange Bonus' },
  { district: 'Rohtak', eta: '24-Hour Hub Dispatch', localOffer: 'Free Extended Surge Protector + Installation' },
  { district: 'Karnal', eta: '24-Hour Hub Dispatch', localOffer: 'Free Soundbar Wall Bracket + Same-Day KYC' },
  { district: 'Sonipat', eta: 'Same-Day Express Hub Delivery', localOffer: 'Instant ₹750 Cashback on UPI Delivery' },
  { district: 'Panchkula', eta: '24-Hour Hub Dispatch', localOffer: 'VIP 4K Calibration & Wall Installation' },
  { district: 'Kurukshetra', eta: '24-48 Hour Regional Dispatch', localOffer: 'Free Wall-Mount + 48h Express Setup' },
  { district: 'Sirsa', eta: '48-Hour District Hub Delivery', localOffer: 'Extra ₹1,500 Old CRT/LED Exchange Bonus' },
  { district: 'Bhiwani', eta: '48-Hour District Hub Delivery', localOffer: 'Free Doorstep Document Pickup & Setup' },
  { district: 'Yamunanagar', eta: '24-48 Hour Regional Dispatch', localOffer: 'Free Surge Guard + Priority Installation' },
  { district: 'Rewari', eta: '24-Hour Hub Dispatch', localOffer: 'Extra ₹1,000 Exchange + Free Wall-Mount' },
  { district: 'Jhajjar', eta: '24-Hour Hub Dispatch', localOffer: 'Priority Subsidy Approval + Free Setup' },
  { district: 'Kaithal', eta: '24-48 Hour Regional Dispatch', localOffer: 'Extra ₹1,200 Exchange Bonus + Free Wall-Mount' }
];

function generate108Products() {
  const list: any[] = [];
  let counter = 1;

  for (const sizeSpec of SIZE_SPECS) {
    for (let tIdx = 0; tIdx < SERIES_TEMPLATES.length; tIdx++) {
      const tpl = SERIES_TEMPLATES[tIdx];
      const tierMultiplier = 1 + tIdx * 0.045;
      const originalPrice = Math.round((sizeSpec.baseMrp * tierMultiplier) / 100) * 100 - 10;
      const price = Math.round((originalPrice * (100 - tpl.discountPct)) / 10000) * 100 - 10;
      const subsidyPercent = tpl.subsidy; // 50% to 80%
      const totalSubsidy = Math.round((price * subsidyPercent) / 100);
      const defaultMonths = tpl.months; // 8 to 12 months
      const monthlySubsidy = Math.round(totalSubsidy / defaultMonths);
      const exchangeBonus = Math.round(sizeSpec.exchangeMax + tIdx * 350);
      const cashback = Math.round(sizeSpec.cashbackBase + tIdx * 250);

      // Deterministic Haryana district availability (8 to 13 hubs per model so filtering reveals real hub availability)
      const availableDistricts: string[] = [];
      const districtHubOffers: Record<string, { eta: string; localOffer: string; stockCount: number }> = {};
      HARYANA_HUBS.forEach((hub, hIdx) => {
        const isAvailableInHub = ((counter + hIdx * 3 + tIdx) % 5) !== 0;
        if (isAvailableInHub) {
          availableDistricts.push(hub.district);
          districtHubOffers[hub.district] = {
            eta: hub.eta,
            localOffer: hub.localOffer,
            stockCount: 4 + ((counter + hIdx) % 15)
          };
        }
      });

      list.push({
        id: `prod-${counter}`,
        sku: `SNX-TV-${sizeSpec.size.replace(' Inch', '')}-${String(counter).padStart(3, '0')}`,
        size: sizeSpec.size,
        brandSeries: tpl.series,
        name: `${tpl.series} ${sizeSpec.size.replace(' Inch', '"')} ${tpl.tag} ${tpl.panel} TV`,
        panelType: tpl.panel,
        originalPrice,
        price,
        discount: `${tpl.discountPct}% OFF`,
        discountPercent: tpl.discountPct,
        subsidyPercent,
        totalSubsidy,
        defaultMonths,
        monthlySubsidy,
        exchangeBonus,
        cashback,
        offerType: tpl.offerType,
        extraBadge: tpl.extraBadge,
        resolution: `${sizeSpec.resPrefix} • ${tpl.panel}`,
        sound: `${sizeSpec.soundBase + (tIdx % 3) * 10}W Dolby Atmos / Stereo`,
        connectivity: '3-4 HDMI, 2-3 USB, Dual-Band Wi-Fi, Bluetooth 5.2',
        warranty: tIdx >= 6 ? '3 Years Comprehensive + Zero-Cost EMI' : '2 Years Brand Warranty + Free Installation',
        imageUrl: TV_IMAGES[(counter + tIdx) % TV_IMAGES.length],
        inStock: true,
        availableDistricts,
        districtHubOffers
      });
      counter++;
    }
  }
  return list;
}

function generateTopOffers(products: any[]) {
  const offerTypes = [
    { type: '50%-80% Subsidy', badgeSuffix: 'UP TO 80% SUBSIDY', descPrefix: 'Get direct monthly subsidy credit over 8 to 12 months' },
    { type: 'Exchange Offer', badgeSuffix: 'BIG EXCHANGE BONUS', descPrefix: 'Trade your old CRT/LCD/LED TV for maximum exchange value' },
    { type: 'Cashback', badgeSuffix: 'INSTANT CASHBACK', descPrefix: 'Instant UPI / Bank Card cashback + Zero Down Payment EMI' },
    { type: 'Special Discount', badgeSuffix: 'MEGA DEAL + COMBO', descPrefix: 'Special festive markdown + Free Soundbar / Wall Mount' }
  ];

  const offersList: any[] = [];
  // Pick 4 featured models per screen size (9 sizes x 4 = 36 top offers)
  for (let sIdx = 0; sIdx < SIZE_SPECS.length; sIdx++) {
    const sizeName = SIZE_SPECS[sIdx].size;
    const sizeProducts = products.filter(p => p.size === sizeName);
    for (let oIdx = 0; oIdx < 4; oIdx++) {
      const prod = sizeProducts[oIdx * 2] || sizeProducts[oIdx];
      const oMeta = offerTypes[oIdx];
      offersList.push({
        id: `off-${sIdx + 1}-${oIdx + 1}`,
        size: prod.size,
        title: `${prod.size} ${prod.brandSeries} — ${oMeta.badgeSuffix}`,
        type: oMeta.type,
        discountPercentage: prod.discountPercent,
        subsidyPercent: prod.subsidyPercent,
        subsidyMonths: prod.defaultMonths,
        monthlySubsidy: prod.monthlySubsidy,
        totalSubsidy: prod.totalSubsidy,
        exchangeBonus: prod.exchangeBonus,
        cashback: prod.cashback,
        originalPrice: prod.originalPrice,
        offerPrice: prod.price,
        model: prod.name,
        description: `${oMeta.descPrefix}. Up to ${prod.subsidyPercent}% Subsidy (₹${prod.monthlySubsidy.toLocaleString()}/mo for ${prod.defaultMonths} months) + ₹${prod.exchangeBonus.toLocaleString()} Exchange Bonus.`,
        badge: `${prod.subsidyPercent}% SUBSIDY`,
        discountBadge: prod.discount,
        validUntil: '2026-12-31'
      });
    }
  }
  return offersList;
}

const initialProducts = generate108Products();
const initialOffers = generateTopOffers(initialProducts);

// Editable Website Structure & Content Configuration
let siteConfig = {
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

interface EmailNotificationConfig {
  enabled: boolean;
  ownerEmail: string;
  secondaryEmail: string;
  notifyOnNewApplication: boolean;
  notifyHighSubsidy: boolean;
  notifyOnStatusUpdate: boolean;
  notifyOnContactForm: boolean;
  senderName: string;
  senderEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  smtpSecure: boolean;
}

let emailConfig: EmailNotificationConfig = {
  enabled: true,
  ownerEmail: process.env.OWNER_ALERT_EMAIL || 'lakshyagamer6067@gmail.com',
  secondaryEmail: '',
  notifyOnNewApplication: true,
  notifyHighSubsidy: true,
  notifyOnStatusUpdate: true,
  notifyOnContactForm: true,
  senderName: 'Sainex LED TV Manufacturing Alerts',
  senderEmail: 'alerts@sainexledtv.in',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || '',
  smtpSecure: process.env.SMTP_SECURE === 'true'
};

interface EmailNotificationLog {
  id: string;
  recipient: string;
  recipientType?: 'Owner' | 'Applicant';
  statusTrigger?: string;
  subject: string;
  previewText: string;
  htmlBody: string;
  status: 'Delivered' | 'Queued' | 'Failed' | 'Saved (SMTP Needed)';
  applicationId?: string;
  applicantName?: string;
  sentAt: string;
  deliveryType: 'SMTP' | 'Resend' | 'Admin Inbox Only' | 'Internal Service';
  errorMessage?: string;
  details?: Record<string, any>;
}

// In-memory database stores (real submissions only — zero fake customers or fake enquiries)
const db: {
  offers: any[];
  products: any[];
  applications: any[];
  messages: any[];
  emailLogs: EmailNotificationLog[];
} = {
  offers: initialOffers,
  products: initialProducts,
  applications: [],
  messages: [],
  emailLogs: []
};

const SMTP_MASK = '********';

function getEffectiveEmailTransport() {
  const smtpUser = (emailConfig.smtpUser || process.env.SMTP_USER || '').trim();
  const smtpPassword = (emailConfig.smtpPassword || process.env.SMTP_PASSWORD || '').trim();
  let smtpHost = (emailConfig.smtpHost || process.env.SMTP_HOST || '').trim();
  let smtpPort = Number(emailConfig.smtpPort || process.env.SMTP_PORT) || 587;
  let smtpSecure = Boolean(emailConfig.smtpSecure || process.env.SMTP_SECURE === 'true');

  if (!smtpHost && smtpUser.toLowerCase().endsWith('@gmail.com') && smtpPassword) {
    smtpHost = 'smtp.gmail.com';
    smtpPort = 465;
    smtpSecure = true;
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  return {
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPassword,
    resendApiKey,
    externalConfigured: Boolean((smtpHost && smtpUser && smtpPassword) || resendApiKey)
  };
}

function getSanitizedEmailConfigForAdmin() {
  const transport = getEffectiveEmailTransport();
  const hasPassword = Boolean(emailConfig.smtpPassword || process.env.SMTP_PASSWORD);
  return {
    ...emailConfig,
    smtpHost: emailConfig.smtpHost || process.env.SMTP_HOST || '',
    smtpUser: emailConfig.smtpUser || process.env.SMTP_USER || '',
    smtpPassword: hasPassword ? SMTP_MASK : '',
    hasSmtpPassword: hasPassword,
    externalConfigured: transport.externalConfigured,
    activeTransport: (transport.smtpHost && transport.smtpUser && transport.smtpPassword)
      ? 'SMTP'
      : transport.resendApiKey
      ? 'Resend'
      : 'None'
  };
}

async function deliverOutboundEmail(params: {
  to: string;
  cc?: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{
  deliveryType: EmailNotificationLog['deliveryType'];
  status: EmailNotificationLog['status'];
  errorMessage?: string;
}> {
  const transport = getEffectiveEmailTransport();
  const cleanSenderName = String(emailConfig.senderName || 'Sainex LED TV Alerts').replace(/[\r\n"]+/g, ' ').trim();

  if (transport.smtpHost && transport.smtpUser && transport.smtpPassword) {
    try {
      const effectivePass = transport.smtpHost.toLowerCase().includes('gmail')
        ? transport.smtpPassword.replace(/\s+/g, '')
        : transport.smtpPassword;
      const transporter = nodemailer.createTransport({
        host: transport.smtpHost,
        port: transport.smtpPort,
        secure: transport.smtpSecure,
        auth: {
          user: transport.smtpUser,
          pass: effectivePass
        },
        connectionTimeout: 6000,
        greetingTimeout: 6000,
        socketTimeout: 8000
      });
      const fromAddress = transport.smtpUser.includes('@') ? transport.smtpUser : emailConfig.senderEmail;
      await transporter.sendMail({
        from: `"${cleanSenderName}" <${fromAddress}>`,
        to: params.to,
        cc: params.cc || undefined,
        replyTo: params.replyTo || undefined,
        subject: params.subject,
        html: params.html,
        text: params.text
      });
      return { deliveryType: 'SMTP', status: 'Delivered' };
    } catch (err: any) {
      const msg = err?.message || 'SMTP dispatch error';
      console.warn('SMTP dispatch notice:', msg);
      if (!transport.resendApiKey) {
        return { deliveryType: 'SMTP', status: 'Failed', errorMessage: msg };
      }
      // SMTP ports are blocked on many free hosts (e.g. Render free): fall back to Resend over HTTPS.
      console.warn('Falling back to Resend after SMTP failure.');
    }
  }

  if (transport.resendApiKey) {
    try {
      const fromAddress = (process.env.RESEND_FROM_EMAIL || emailConfig.senderEmail || 'onboarding@resend.dev').trim();
      const resendRes = await fetch('https://api.resend.com/emails', {
      signal: AbortSignal.timeout(10000),
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${transport.resendApiKey}`
        },
        body: JSON.stringify({
          from: `${cleanSenderName} <${fromAddress}>`,
          to: [params.to],
          cc: params.cc ? [params.cc] : undefined,
          reply_to: params.replyTo || undefined,
          subject: params.subject,
          html: params.html,
          text: params.text
        })
      });
      if (!resendRes.ok) {
        const errData: any = await resendRes.json().catch(() => null);
        const msg = errData?.message || `Resend HTTP ${resendRes.status}`;
        console.warn('Resend dispatch notice:', msg);
        return { deliveryType: 'Resend', status: 'Failed', errorMessage: msg };
      }
      return { deliveryType: 'Resend', status: 'Delivered' };
    } catch (err: any) {
      const msg = err?.message || 'Resend dispatch error';
      console.warn('Resend dispatch notice:', msg);
      return { deliveryType: 'Resend', status: 'Failed', errorMessage: msg };
    }
  }

  return {
    deliveryType: 'Admin Inbox Only',
    status: 'Saved (SMTP Needed)',
    errorMessage: 'Configure Gmail App Password or SMTP in Admin → Email Alerts to receive real emails.'
  };
}

async function sendOwnerEmailAlert(appData: any, isTest = false): Promise<EmailNotificationLog | null> {
  if (!emailConfig.enabled && !isTest) {
    return null;
  }
  if (!emailConfig.notifyOnNewApplication && !isTest) {
    return null;
  }

  const recipient = (emailConfig.ownerEmail || 'lakshyagamer6067@gmail.com').trim();
  if (!recipient) return null;

  const isHighSubsidy = (Number(appData.subsidyPercent) >= 75) || (Number(appData.totalSubsidyAmount) >= 30000);
  const subjectPrefix = isTest ? '🧪 [TEST ALERT]' : (isHighSubsidy ? '🚨 [HIGH SUBSIDY ALERT]' : '🔔 [NEW SUBSIDY ALERT]');
  const cleanName = String(appData.fullName || 'Applicant').replace(/[\r\n]+/g, ' ');
  const cleanTvModel = String(appData.tvModel || 'Sainex LED TV').replace(/[\r\n]+/g, ' ');
  const subject = `${subjectPrefix} Application ${String(appData.id || '')}: ${cleanName} (${appData.subsidyPercent}% Subsidy • ${cleanTvModel})`;

  const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #171923; margin: 0; padding: 24px; color: #1e293b; }
        .card { max-width: 620px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.2); }
        .header { background: linear-gradient(135deg, #171923 0%, #7C3AED 100%); padding: 28px; text-align: center; color: #ffffff; }
        .brand { font-size: 13px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: #38bdf8; }
        .title { font-size: 22px; font-weight: 900; margin: 8px 0 0 0; }
        .badge { display: inline-block; padding: 4px 12px; background: #f59e0b; color: #171923; font-weight: 800; font-size: 12px; border-radius: 999px; margin-top: 10px; }
        .content { padding: 28px; }
        .highlight-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 14px; padding: 16px; margin-bottom: 20px; }
        .highlight-title { font-size: 12px; font-weight: 800; text-transform: uppercase; color: #065f46; }
        .highlight-val { font-size: 24px; font-weight: 900; color: #047857; margin-top: 4px; }
        .grid { width: 100%; border-collapse: collapse; margin-top: 12px; }
        .grid td { padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
        .label { color: #64748b; font-weight: 600; width: 38%; }
        .value { color: #0f172a; font-weight: 700; }
        .btn-wrap { text-align: center; margin-top: 28px; }
        .btn { display: inline-block; background: #7C3AED; color: #ffffff; font-weight: 800; font-size: 14px; padding: 14px 28px; border-radius: 12px; text-decoration: none; }
        .footer { background: #f8fafc; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div class="brand">Sainex LED TV Manufacturing Point • Pune, Maharashtra</div>
          <div class="title">${isTest ? '🧪 Test Email Alert' : '⚡ New Subsidy Application Received'}</div>
          <div class="badge">${escapeXml(appData.subsidyPercent)}% SUBSIDY • ${escapeXml(appData.subsidyMonths)} MONTHS PLAN</div>
        </div>
        <div class="content">
          <div class="highlight-box">
            <div class="highlight-title">Monthly Payout Scheduled</div>
            <div class="highlight-val">₹${(Number(appData.monthlySubsidyAmount) || 0).toLocaleString()} / month</div>
            <div style="font-size: 12px; color: #047857; margin-top: 4px;">Total Subsidy Benefit: ₹${(Number(appData.totalSubsidyAmount) || 0).toLocaleString()}</div>
          </div>
          <table class="grid">
            <tr><td class="label">Application ID:</td><td class="value" style="color: #7C3AED; font-family: monospace; font-size: 14px;">${escapeXml(appData.id)}</td></tr>
            <tr><td class="label">Applicant Full Name:</td><td class="value">${escapeXml(appData.fullName)}</td></tr>
            <tr><td class="label">Mobile Number:</td><td class="value">${escapeXml(appData.mobile)}</td></tr>
            <tr><td class="label">Email Address:</td><td class="value">${escapeXml(appData.email)}</td></tr>
            <tr><td class="label">Location:</td><td class="value">${escapeXml(appData.district)}, ${escapeXml(appData.state || 'Maharashtra')} (PIN: ${escapeXml(appData.pincode)})</td></tr>
            <tr><td class="label">Address:</td><td class="value">${escapeXml(appData.address)}</td></tr>
            <tr><td class="label">TV Model:</td><td class="value">${escapeXml(appData.tvModel)}</td></tr>
            <tr><td class="label">Old TV Exchange:</td><td class="value">${escapeXml(appData.exchangeIncluded || 'No')}</td></tr>
            <tr><td class="label">Invoice Ref:</td><td class="value">${escapeXml(appData.purchaseInvoiceDetails || 'N/A')} (${escapeXml(appData.purchaseDate || 'N/A')})</td></tr>
            <tr><td class="label">Submission Date:</td><td class="value">${escapeXml(appData.date || new Date().toLocaleDateString('en-GB'))}</td></tr>
            <tr><td class="label">Documents Attached:</td><td class="value">${appData.documents?.length || 0} file(s)</td></tr>
          </table>
          <div class="btn-wrap">
            <a href="/admin" class="btn">Open Owner Admin Portal to Verify Application</a>
          </div>
        </div>
        <div class="footer">
          This is an automated notification from Sainex LED TV Manufacturing Point Alert Dispatcher.<br>
          Delivered to Owner: ${escapeXml(recipient)}
        </div>
      </div>
    </body>
    </html>
  `;

  const textBody = `New Subsidy Application: ${appData.id} - ${appData.fullName}. TV Model: ${appData.tvModel}. ${appData.subsidyPercent}% Subsidy (₹${appData.monthlySubsidyAmount}/mo for ${appData.subsidyMonths} months). Mobile: ${appData.mobile}. Email: ${appData.email}. Location: ${appData.district}, ${appData.state || 'Maharashtra'}.`;
  const dispatch = await deliverOutboundEmail({
    to: recipient,
    cc: emailConfig.secondaryEmail || undefined,
    replyTo: appData.email || undefined,
    subject,
    html: htmlBody,
    text: textBody
  });

  const logEntry: EmailNotificationLog = {
    id: 'email-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    recipient,
    recipientType: 'Owner',
    statusTrigger: isTest ? 'Test Alert' : 'Submitted',
    subject,
    previewText: `${appData.fullName} applied for ${appData.subsidyPercent}% Subsidy on ${appData.tvModel} (₹${(appData.monthlySubsidyAmount || 0).toLocaleString()}/mo)`,
    htmlBody,
    status: dispatch.status,
    applicationId: appData.id,
    applicantName: appData.fullName,
    sentAt: new Date().toISOString(),
    deliveryType: dispatch.deliveryType,
    errorMessage: dispatch.errorMessage,
    details: {
      subsidyPercent: appData.subsidyPercent,
      subsidyMonths: appData.subsidyMonths,
      monthlySubsidyAmount: appData.monthlySubsidyAmount,
      totalSubsidyAmount: appData.totalSubsidyAmount,
      district: appData.district,
      mobile: appData.mobile
    }
  };

  db.emailLogs = db.emailLogs || [];
  db.emailLogs.unshift(logEntry);
  if (db.emailLogs.length > 100) db.emailLogs.pop();

  broadcastAdminEvent('new_email_notification', logEntry);
  return logEntry;
}

async function sendContactMessageEmailAlert(msgData: any): Promise<EmailNotificationLog | null> {
  if (!emailConfig.enabled || emailConfig.notifyOnContactForm === false) {
    return null;
  }

  const recipient = (emailConfig.ownerEmail || 'lakshyagamer6067@gmail.com').trim();
  if (!recipient) return null;

  const isFeedback = String(msgData.message || '').startsWith('[Rating:') || msgData.email === 'feedback@sainexcustomer.in';
  const cleanName = String(msgData.name || 'Visitor').replace(/[\r\n]+/g, ' ');
  const subject = isFeedback
    ? `⭐ [CUSTOMER FEEDBACK] ${cleanName} shared a rating — Sainex LED TV`
    : `📩 [NEW CONTACT ENQUIRY] Message from ${cleanName} — Sainex LED TV`;

  const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #171923; margin: 0; padding: 24px; color: #1e293b; }
        .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.2); }
        .header { background: linear-gradient(135deg, #171923 0%, #7C3AED 100%); padding: 26px; text-align: center; color: #ffffff; }
        .brand { font-size: 12px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: #38bdf8; }
        .title { font-size: 21px; font-weight: 900; margin: 8px 0 0 0; }
        .content { padding: 26px; font-size: 14px; line-height: 1.6; }
        .msg-box { background: #f8fafc; border-left: 4px solid #7C3AED; padding: 16px; border-radius: 8px; margin: 16px 0; white-space: pre-wrap; color: #0f172a; }
        .grid { width: 100%; border-collapse: collapse; margin-top: 10px; }
        .grid td { padding: 9px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
        .label { color: #64748b; font-weight: 600; width: 35%; }
        .value { color: #0f172a; font-weight: 700; }
        .footer { background: #f8fafc; padding: 14px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div class="brand">Sainex LED TV Manufacturing Point • Pune, Maharashtra</div>
          <div class="title">${isFeedback ? '⭐ New Customer Feedback Received' : '📩 New Contact Form Enquiry'}</div>
        </div>
        <div class="content">
          <table class="grid">
            <tr><td class="label">Reference ID:</td><td class="value">${escapeXml(msgData.id)}</td></tr>
            <tr><td class="label">Full Name:</td><td class="value">${escapeXml(msgData.name)}</td></tr>
            <tr><td class="label">Email Address:</td><td class="value">${escapeXml(msgData.email)}</td></tr>
            <tr><td class="label">Mobile Number:</td><td class="value">${escapeXml(msgData.mobile || 'Not provided')}</td></tr>
            <tr><td class="label">Submitted Date:</td><td class="value">${escapeXml(msgData.date)}</td></tr>
          </table>
          <div class="msg-box">
            <strong>Message / Feedback:</strong><br><br>${escapeXml(msgData.message)}
          </div>
          <p style="font-size: 12px; color: #64748b;">Saved in your Owner Admin Portal under <strong>Messages</strong>.</p>
        </div>
        <div class="footer">
          Automated Contact Notification from Sainex LED TV Manufacturing Point.<br>
          Delivered to Owner: ${escapeXml(recipient)}
        </div>
      </div>
    </body>
    </html>
  `;

  const textBody = `${isFeedback ? 'Customer Feedback' : 'Contact Enquiry'} (${msgData.id})\nFrom: ${msgData.name}\nEmail: ${msgData.email}\nMobile: ${msgData.mobile || 'N/A'}\nDate: ${msgData.date}\n\nMessage:\n${msgData.message}`;

  const dispatch = await deliverOutboundEmail({
    to: recipient,
    cc: emailConfig.secondaryEmail || undefined,
    replyTo: msgData.email && msgData.email !== 'feedback@sainexcustomer.in' ? msgData.email : undefined,
    subject,
    html: htmlBody,
    text: textBody
  });

  const logEntry: EmailNotificationLog = {
    id: 'email-msg-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    recipient,
    recipientType: 'Owner',
    statusTrigger: isFeedback ? 'Feedback Form' : 'Contact Form',
    subject,
    previewText: `${msgData.name}: ${String(msgData.message || '').slice(0, 120)}`,
    htmlBody,
    status: dispatch.status,
    applicationId: msgData.id,
    applicantName: msgData.name,
    sentAt: new Date().toISOString(),
    deliveryType: dispatch.deliveryType,
    errorMessage: dispatch.errorMessage,
    details: {
      email: msgData.email,
      mobile: msgData.mobile
    }
  };

  db.emailLogs = db.emailLogs || [];
  db.emailLogs.unshift(logEntry);
  if (db.emailLogs.length > 100) db.emailLogs.pop();

  broadcastAdminEvent('new_email_notification', logEntry);
  return logEntry;
}

async function sendDocumentUploadEmailAlert(appData: any, addedDocs: any[]): Promise<EmailNotificationLog | null> {
  if (!emailConfig.enabled) return null;
  const recipient = (emailConfig.ownerEmail || 'lakshyagamer6067@gmail.com').trim();
  if (!recipient) return null;

  const cleanName = String(appData.fullName || 'Applicant').replace(/[\r\n]+/g, ' ');
  const subject = `📎 [DOCUMENTS UPLOADED] ${String(appData.id || '')}: ${cleanName} attached ${addedDocs.length} document(s)`;
  const docListHtml = addedDocs
    .map(d => `<li><strong>${escapeXml(d.type || 'Document')}:</strong> ${escapeXml(d.name || 'file')} (${escapeXml(d.size || '')})</li>`)
    .join('');

  const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="font-family: sans-serif; background: #171923; padding: 24px; color: #1e293b;">
      <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #171923 0%, #7C3AED 100%); color: #ffffff; padding: 24px; text-align: center;">
          <div style="font-size: 12px; font-weight: 800; color: #38bdf8;">SAINEX LED TV MANUFACTURING POINT</div>
          <h2 style="margin: 8px 0 0 0;">📎 Additional Documents Uploaded</h2>
        </div>
        <div style="padding: 24px; font-size: 14px; line-height: 1.6;">
          <p><strong>Applicant:</strong> ${escapeXml(appData.fullName)} (${escapeXml(appData.id)})</p>
          <p><strong>Mobile / Email:</strong> ${escapeXml(appData.mobile)} • ${escapeXml(appData.email)}</p>
          <p><strong>Newly Attached Files (${addedDocs.length}):</strong></p>
          <ul>${docListHtml}</ul>
          <p style="font-size: 12px; color: #64748b;">Total documents now on file: ${(appData.documents || []).length}. Open the Admin Portal to inspect and verify.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  const dispatch = await deliverOutboundEmail({
    to: recipient,
    cc: emailConfig.secondaryEmail || undefined,
    replyTo: appData.email || undefined,
    subject,
    html: htmlBody,
    text: `${appData.fullName} (${appData.id}) uploaded ${addedDocs.length} new document(s): ${addedDocs.map(d => d.name).join(', ')}`
  });

  const logEntry: EmailNotificationLog = {
    id: 'email-doc-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    recipient,
    recipientType: 'Owner',
    statusTrigger: 'Documents Uploaded',
    subject,
    previewText: `${appData.fullName} (${appData.id}) uploaded ${addedDocs.length} verification document(s)`,
    htmlBody,
    status: dispatch.status,
    applicationId: appData.id,
    applicantName: appData.fullName,
    sentAt: new Date().toISOString(),
    deliveryType: dispatch.deliveryType,
    errorMessage: dispatch.errorMessage,
    details: { documentsAdded: addedDocs.length }
  };

  db.emailLogs = db.emailLogs || [];
  db.emailLogs.unshift(logEntry);
  if (db.emailLogs.length > 100) db.emailLogs.pop();

  broadcastAdminEvent('new_email_notification', logEntry);
  return logEntry;
}

async function sendApplicantStatusEmail(
  appData: any,
  nextStatus: 'Verified' | 'Approved' | 'Rejected'
): Promise<EmailNotificationLog | null> {
  if (!emailConfig.enabled || !emailConfig.notifyOnStatusUpdate) {
    return null;
  }

  const recipient = String(appData.email || '').trim();
  if (!recipient) return null;

  const isVerified = nextStatus === 'Verified';
  const isApproved = nextStatus === 'Approved';
  const isPositive = isVerified || isApproved;
  const safeAppId = String(appData.id || '').replace(/[\r\n]+/g, ' ');
  const subject = isApproved
    ? `🎉 [APPROVED] Subsidy Application ${safeAppId} Approved — Sainex LED TV`
    : isVerified
    ? `✅ [VERIFIED] Subsidy Application ${safeAppId} Documents Cleared — Sainex LED TV`
    : `⚠️ [ACTION REQUIRED] Subsidy Application ${safeAppId} Status: Rejected — Sainex LED TV`;

  const bannerColor = isPositive ? 'linear-gradient(135deg, #064e3b 0%, #059669 100%)' : 'linear-gradient(135deg, #7f1d1d 0%, #dc2626 100%)';
  const badgeBg = isPositive ? '#d1fae5' : '#fee2e2';
  const badgeText = isPositive ? '#065f46' : '#991b1b';
  const headline = isApproved
    ? '🎉 Your Subsidy Application Is Approved!'
    : isVerified
    ? '✅ Your Documents & Application Are Verified!'
    : '⚠️ Important Update on Your Subsidy Application';
  const safeFullName = escapeXml(appData.fullName);
  const introText = isApproved
    ? `Congratulations, ${safeFullName}! Your subsidy application (${escapeXml(appData.id)}) has been approved by Sainex LED TV Manufacturing Point. Your monthly subsidy plan is now active — the details are below.`
    : isVerified
    ? `Great news, ${safeFullName}! Our verification desk at Sainex LED TV Manufacturing Point has verified your invoice and identity documents. Your application is now queued for final payout approval.`
    : `Dear ${safeFullName}, after reviewing your subsidy application (${escapeXml(appData.id)}), our verification team could not clear it at this stage. Please review the remarks below and re-upload valid documents if applicable.`;

  const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
        .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.1); }
        .header { background: ${bannerColor}; padding: 28px; text-align: center; color: #ffffff; }
        .brand { font-size: 12px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; opacity: 0.9; }
        .title { font-size: 21px; font-weight: 900; margin: 8px 0 0 0; }
        .badge { display: inline-block; padding: 5px 14px; background: ${badgeBg}; color: ${badgeText}; font-weight: 800; font-size: 12px; border-radius: 999px; margin-top: 12px; }
        .content { padding: 28px; font-size: 14px; line-height: 1.6; }
        .remarks-box { background: #f8fafc; border-left: 4px solid ${isPositive ? '#059669' : '#dc2626'}; padding: 14px 16px; border-radius: 8px; margin: 18px 0; }
        .grid { width: 100%; border-collapse: collapse; margin-top: 12px; }
        .grid td { padding: 9px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
        .label { color: #64748b; font-weight: 600; width: 42%; }
        .value { color: #0f172a; font-weight: 700; }
        .footer { background: #f8fafc; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div class="brand">Sainex LED TV Manufacturing Point • Pune, Maharashtra</div>
          <div class="title">${headline}</div>
          <div class="badge">STATUS: ${escapeXml(nextStatus.toUpperCase())}</div>
        </div>
        <div class="content">
          <p>${introText}</p>
          <div class="remarks-box">
            <strong>${isVerified ? 'Verification Remarks' : 'Remarks from our team'}:</strong><br>
            ${escapeXml(appData.adminRemarks || (isApproved ? 'Approved with monthly subsidy plan.' : isVerified ? 'Documents verified cleanly. Moving to final approval.' : 'Submitted documents did not match invoice verification criteria.'))}
          </div>
          <table class="grid">
            <tr><td class="label">Application ID:</td><td class="value">${escapeXml(appData.id)}</td></tr>
            <tr><td class="label">LED TV Model:</td><td class="value">${escapeXml(appData.tvModel)}</td></tr>
            <tr><td class="label">Subsidy Plan:</td><td class="value">${escapeXml(appData.subsidyPercent)}% Subsidy • ${escapeXml(appData.subsidyMonths)} Months</td></tr>
            <tr><td class="label">Monthly Payout:</td><td class="value">₹${(Number(appData.monthlySubsidyAmount) || 0).toLocaleString()} / month</td></tr>
          </table>
        </div>
        <div class="footer">
          Automated Status Notification from Sainex LED TV Manufacturing Point.<br>
          Sent to Applicant: ${escapeXml(recipient)}
        </div>
      </div>
    </body>
    </html>
  `;

  const dispatch = await deliverOutboundEmail({
    to: recipient,
    subject,
    html: htmlBody,
    text: `${headline} Application ID: ${appData.id}. Status: ${nextStatus}. Remarks: ${appData.adminRemarks || ''}`
  });

  const logEntry: EmailNotificationLog = {
    id: 'email-status-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    recipient,
    recipientType: 'Applicant',
    statusTrigger: nextStatus,
    subject,
    previewText: `Applicant status updated to ${nextStatus} for ${appData.fullName} (${appData.id}) — ${appData.tvModel}`,
    htmlBody,
    status: dispatch.status,
    applicationId: appData.id,
    applicantName: appData.fullName,
    sentAt: new Date().toISOString(),
    deliveryType: dispatch.deliveryType,
    errorMessage: dispatch.errorMessage,
    details: {
      nextStatus,
      subsidyPercent: appData.subsidyPercent,
      subsidyMonths: appData.subsidyMonths,
      monthlySubsidyAmount: appData.monthlySubsidyAmount,
      district: appData.district,
      mobile: appData.mobile
    }
  };

  db.emailLogs = db.emailLogs || [];
  db.emailLogs.unshift(logEntry);
  if (db.emailLogs.length > 100) db.emailLogs.pop();

  appData.emailNotifications = Array.isArray(appData.emailNotifications) ? appData.emailNotifications : [];
  appData.emailNotifications.unshift({
    id: logEntry.id,
    status: nextStatus,
    recipient,
    subject,
    previewText: logEntry.previewText,
    deliveryType: dispatch.deliveryType,
    deliveryStatus: dispatch.status,
    sentAt: logEntry.sentAt
  });

  broadcastAdminEvent('new_email_notification', logEntry);
  return logEntry;
}

function getRealStats() {
  return {
    totalApplications: db.applications.length,
    approvedApplications: db.applications.filter(a => a.status === 'Approved').length,
    pendingApplications: db.applications.filter(a => a.status !== 'Approved' && a.status !== 'Rejected').length,
    rejectedApplications: db.applications.filter(a => a.status === 'Rejected').length,
  };
}

// ----------------------------------------------------------------------
// PUBLIC ENDPOINTS
// ----------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ----------------------------------------------------------------------
// CUSTOMER AUTHENTICATION ENDPOINTS (verified Firebase accounts only)
// ----------------------------------------------------------------------
app.post('/api/auth/signup', (req, res) => respondWithCustomerAuth(req, res, 201));

app.post('/api/auth/login', (req, res) => respondWithCustomerAuth(req, res, 200));

app.get('/api/auth/me', async (req, res) => {
  const user = await resolveCustomerFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized: Please sign in.' });
  }
  const matchedApps = db.applications.filter(a => a.email.toLowerCase() === user.email.toLowerCase());
  res.json({
    user: { id: user.id, email: user.email, fullName: user.fullName },
    applications: matchedApps.map(buildLoyaltyProfile),
  });
});

app.get('/api/public-summary', (_req, res) => {
  const realStats = getRealStats();
  res.json({
    siteConfig,
    offers: db.offers,
    products: db.products,
    publicStats: {
      totalApplications: realStats.totalApplications,
      approvedApplications: realStats.approvedApplications,
      totalProducts: db.products.length,
      totalOffers: db.offers.length
    }
  });
});

app.get('/api/offers', (_req, res) => {
  res.json(db.offers);
});

app.get('/api/products', (req, res) => {
  const districtParam = String(req.query?.district || '').trim();
  if (!districtParam || districtParam.toLowerCase() === 'all') {
    return res.json(db.products);
  }
  const filtered = db.products.filter(p =>
    !Array.isArray(p.availableDistricts) || p.availableDistricts.some((d: string) => d.toLowerCase() === districtParam.toLowerCase())
  );
  res.json(filtered);
});

app.get('/api/applications/:id', async (req, res) => {
  const customer = await resolveCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in with a verified customer account to view this application.' });
  }

  const idParam = String(req.params.id || '').trim().toLowerCase();
  const appItem = db.applications.find(a => a.id.toLowerCase() === idParam);
  if (!appItem || !isVerifiedApplicationOwner(customer, { email: appItem.email })) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  res.json({
    id: appItem.id,
    fullName: appItem.fullName,
    mobile: appItem.mobile,
    email: appItem.email,
    district: appItem.district,
    state: appItem.state,
    selectedItem: appItem.selectedItem,
    tvModel: appItem.tvModel,
    subsidyPercent: appItem.subsidyPercent,
    subsidyMonths: appItem.subsidyMonths,
    monthlySubsidyAmount: appItem.monthlySubsidyAmount,
    totalSubsidyAmount: appItem.totalSubsidyAmount,
    status: appItem.status,
    date: appItem.date,
    adminRemarks: appItem.adminRemarks,
    documentsCount: Array.isArray(appItem.documents) ? appItem.documents.length : 0,
    emailNotifications: Array.isArray(appItem.emailNotifications) ? appItem.emailNotifications : []
  });
});

function getLoyaltyTierDetails(points: number) {
  if (points >= 3500) {
    return {
      name: 'Platinum',
      label: 'Platinum Member',
      description: 'Elite Factory Ambassador — Maximum rewards priority, VIP warranty support & ₹1,500+ voucher access.',
      minPoints: 3500,
      nextTierName: null,
      nextTierPoints: null,
      pointsToNext: 0,
      perks: ['VIP Priority Payout Desk', '₹1,500 OFF Mega Vouchers', 'Dedicated Warranty Care']
    };
  }
  if (points >= 2000) {
    return {
      name: 'Gold',
      label: 'Gold Member',
      description: 'VIP Savings Tier — Unlocks ₹1,500 OFF mega vouchers, priority delivery & bonus exchange perks.',
      minPoints: 2000,
      nextTierName: 'Platinum',
      nextTierPoints: 3500,
      pointsToNext: 3500 - points,
      perks: ['₹1,500 OFF Voucher Unlocked', 'Priority Hub Dispatch', 'Bonus Exchange Priority']
    };
  }
  if (points >= 1000) {
    return {
      name: 'Silver',
      label: 'Silver Member',
      description: 'Active Rewards Tier — Unlocks ₹500 OFF discount vouchers & fast-track KYC verification.',
      minPoints: 1000,
      nextTierName: 'Gold',
      nextTierPoints: 2000,
      pointsToNext: 2000 - points,
      perks: ['₹500 OFF Voucher Unlocked', 'Fast-Track KYC Check', '+500 Pts Referral Bonus']
    };
  }
  return {
    name: 'Bronze',
    label: 'Bronze Member',
    description: 'Starter Rewards Tier — Earn points from your TV purchase, subsidy bonus & friend referrals.',
    minPoints: 0,
    nextTierName: 'Silver',
    nextTierPoints: 1000,
    pointsToNext: 1000 - points,
    perks: ['₹100 OFF Starter Voucher', '+250 Welcome Points', 'Refer a Friend Access']
  };
}

function buildLoyaltyProfile(found: any) {
  const matchedProd = db.products.find(p => p.name === found.tvModel);
  const tvPrice = matchedProd ? matchedProd.price : 25000;
  const approved = found.status === 'Approved';
  const creditedReferrals = db.applications.filter(application =>
    application.status === 'Approved' &&
    Boolean(application.referralRewardCreditedAt) &&
    application.referredByApplicationId === found.id
  );
  const purchaseCoins = approved ? Math.round(tvPrice * 0.05) : 0;
  const subsidyBonusCoins = approved ? (found.subsidyPercent >= 75 ? 1000 : 500) : 0;
  const referralBonusPoints = creditedReferrals.length * 500;
  const welcomeReferralBonus = approved ? (Number(found.welcomeReferralBonus) || 0) : 0;
  const redeemedPoints = Number(found.redeemedPoints) || 0;
  const totalPoints = (approved ? 250 : 0) + purchaseCoins + subsidyBonusCoins + referralBonusPoints + welcomeReferralBonus;
  const availablePoints = Math.max(0, totalPoints - redeemedPoints);
  const tierInfo = getLoyaltyTierDetails(totalPoints);
  const referralCode = found.referralCode || 'SNX-REF-' + String(found.id).slice(-6).toUpperCase();

  return {
    id: found.id,
    fullName: found.fullName,
    mobile: found.mobile,
    email: found.email,
    district: found.district,
    state: found.state,
    status: found.status,
    tvModel: found.tvModel,
    subsidyPercent: found.subsidyPercent,
    subsidyMonths: found.subsidyMonths,
    monthlySubsidyAmount: found.monthlySubsidyAmount,
    totalSubsidyAmount: found.totalSubsidyAmount,
    tier: tierInfo.label,
    tierInfo,
    totalPoints,
    availablePoints,
    redeemedPoints,
    referralCode,
    referralsCount: creditedReferrals.length,
    referralBonusPoints,
    referredFriends: creditedReferrals.map(application => {
      const nameParts = String(application.fullName || 'Customer').trim().split(/\s+/);
      return {
        applicationId: application.id,
        friendName: nameParts.length > 1 ? `${nameParts[0]} ${nameParts[1][0]}.` : nameParts[0],
        date: application.date,
        bonusPoints: 500,
      };
    }),
    redeemedCoupons: Array.isArray(found.redeemedCoupons) ? found.redeemedCoupons : [],
    breakdown: {
      signupBonus: approved ? 250 : 0,
      purchaseCoins,
      subsidyBonusCoins,
      referralBonusPoints,
      welcomeReferralBonus
    },
    redeemableCoupons: [
      { code: 'SAINEX100', discount: '₹100 OFF', pointsRequired: 200 },
      { code: 'SAINEX500', discount: '₹500 OFF', pointsRequired: 800 },
      { code: 'SAINEX1500', discount: '₹1,500 OFF', pointsRequired: 2000 }
    ]
  };
}

function escapeXml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRankedLeaderboard(limit = 100) {
  return db.applications
    .filter(appItem => appItem.status === 'Approved')
    .map(appItem => {
      const profile = buildLoyaltyProfile(appItem);
      const nameParts = String(profile.fullName || 'Member').trim().split(/\s+/);
      const displayName =
        nameParts.length > 1
          ? `${nameParts[0]} ${nameParts[1][0]?.toUpperCase() || ''}.`
          : nameParts[0] || 'Member';
      return {
        displayName,
        district: profile.district || 'Maharashtra',
        state: profile.state || '',
        tier: profile.tierInfo?.name || 'Bronze',
        referralsCount: profile.referralsCount || 0,
        referralBonusPoints: profile.referralBonusPoints || 0,
        totalPoints: profile.totalPoints || 0,
        referralCode: profile.referralCode || '',
      };
    })
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      return b.referralsCount - a.referralsCount;
    })
    .map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }))
    .slice(0, limit);
}

app.get('/api/loyalty/leaderboard', (req, res) => {
  const q = String(req.query?.q || '').trim().toLowerCase();
  const approvedApplicationCount = db.applications.filter(application => application.status === 'Approved').length;
  const requestedLimit = Math.min(200, Math.max(10, Number(req.query?.limit) || 100));
  const allRanked = getRankedLeaderboard(Math.max(requestedLimit, approvedApplicationCount));
  const ranked = q
    ? allRanked.filter(
        e =>
          e.displayName.toLowerCase().includes(q) ||
          e.referralCode.toLowerCase().includes(q) ||
          e.district.toLowerCase().includes(q)
      )
    : allRanked.slice(0, requestedLimit);

  res.json({
    leaderboard: ranked,
    totalParticipants: approvedApplicationCount,
  });
});

app.get('/api/loyalty/og-card.svg', (req, res) => {
  const refCode = String(req.query?.ref || '').trim();
  const approvedApplicationCount = db.applications.filter(application => application.status === 'Approved').length;
  const allRanked = getRankedLeaderboard(Math.max(10, approvedApplicationCount));
  const currentEntry = refCode
    ? allRanked.find(e => e.referralCode.toLowerCase() === refCode.toLowerCase())
    : undefined;
  const topThree = allRanked.slice(0, 3);

  const headline = currentEntry
    ? `Rank #${currentEntry.rank} • ${currentEntry.displayName}`
    : 'Sainex Referral Leaderboard';
  const subheadline = currentEntry
    ? `${currentEntry.tier} Badge • ${currentEntry.totalPoints.toLocaleString('en-IN')} Loyalty Points • ${currentEntry.referralsCount} Referrals`
    : `${approvedApplicationCount} Verified Subsidy Members • +500 Bonus Points per Approved Referral`;

  const rowY = [340, 420, 500];
  const topRowsSvg = topThree.length > 0
    ? topThree
        .map((entry, idx) => {
          const y = rowY[idx] || 500;
          const badgeBg = entry.rank === 1 ? '#FACC15' : entry.rank === 2 ? '#E2E8F0' : '#FDBA74';
          return `
            <rect x="64" y="${y}" width="1072" height="64" rx="14" fill="rgba(255,255,255,0.09)" stroke="rgba(255,255,255,0.18)" />
            <rect x="82" y="${y + 14}" width="44" height="36" rx="10" fill="${badgeBg}" />
            <text x="104" y="${y + 38}" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="800" fill="#171923" text-anchor="middle">#${entry.rank}</text>
            <text x="146" y="${y + 38}" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">${escapeXml(entry.displayName)}</text>
            <text x="430" y="${y + 38}" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" fill="#93C5FD">${escapeXml(entry.tier)} Tier • ${escapeXml(entry.district)}</text>
            <text x="1110" y="${y + 39}" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="800" fill="#38BDF8" text-anchor="end">${entry.totalPoints.toLocaleString('en-IN')} pts</text>
          `;
        })
        .join('')
    : `
      <rect x="64" y="360" width="1072" height="120" rx="18" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.18)" />
      <text x="600" y="415" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="800" fill="#FFFFFF" text-anchor="middle">Claim 50%–80% Monthly Subsidy on 108+ Sainex LED TVs</text>
      <text x="600" y="452" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="500" fill="#BAE6FD" text-anchor="middle">Earn 250 Welcome Points + 500 Bonus Loyalty Points for every referral</text>
    `;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#171923" />
      <stop offset="55%" stop-color="#30224A" />
      <stop offset="100%" stop-color="#7C3AED" />
    </linearGradient>
    <linearGradient id="pillGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FACC15" />
      <stop offset="100%" stop-color="#F59E0B" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bgGrad)" />
  <circle cx="1090" cy="90" r="220" fill="#6EE7B7" opacity="0.14" />
  <circle cx="110" cy="590" r="190" fill="#38BDF8" opacity="0.1" />

  <rect x="64" y="48" width="385" height="40" rx="20" fill="url(#pillGrad)" />
  <text x="256" y="74" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="800" fill="#171923" text-anchor="middle">SAINEX LED TV • OFFICIAL LEADERBOARD</text>

  <text x="64" y="152" font-family="system-ui, -apple-system, sans-serif" font-size="52" font-weight="900" fill="#FFFFFF">${escapeXml(headline)}</text>
  <text x="64" y="202" font-family="system-ui, -apple-system, sans-serif" font-size="25" font-weight="700" fill="#BAE6FD">${escapeXml(subheadline)}</text>

  <text x="64" y="314" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="800" fill="#93C5FD" letter-spacing="2">LIVE TOP REFERRERS STANDINGS</text>
  ${topRowsSvg}

  <text x="64" y="596" font-family="system-ui, -apple-system, sans-serif" font-size="17" font-weight="600" fill="#94A3B8">Sainex LED TV Manufacturing Point • Pune, Maharashtra</text>
  <text x="1136" y="596" font-family="system-ui, -apple-system, sans-serif" font-size="17" font-weight="700" fill="#FACC15" text-anchor="end">50%–80% Monthly Subsidy</text>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.send(svg);
});

const REGIONAL_MAHARASHTRA_HUBS: Array<{ district: string; state: string; eta: string; localOffer: string; extraDiscountPct: number }> = [
  { district: 'Pune', state: 'Maharashtra', eta: 'Same-Day Factory Gate Dispatch', localOffer: 'Factory-Direct ₹1,500 Extra Bonus + Free Wall Mount', extraDiscountPct: 5 },
  { district: 'Mumbai', state: 'Maharashtra', eta: '24-Hour Metro Express Delivery', localOffer: 'Free Soundbar Wall Kit + Priority Installation', extraDiscountPct: 4 },
  { district: 'Thane', state: 'Maharashtra', eta: '24-Hour Express Hub Dispatch', localOffer: 'Extra ₹1,200 Exchange Bonus + Zero-Fee Setup', extraDiscountPct: 4 },
  { district: 'Nagpur', state: 'Maharashtra', eta: '24-48 Hour Vidarbha Hub Dispatch', localOffer: 'Free Voltage Stabilizer + Express Subsidy Desk', extraDiscountPct: 4 },
  { district: 'Nashik', state: 'Maharashtra', eta: '24-Hour Regional Hub Dispatch', localOffer: 'Extra ₹1,000 Cashback on UPI + Free Installation', extraDiscountPct: 3 },
  { district: 'Aurangabad', state: 'Maharashtra', eta: '24-48 Hour Regional Dispatch', localOffer: 'Free HDMI 2.1 Cable + Priority KYC Pickup', extraDiscountPct: 3 },
];

app.get('/api/loyalty/district-offers', (req, res) => {
  const rawDistrict = String(req.query?.district || 'Pune').trim() || 'Pune';
  const rawState = String(req.query?.state || '').trim();
  const normalizedDistrict = rawDistrict.toLowerCase();

  const haryanaMatch = HARYANA_HUBS.find(h => h.district.toLowerCase() === normalizedDistrict);
  const maharashtraMatch = REGIONAL_MAHARASHTRA_HUBS.find(h => h.district.toLowerCase() === normalizedDistrict);

  const resolvedState = haryanaMatch
    ? 'Haryana'
    : maharashtraMatch
    ? maharashtraMatch.state
    : rawState || 'Maharashtra';

  const hubEta = haryanaMatch
    ? haryanaMatch.eta
    : maharashtraMatch
    ? maharashtraMatch.eta
    : '24-48 Hour Regional Express Dispatch';

  const hubLocalPerk = haryanaMatch
    ? haryanaMatch.localOffer
    : maharashtraMatch
    ? maharashtraMatch.localOffer
    : `${rawDistrict} Priority Hub Bonus + Free Wall-Mount Installation`;

  const extraPct = maharashtraMatch ? maharashtraMatch.extraDiscountPct : haryanaMatch ? 3 : 3;

  // Match products carrying hub availability for Haryana or top high-subsidy TVs for Maharashtra / pan-India districts
  const matchingProducts = db.products.filter(p => {
    if (haryanaMatch) {
      return !Array.isArray(p.availableDistricts) || p.availableDistricts.some((d: string) => d.toLowerCase() === normalizedDistrict);
    }
    return p.inStock !== false;
  });

  // Pick 4 standout discounted/high-subsidy TVs across diverse sizes (32", 43", 55", 65")
  const preferredSizes = ['43 Inch', '55 Inch', '65 Inch', '32 Inch'];
  const selectedOffers: any[] = [];
  const usedIds = new Set<string>();

  for (const sizeTarget of preferredSizes) {
    const candidate = matchingProducts
      .filter(p => p.size === sizeTarget && !usedIds.has(p.id))
      .sort((a, b) => (b.subsidyPercent + b.discountPercent) - (a.subsidyPercent + a.discountPercent))[0];
    if (candidate) {
      usedIds.add(candidate.id);
      selectedOffers.push(candidate);
    }
  }

  for (const prod of matchingProducts) {
    if (selectedOffers.length >= 4) break;
    if (!usedIds.has(prod.id)) {
      usedIds.add(prod.id);
      selectedOffers.push(prod);
    }
  }

  const offers = selectedOffers.map(prod => {
    const hubMeta = haryanaMatch ? prod.districtHubOffers?.[haryanaMatch.district] : null;
    const combinedDiscountPct = Math.min(55, (Number(prod.discountPercent) || 30) + extraPct);
    const districtPrice = Math.max(4990, Math.round((Number(prod.originalPrice) * (100 - combinedDiscountPct)) / 1000) * 10 - 10);
    const totalSubsidy = Math.round((districtPrice * (Number(prod.subsidyPercent) || 70)) / 100);
    const months = Number(prod.defaultMonths) || 12;
    const monthlySubsidy = Math.round(totalSubsidy / months);

    return {
      id: prod.id,
      name: prod.name,
      size: prod.size,
      brandSeries: prod.brandSeries,
      panelType: prod.panelType,
      originalPrice: prod.originalPrice,
      price: districtPrice,
      discount: `${combinedDiscountPct}% OFF`,
      discountPercent: combinedDiscountPct,
      subsidyPercent: prod.subsidyPercent,
      defaultMonths: months,
      monthlySubsidy,
      totalSubsidy,
      exchangeBonus: prod.exchangeBonus,
      cashback: prod.cashback,
      localOffer: hubMeta?.localOffer || hubLocalPerk,
      eta: hubMeta?.eta || hubEta,
      stockCount: hubMeta?.stockCount ?? 8,
      imageUrl: prod.imageUrl,
    };
  });

  const availableDistricts = [
    ...REGIONAL_MAHARASHTRA_HUBS.map(h => h.district),
    ...HARYANA_HUBS.map(h => h.district),
  ];

  res.json({
    district: haryanaMatch ? haryanaMatch.district : maharashtraMatch ? maharashtraMatch.district : rawDistrict,
    state: resolvedState,
    hubBadge: `${haryanaMatch ? haryanaMatch.district : maharashtraMatch ? maharashtraMatch.district : rawDistrict} Verified Delivery Hub`,
    deliveryEta: hubEta,
    hubLocalPerk,
    extraDiscountPercent: extraPct,
    availableDistricts,
    offers,
  });
});

app.get('/api/loyalty/:query', async (req, res) => {
  const customer = await resolveCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in with a verified customer account to view this profile.' });
  }

  const query = String(req.params.query || '').trim().toLowerCase();
  const found = db.applications.find(a =>
    (a.id.toLowerCase() === query || a.mobile.toLowerCase() === query || a.email.toLowerCase() === query) &&
    isVerifiedApplicationOwner(customer, { email: a.email })
  );
  if (!found) {
    return res.status(404).json({ error: 'No application or loyalty profile found.' });
  }
  res.json(buildLoyaltyProfile(found));
});

app.post('/api/loyalty/:id/referral', async (req, res) => {
  const customer = await resolveCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in with a verified customer account to manage referrals.' });
  }

  const idParam = String(req.params.id || '').trim().toLowerCase();
  const found = db.applications.find(a => a.id.toLowerCase() === idParam);
  if (!found || !isVerifiedApplicationOwner(customer, { email: found.email })) {
    return res.status(404).json({ error: 'Applicant account not found.' });
  }
  if (found.status !== 'Approved') {
    return res.status(403).json({ error: 'Referral links are available after your application is approved.' });
  }
  const regenerate = Boolean(req.body?.regenerate);
  const updatedApplication = { ...found };
  if (!updatedApplication.referralCode || regenerate) {
    const suffix = crypto.randomBytes(8).toString('hex').toUpperCase();
    updatedApplication.referralCode = `SNX-REF-${suffix}`;
  }
  try {
    await persistApplication(updatedApplication);
  } catch (error) {
    console.error('Referral code persistence failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'Referral link could not be saved. Please try again.' });
  }
  Object.assign(found, updatedApplication);
  res.json(buildLoyaltyProfile(found));
});

app.post('/api/loyalty/:id/redeem', async (req, res) => {
  const customer = await resolveCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in with a verified customer account to redeem rewards.' });
  }

  const idParam = String(req.params.id || '').trim().toLowerCase();
  const found = db.applications.find(a => a.id.toLowerCase() === idParam);
  if (!found || !isVerifiedApplicationOwner(customer, { email: found.email })) {
    return res.status(404).json({ error: 'Applicant account not found.' });
  }
  const couponCode = String(req.body?.code || '').trim().toUpperCase();
  const catalog = [
    { code: 'SAINEX100', discount: '₹100 OFF', pointsRequired: 200 },
    { code: 'SAINEX500', discount: '₹500 OFF', pointsRequired: 800 },
    { code: 'SAINEX1500', discount: '₹1,500 OFF', pointsRequired: 2000 }
  ];
  const coupon = catalog.find(c => c.code === couponCode);
  if (!coupon) {
    return res.status(400).json({ error: 'Invalid reward coupon selected.' });
  }
  const profile = buildLoyaltyProfile(found);
  if (profile.availablePoints < coupon.pointsRequired) {
    return res.status(400).json({ error: `Not enough available points. Need ${coupon.pointsRequired} pts, have ${profile.availablePoints} pts.` });
  }
  const updatedApplication = { ...found };
  updatedApplication.redeemedPoints = (Number(found.redeemedPoints) || 0) + coupon.pointsRequired;
  updatedApplication.redeemedCoupons = Array.isArray(found.redeemedCoupons) ? [...found.redeemedCoupons] : [];
  updatedApplication.redeemedCoupons.unshift({
    code: coupon.code,
    voucherId: `${coupon.code}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    discount: coupon.discount,
    pointsUsed: coupon.pointsRequired,
    redeemedAt: new Date().toISOString()
  });

  try {
    await persistApplication(updatedApplication);
  } catch (error) {
    console.error('Reward redemption persistence failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'Reward redemption could not be saved. Please try again.' });
  }
  Object.assign(found, updatedApplication);

  res.json({
    success: true,
    message: `Redeemed ${coupon.discount} (${coupon.code}) successfully!`,
    profile: buildLoyaltyProfile(found)
  });
});

// Public application submission -> immediately notifies Admin via SSE
app.post('/api/applications', async (req, res) => {
  const body = req.body || {};
  const fullName = String(body.fullName || '').trim();
  const mobile = String(body.mobile || '').trim();
  const email = String(body.email || '').trim();
  const address = String(body.address || '').trim();
  const district = String(body.district || '').trim();
  const pincode = String(body.pincode || '').trim();

  if (!fullName || !mobile || !email || !address || !district || !pincode) {
    return res.status(400).json({ error: 'Please fill all required applicant fields.' });
  }

  const subsidyPercent = Math.min(80, Math.max(50, Number(body.subsidyPercent) || 70));
  const subsidyMonths = Math.min(12, Math.max(8, Number(body.subsidyMonths) || 12));
  const matchedProd = db.products.find(p => p.name === body.tvModel);
  const basePrice = matchedProd ? matchedProd.price : (Number(body.tvPrice) || 24990);
  const totalSubsidyAmount = Math.round((basePrice * subsidyPercent) / 100);
  const monthlySubsidyAmount = Math.round(totalSubsidyAmount / subsidyMonths);

  const randomId = `APP${new Date().getFullYear()}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const referralCodeInput = String(body.referralCode || '').trim().toUpperCase();
  const rawDocs = Array.isArray(body.documents) ? body.documents : [];
  if (rawDocs.length > 5) {
    return res.status(400).json({ error: 'A maximum of five documents may be attached.' });
  }

  let verifiedUploader: VerifiedCustomer | null = null;
  if (rawDocs.length > 0) {
    verifiedUploader = await resolveCustomerFromRequest(req);
    if (!verifiedUploader) {
      return res.status(401).json({ error: 'Sign in with a verified customer account before uploading documents.' });
    }
    if (!isVerifiedApplicationOwner(verifiedUploader, { email })) {
      return res.status(403).json({ error: 'The verified customer email must match the application email.' });
    }
  }

  let referrerApp: any = null;
  if (referralCodeInput) {
    referrerApp = db.applications.find(
      a => String(a.referralCode || '').toUpperCase() === referralCodeInput &&
        a.mobile.toLowerCase() !== mobile.toLowerCase() &&
        a.email.toLowerCase() !== email.toLowerCase()
    ) || null;
  }

  const documents: Array<{ name: string; type: string; size: string; mimeType: string; storagePath: string }> = [];
  const newApp = {
    id: randomId,
    fullName,
    mobile,
    email,
    address,
    state: String(body.state || 'Maharashtra').trim(),
    district,
    pincode,
    applicationType: String(body.applicationType || '50%-80% Monthly Subsidy').trim(),
    selectedItem: String(body.selectedItem || '').trim(),
    tvModel: String(body.tvModel || '').trim(),
    subsidyPercent,
    subsidyMonths,
    totalSubsidyAmount,
    monthlySubsidyAmount,
    exchangeIncluded: String(body.exchangeIncluded || 'No').trim(),
    purchaseDate: String(body.purchaseDate || '').trim(),
    purchaseInvoiceDetails: String(body.purchaseInvoiceDetails || '').trim(),
    documents,
    referralCode: 'SNX-REF-' + crypto.randomBytes(8).toString('hex').toUpperCase(),
    referredBy: referrerApp ? referrerApp.referralCode : '',
    referredByApplicationId: referrerApp ? referrerApp.id : '',
    welcomeReferralBonus: referrerApp ? 250 : 0,
    referralBonusPoints: 0,
    referralsCount: 0,
    referredFriends: [] as any[],
    redeemedPoints: 0,
    redeemedCoupons: [] as any[],
    status: 'Submitted',
    date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    createdAt: new Date().toISOString(),
    adminRemarks: `Application submitted for ${subsidyPercent}% Subsidy (${subsidyMonths} months @ ₹${monthlySubsidyAmount.toLocaleString()}/mo). Awaiting admin verification.`
  };

  const storedDocuments: Array<{ storagePath: string }> = [];
  try {
    for (const document of rawDocs) {
      const stored = await storeUploadedDocument(randomId, document);
      documents.push(stored);
      storedDocuments.push(stored);
    }
  } catch (error) {
    await cleanupStoredDocuments(storedDocuments);
    if (error instanceof InvalidDocumentError) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Private document storage failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'Documents could not be stored securely. Please try again later.' });
  }

  newApp.documents = documents;
  try {
    await persistApplication(newApp);
  } catch (error) {
    await cleanupStoredDocuments(storedDocuments);
    console.error('Application persistence failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'Applications are temporarily unavailable. Please try again later.' });
  }

  db.applications.unshift(newApp);

  // Automatic Owner Email Notification Service Alert
  sendOwnerEmailAlert(newApp).catch(err => {
    console.error('Owner email alert dispatch error:', err?.message || err);
  });

  broadcastAdminEvent('new_application', newApp);
  res.status(201).json(newApp);
});

app.post('/api/applications/:id/documents', async (req, res) => {
  const customer = await resolveCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'Sign in with a verified customer account before uploading documents.' });
  }

  const idParam = String(req.params.id || '').trim().toLowerCase();
  const appItem = db.applications.find(a => a.id.toLowerCase() === idParam);
  if (!appItem || !isVerifiedApplicationOwner(customer, { email: appItem.email })) {
    return res.status(404).json({ error: 'Application ID not found.' });
  }
  const docs = Array.isArray(req.body?.documents) ? req.body.documents : [];
  if (docs.length === 0) {
    return res.status(400).json({ error: 'No documents provided.' });
  }
  if (docs.length > 5 || (appItem.documents || []).length + docs.length > 5) {
    return res.status(400).json({ error: 'An application may contain a maximum of five documents.' });
  }

  const cleanDocs: Array<{ name: string; type: string; size: string; mimeType: string; storagePath: string }> = [];
  try {
    for (const document of docs) {
      cleanDocs.push(await storeUploadedDocument(appItem.id, document));
    }
  } catch (error) {
    await cleanupStoredDocuments(cleanDocs);
    if (error instanceof InvalidDocumentError) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Private document storage failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'Documents could not be stored securely. Please try again later.' });
  }

  const updatedApplication = { ...appItem, documents: [...(appItem.documents || []), ...cleanDocs] };
  try {
    await persistApplication(updatedApplication);
  } catch (error) {
    await cleanupStoredDocuments(cleanDocs);
    console.error('Application persistence failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'Documents could not be attached. Please try again later.' });
  }
  Object.assign(appItem, updatedApplication);
  sendDocumentUploadEmailAlert(appItem, cleanDocs).catch(err => {
    console.error('Document upload email alert error:', err?.message || err);
  });
  broadcastAdminEvent('application_updated', appItem);
  res.json({ success: true, id: appItem.id, documents: appItem.documents });
});

app.post('/api/contact', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim();
  const mobile = String(req.body?.mobile || '').trim();
  const message = String(req.body?.message || '').trim();
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required.' });
  }
  const newMessage = {
    id: 'msg-' + Date.now(),
    name,
    email,
    mobile,
    message,
    date: new Date().toISOString().split('T')[0],
    status: 'Unread'
  };
  db.messages.unshift(newMessage);
  sendContactMessageEmailAlert(newMessage).catch(err => {
    console.error('Contact form email alert dispatch error:', err?.message || err);
  });
  broadcastAdminEvent('new_message', newMessage);
  res.status(201).json({ success: true, message: 'Message sent successfully' });
});

// Server-side AI Assistant endpoint (Groq primary via GROQ_API_KEY, Gemini fallback via GEMINI_API_KEY)
const aiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function buildCatalogAssistantFallback(userMessage: string, currentRoute: string): string {
  const q = userMessage.toLowerCase();
  const minPrice = db.products.length ? Math.min(...db.products.map(p => Number(p.price) || 8490)) : 8490;
  const maxExchange = db.products.length ? Math.max(...db.products.map(p => Number(p.exchangeBonus) || 15000)) : 15000;

  if (q.includes('subsidy') || q.includes('50%') || q.includes('80%') || q.includes('month') || q.includes('mahine')) {
    return `At Sainex LED TV Manufacturing Point (Pune, Maharashtra) you can get a direct monthly subsidy of 50% to 80%, spread over a plan of 8 to 12 months (8, 9, 10, 11 or 12 months).\n\n• Example: if a 43" LED TV costs ₹22,990 and you choose 80% subsidy (12 months), the total subsidy is ₹18,392 (~₹1,533/month).\n• To see the exact figures, open the "Subsidy Calculator" page or click "Apply Now" directly.`;
  }
  if (q.includes('track') || q.includes('document') || q.includes('upload') || q.includes('invoice')) {
    return `Uploading documents and tracking your application is easy:\n\n1. While applying you can attach your Purchase Invoice, Address Proof and ID/Exchange Proof (PDF/JPG/PNG, max 5MB) — or upload them later on the "Documents Required" page using your Application ID.\n2. To check your status, enter your Application ID in the "Track" tab.\n3. Open the "User Dashboard" for your Loyalty Points and Refer-a-Friend link.`;
  }
  if (q.includes('43') || q.includes('55') || q.includes('exchange') || q.includes('tv') || q.includes('price') || q.includes('offer')) {
    const sample43 = db.products.find(p => p.size === '43 Inch');
    const sample55 = db.products.find(p => p.size === '55 Inch');
    return `Our catalog has ${db.products.length} LED, QLED, Mini-LED and OLED TVs (24" to 85", starting from ₹${minPrice.toLocaleString()}) and ${db.offers.length}+ verified deals available:\n\n• 43" Popular Model: ${sample43?.name || 'Apex 43" 4K TV'} — ₹${(sample43?.price || 22990).toLocaleString()} (${sample43?.subsidyPercent || 70}% subsidy + ₹${(sample43?.exchangeBonus || 5000).toLocaleString()} exchange bonus)\n• 55" Popular Model: ${sample55?.name || 'GrandCinema 55" TV'} — ₹${(sample55?.price || 35990).toLocaleString()} (${sample55?.subsidyPercent || 75}% subsidy + ₹${(sample55?.exchangeBonus || 8000).toLocaleString()} exchange bonus)\n• Max Exchange Bonus: Up to ₹${maxExchange.toLocaleString()}! Click the "All 108 TVs" tab to see the full list.`;
  }
  return `Hello! Welcome to the ${siteConfig.brandName} (${siteConfig.brandSub}) portal (current page: ${currentRoute}).\n\n• Subsidy & Offers: 50%–80% monthly subsidy (8–12 months), exchange bonus up to ₹15,000 and instant cashback.\n• All ${db.products.length} TVs: LED/QLED/OLED TVs in every size from 24" to 85", with Haryana/Maharashtra delivery options.\n• Subsidy Calculator & Apply Now: calculate your monthly payout in 30 seconds and apply online.\n• User Dashboard & Leaderboard: earn Loyalty badges (Bronze/Silver/Gold/Platinum) and Refer-a-Friend (+500 pts)!`;
}

app.post('/api/assistant/chat', async (req, res) => {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  const userMessage = String(req.body?.message || '').trim();
  if (!userMessage) {
    return res.status(400).json({ error: 'Please type a message first.' });
  }

  const currentRoute = String(req.body?.currentRoute || 'home');
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];

  if (!groqKey && !geminiKey) {
    return res.json({
      reply: buildCatalogAssistantFallback(userMessage, currentRoute),
      provider: 'catalog-guide'
    });
  }

  const sizesSummary = SIZE_SPECS.map(s => {
    const sample = db.products.filter(p => p.size === s.size);
    const minPrice = sample.length ? Math.min(...sample.map(p => p.price)) : s.basePrice;
    const maxExch = sample.length ? Math.max(...sample.map(p => p.exchangeBonus)) : s.exchangeMax;
    return `${s.size} (${sample.length} models, starting ₹${minPrice.toLocaleString()}, max exchange ₹${maxExch.toLocaleString()})`;
  }).join('; ');

  const systemInstruction = `You are the official 24x7 AI Assistant for "${siteConfig.brandName} ${siteConfig.brandSub}" located at "${siteConfig.contactAddress}" (Helpline: ${siteConfig.contactPhone}, Email: ${siteConfig.contactEmail}).
Language Rule: Always reply in clear, simple English by default. Switch to Hindi/Hinglish only if the user explicitly asks you to. Keep answers helpful, complete, well-structured, and easy to follow without excessive length.

Everything on this Website & How It Works:
1. Home Page (route: home): Shows hero highlights, Top Offer & Monthly Subsidy strip (50%–80% Subsidy, 8–12 Month Payouts, Up to ₹15,000 Exchange Bonus, Up to 45% Discount, ${db.products.length} LED TVs), quick cards, and filterable TV grid with pagination.
2. Subsidy & Offers Page (route: offers): Features ${db.offers.length}+ verified factory-direct offers categorized by 50%-80% Subsidy, Exchange Offer, Cashback, and Special Discount across all 9 screen sizes, with an interactive 8 to 12 month payout preview toggle.
3. All ${db.products.length} TVs Catalog Page (route: products): Displays all ${db.products.length} LED/QLED/Mini-LED/OLED models across all 9 screen sizes: ${sizesSummary}. Users can search by model/SKU (SNX-TV-...), filter by size or offer type, sort by highest subsidy/price/exchange bonus, and preview monthly credit across 8, 9, 10, 11, or 12 months.
4. Subsidy Calculator / Eligibility Page (route: eligibility): Lets customers pick any TV size & model, select a subsidy rate (50%, 55%, 60%, 65%, 70%, 75%, or 80%), pick a monthly duration (8, 9, 10, 11, or 12 months), toggle old TV exchange bonus, pick their Maharashtra district (Pune, Mumbai, Thane, Nagpur, etc.), and see exact Monthly Subsidy Credit (₹/month), Total Subsidy, and Net Effective Cost before clicking "Continue to Apply".
5. Apply Now Page (route: apply): Customers submit Full Name, Mobile, Email, Address, Maharashtra District, PIN Code, Benefit Category, Subsidy % (50%-80%), Monthly Duration (8-12 months), Exchange option, TV Model, Purchase Date, Invoice Number, and optional documents (Purchase Invoice, Address Proof, ID/Exchange Proof up to 5MB JPG/PNG/PDF). Upon submitting, they instantly get a unique Application ID and it goes directly to Sainex's verification team.
6. Upload Documents Page (route: documents): Customers enter their Application ID to attach additional invoice/ID/address/exchange documents.
7. Track Application Page (route: track): Customers enter their Application ID to check live status (Pending until the owner approves or rejects -> Approved -> Monthly Payout Active; if rejected, the reason is shown in the remarks), exact monthly ₹ credit, and remarks.
8. Contact Page (route: contact): Direct support message form + Pune, Maharashtra manufacturing office address, phone (${siteConfig.contactPhone}), and email (${siteConfig.contactEmail}).

User is currently viewing page: "${currentRoute}".
Important Rules:
- Answer any question the user asks (about TVs, sizes, prices, monthly 8-12 month 50%-80% subsidy calculation, exchange bonus, how to apply, where to click on the site, tracking, documents, or general LED TV technical advice).
- Never mention government schemes; all subsidies & offers are provided directly by Sainex LED TV Manufacturing Point, Pune, Maharashtra.`;

  // 1. Primary: Groq API (OpenAI-compatible endpoint)
  if (groqKey) {
    try {
      const groqModel = 'openai/gpt-oss-120b';
      const groqMessages = [
        { role: 'system', content: systemInstruction },
        ...rawHistory
          .filter((h: any) => h && typeof h.text === 'string' && h.text.trim())
          .map((h: any) => ({
            role: h.role === 'model' ? 'assistant' : 'user',
            content: String(h.text).slice(0, 2000)
          })),
        { role: 'user', content: userMessage.slice(0, 2000) }
      ];

      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: groqModel,
          messages: groqMessages,
          temperature: 0.5,
          max_tokens: 900
        })
      });

      const groqData: any = await groqRes.json();
      if (groqRes.ok) {
        const reply = String(groqData?.choices?.[0]?.message?.content || '').trim();
        if (reply) {
          return res.json({ reply, provider: 'groq' });
        }
      }
      if (!geminiKey) {
        return res.json({
          reply: buildCatalogAssistantFallback(userMessage, currentRoute),
          provider: 'catalog-guide'
        });
      }
    } catch {
      if (!geminiKey) {
        return res.json({
          reply: buildCatalogAssistantFallback(userMessage, currentRoute),
          provider: 'catalog-guide'
        });
      }
    }
  }

  // 2. Secondary Fallback: Gemini API (when GEMINI_API_KEY is configured)
  const contents = [
    ...rawHistory
      .filter((h: any) => h && typeof h.text === 'string' && h.text.trim())
      .map((h: any) => ({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(h.text).slice(0, 2000) }]
      })),
    {
      role: 'user',
      parts: [{ text: userMessage.slice(0, 2000) }]
    }
  ];

  try {
    const response = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      }
    });

    const reply = (response.text || '').trim();
    if (!reply) {
      return res.json({
        reply: buildCatalogAssistantFallback(userMessage, currentRoute),
        provider: 'catalog-guide'
      });
    }
    res.json({ reply, provider: 'gemini' });
  } catch {
    res.json({
      reply: buildCatalogAssistantFallback(userMessage, currentRoute),
      provider: 'catalog-guide'
    });
  }
});

// ----------------------------------------------------------------------
// PRIVATE ADMIN AUTHENTICATION ENDPOINTS
// ----------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Owner-only admin access through GitHub sign-in (OAuth web flow).
// Env: GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET (from a GitHub OAuth App),
//      ADMIN_GITHUB_USERS  comma-separated GitHub usernames (default: jaatlakshya496-jpg),
//      ADMIN_BASE_URL      public URL of THIS server (default: https://sainex-led-tv.onrender.com),
//      ADMIN_ALLOW_PASSCODE=true keeps the passcode login as a break-glass option.
// When GitHub sign-in is configured, the /admin page does not exist (404) for anyone
// without a valid owner session, and the passcode login is switched off.
// ---------------------------------------------------------------------------
const GITHUB_CLIENT_ID = (process.env.GITHUB_CLIENT_ID || '').trim();
const GITHUB_CLIENT_SECRET = (process.env.GITHUB_CLIENT_SECRET || '').trim();
const GITHUB_OAUTH_URL = (process.env.GITHUB_OAUTH_URL || 'https://github.com').replace(/\/+$/, '');
const GITHUB_API_URL = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
const ADMIN_BASE_URL = (process.env.ADMIN_BASE_URL || 'https://sainex-led-tv.onrender.com').replace(/\/+$/, '');
const ADMIN_GITHUB_USERS = (process.env.ADMIN_GITHUB_USERS || 'jaatlakshya496-jpg')
  .split(',')
  .map((u) => u.trim().toLowerCase())
  .filter(Boolean);
const GITHUB_LOGIN_ENABLED = Boolean(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET);
const ADMIN_ALLOW_PASSCODE = String(process.env.ADMIN_ALLOW_PASSCODE || '').toLowerCase() === 'true';
const ADMIN_SESSION_COOKIE = 'admin_session';
const ADMIN_OAUTH_STATE_COOKIE = 'admin_oauth_state';

function readCookie(req: express.Request, name: string): string {
  const header = String(req.headers.cookie || '');
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

function adminCookieAttrs(maxAgeSeconds: number): string {
  const secure = ADMIN_BASE_URL.startsWith('https://');
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}

app.get('/api/admin/github/login', (_req, res) => {
  if (!GITHUB_LOGIN_ENABLED) return res.status(404).type('text/plain').send('Not found');
  const state = crypto.randomBytes(24).toString('hex');
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: `${ADMIN_BASE_URL}/api/admin/github/callback`,
    scope: 'read:user',
    state,
    allow_signup: 'false'
  });
  res.setHeader('Set-Cookie', `${ADMIN_OAUTH_STATE_COOKIE}=${state}; ${adminCookieAttrs(600)}`);
  res.setHeader('Cache-Control', 'no-store');
  return res.redirect(302, `${GITHUB_OAUTH_URL}/login/oauth/authorize?${params.toString()}`);
});

app.get('/api/admin/github/callback', async (req, res) => {
  if (!GITHUB_LOGIN_ENABLED) return res.status(404).type('text/plain').send('Not found');
  const clearState = `${ADMIN_OAUTH_STATE_COOKIE}=; ${adminCookieAttrs(0)}`;
  const code = String(req.query?.code || '');
  const state = String(req.query?.state || '');
  const expectedState = readCookie(req, ADMIN_OAUTH_STATE_COOKIE);
  res.setHeader('Cache-Control', 'no-store');
  if (!code || !state || !expectedState || !timingSafeMatch(state, expectedState)) {
    res.setHeader('Set-Cookie', clearState);
    return res.status(400).type('text/plain').send('Sign-in failed. Please start again.');
  }
  try {
    const tokenRes = await fetch(`${GITHUB_OAUTH_URL}/login/oauth/access_token`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${ADMIN_BASE_URL}/api/admin/github/callback`
      }),
      signal: AbortSignal.timeout(10_000)
    });
    const tokenData: any = await tokenRes.json().catch(() => ({}));
    const accessToken = String(tokenData?.access_token || '');
    if (!accessToken) throw new Error('GitHub did not return an access token');

    const userRes = await fetch(`${GITHUB_API_URL}/user`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'sainex-admin-login'
      },
      signal: AbortSignal.timeout(10_000)
    });
    const user: any = await userRes.json().catch(() => ({}));
    const login = String(user?.login || '').toLowerCase();
    if (!userRes.ok || !login) throw new Error('Could not read the GitHub profile');

    if (!ADMIN_GITHUB_USERS.includes(login)) {
      console.warn(`[admin] GitHub sign-in rejected for @${login}`);
      res.setHeader('Set-Cookie', clearState);
      return res.status(403).type('text/plain').send('Access denied.');
    }

    const session = createSessionToken(`github:${login}`);
    res.setHeader('Set-Cookie', [
      clearState,
      `${ADMIN_SESSION_COOKIE}=${session}; ${adminCookieAttrs(Math.floor(TOKEN_TTL_MS / 1000))}`
    ]);
    return res.redirect(302, '/admin');
  } catch (err: any) {
    console.warn('[admin] GitHub sign-in error:', err?.message || err);
    res.setHeader('Set-Cookie', clearState);
    return res.status(502).type('text/plain').send('Sign-in failed. Please try again.');
  }
});

// The admin page exchanges its signed-in cookie for the bearer token used by the admin API.
app.get('/api/admin/session', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cookieToken = readCookie(req, ADMIN_SESSION_COOKIE);
  const session = cookieToken ? verifySessionToken(cookieToken) : null;
  if (!session) return res.status(401).json({ error: 'No active session.' });
  return res.json({ token: cookieToken, admin: { email: session.email, role: 'admin' } });
});

app.post('/api/admin/logout', (_req, res) => {
  res.setHeader('Set-Cookie', `${ADMIN_SESSION_COOKIE}=; ${adminCookieAttrs(0)}`);
  return res.json({ ok: true });
});

app.get('/api/admin/auth-status', (_req, res) => {
  res.json({
    configured: true,
    envPasscodeActive: true,
    adminEmail: adminCredentials.email || 'admin@sainex.in',
    githubLogin: GITHUB_LOGIN_ENABLED,
    passcodeLogin: !GITHUB_LOGIN_ENABLED || ADMIN_ALLOW_PASSCODE
  });
});

app.post('/api/admin/claim', (_req, res) => {
  return res.status(403).json({ error: 'Admin access is already configured. Please sign in.' });
});

app.post('/api/admin/login', async (req, res) => {
  if (GITHUB_LOGIN_ENABLED && !ADMIN_ALLOW_PASSCODE) {
    return res.status(404).json({ error: 'Not found' });
  }
  const recentFailures = recentAdminLoginFailures();
  if (recentFailures >= 3) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(recentFailures * 400, 5000)));
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (adminCredentials.passcodeVersion === 2 && adminCredentials.salt && adminCredentials.hash) {
    const { hash } = hashPassword(password, adminCredentials.salt);
    if (!timingSafeMatch(hash, adminCredentials.hash)) {
      noteAdminLoginFailure();
      return res.status(401).json({ error: 'Invalid admin passcode.' });
    }
    const adminEmail = email || adminCredentials.email || 'admin@sainex.in';
    const token = createSessionToken(adminEmail);
    return res.json({ token, admin: { email: adminEmail, role: 'admin' } });
  }

  if (!timingSafeMatch(password, DEFAULT_ADMIN_PASSCODE)) {
    noteAdminLoginFailure();
    return res.status(401).json({ error: 'Invalid admin passcode.' });
  }

  const adminEmail = email || adminCredentials.email || 'admin@sainex.in';
  const token = createSessionToken(adminEmail);
  return res.json({ token, admin: { email: adminEmail, role: 'admin' } });
});

app.post('/api/admin/change-password', requireAdmin, async (req, res) => {
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const { salt, hash } = hashPassword(newPassword);
  adminCredentials.email = adminCredentials.email || (req as any).admin?.email || 'admin@sainex.in';
  adminCredentials.salt = salt;
  adminCredentials.hash = hash;
  adminCredentials.passcodeVersion = 2;
  res.json({ success: true });
});

// ----------------------------------------------------------------------
// PROTECTED ADMIN STREAM & MANAGEMENT ENDPOINTS
// ----------------------------------------------------------------------
app.get('/api/admin/stream', requireAdmin, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ time: new Date().toISOString() })}\n\n`);
  adminSseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${JSON.stringify({ t: Date.now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
      adminSseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    adminSseClients.delete(res);
  });
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const totalSubsidyCommitted = db.applications.reduce((sum, a) => sum + (Number(a.totalSubsidyAmount) || 0), 0);
  const monthlySubsidyOutflow = db.applications.reduce((sum, a) => sum + (Number(a.monthlySubsidyAmount) || 0), 0);
  const realStats = getRealStats();

  res.json({
    stats: {
      ...realStats,
      liveApplicationsCount: db.applications.length,
      unreadMessages: db.messages.filter(m => m.status === 'Unread').length,
      totalOffers: db.offers.length,
      totalProducts: db.products.length,
      totalSubsidyCommitted,
      monthlySubsidyOutflow,
      totalEmailsDispatched: db.emailLogs.length,
      emailAlertsActive: emailConfig.enabled
    },
    applications: db.applications,
    offers: db.offers,
    products: db.products,
    messages: db.messages,
    emailConfig: getSanitizedEmailConfigForAdmin(),
    emailLogs: db.emailLogs,
    siteConfig
  });
});

// Email Notification Service Endpoints for Owner Dashboard
app.get('/api/admin/email-settings', requireAdmin, (_req, res) => {
  res.json({
    config: getSanitizedEmailConfigForAdmin(),
    stats: {
      totalDispatched: db.emailLogs.length,
      deliveredCount: db.emailLogs.filter(l => l.status === 'Delivered' && (l.deliveryType === 'SMTP' || l.deliveryType === 'Resend')).length,
      lastDispatchedAt: db.emailLogs[0]?.sentAt || null,
      ownerEmail: emailConfig.ownerEmail
    }
  });
});

app.put('/api/admin/email-settings', requireAdmin, async (req, res) => {
  const incoming = req.body || {};
  const incomingPassword = typeof incoming.smtpPassword === 'string' ? incoming.smtpPassword.trim() : '';
  const nextSmtpPassword =
    incomingPassword === SMTP_MASK
      ? emailConfig.smtpPassword
      : incomingPassword;

  emailConfig = {
    ...emailConfig,
    enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : emailConfig.enabled,
    ownerEmail: typeof incoming.ownerEmail === 'string' && incoming.ownerEmail.trim() ? incoming.ownerEmail.trim() : emailConfig.ownerEmail,
    secondaryEmail: typeof incoming.secondaryEmail === 'string' ? incoming.secondaryEmail.trim() : emailConfig.secondaryEmail,
    notifyOnNewApplication: typeof incoming.notifyOnNewApplication === 'boolean' ? incoming.notifyOnNewApplication : emailConfig.notifyOnNewApplication,
    notifyHighSubsidy: typeof incoming.notifyHighSubsidy === 'boolean' ? incoming.notifyHighSubsidy : emailConfig.notifyHighSubsidy,
    notifyOnStatusUpdate: typeof incoming.notifyOnStatusUpdate === 'boolean' ? incoming.notifyOnStatusUpdate : emailConfig.notifyOnStatusUpdate,
    notifyOnContactForm: typeof incoming.notifyOnContactForm === 'boolean' ? incoming.notifyOnContactForm : emailConfig.notifyOnContactForm,
    senderName: typeof incoming.senderName === 'string' ? incoming.senderName.trim() : emailConfig.senderName,
    senderEmail: typeof incoming.senderEmail === 'string' ? incoming.senderEmail.trim() : emailConfig.senderEmail,
    smtpHost: typeof incoming.smtpHost === 'string' ? incoming.smtpHost.trim() : emailConfig.smtpHost,
    smtpPort: Number(incoming.smtpPort) || emailConfig.smtpPort,
    smtpUser: typeof incoming.smtpUser === 'string' ? incoming.smtpUser.trim() : emailConfig.smtpUser,
    smtpPassword: nextSmtpPassword,
    smtpSecure: typeof incoming.smtpSecure === 'boolean' ? incoming.smtpSecure : emailConfig.smtpSecure
  };
  res.json({ success: true, config: getSanitizedEmailConfigForAdmin() });
});

app.post('/api/admin/email-test', requireAdmin, async (req, res) => {
  const targetEmail = String(req.body?.email || emailConfig.ownerEmail || 'lakshyagamer6067@gmail.com').trim();
  const sampleApp = {
    id: 'APP2026-TEST-' + Math.floor(1000 + Math.random() * 9000),
    fullName: 'Lakshya Gamer (Verified Owner)',
    mobile: '9876543210',
    email: targetEmail,
    address: 'Sainex Factory Point, Hinjewadi Phase 1, Pune',
    district: 'Pune',
    state: 'Maharashtra',
    pincode: '411057',
    tvModel: 'Sainex Apex 55" 4K Ultra HD Smart QLED TV',
    subsidyPercent: 80,
    subsidyMonths: 12,
    monthlySubsidyAmount: 2999,
    totalSubsidyAmount: 35988,
    exchangeIncluded: 'Yes (₹12,000 Bonus Old TV)',
    purchaseInvoiceDetails: 'INV-TEST-2026-01',
    purchaseDate: new Date().toISOString().slice(0, 10),
    documents: [{ name: 'test_invoice.pdf', type: 'Purchase Invoice', size: '250 KB' }],
    date: new Date().toLocaleDateString('en-GB')
  };

  try {
    const log = await sendOwnerEmailAlert(sampleApp, true);
    const deliveredExternally = log?.status === 'Delivered' && (log.deliveryType === 'SMTP' || log.deliveryType === 'Resend');
    res.json({
      success: true,
      deliveredExternally,
      message: deliveredExternally
        ? `Real email delivered to ${targetEmail} via ${log?.deliveryType}!`
        : log?.errorMessage || `Saved in Admin logs (add Gmail App Password / SMTP to deliver to ${targetEmail}).`,
      log
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to dispatch test email notification.' });
  }
});

app.get('/api/admin/email-logs', requireAdmin, (_req, res) => {
  res.json(db.emailLogs || []);
});

app.get('/api/admin/applications', requireAdmin, (_req, res) => {
  res.json(db.applications);
});

app.get('/api/admin/applications/:id/document-url', requireAdmin, (req, res) => {
  const storagePath = String(req.query?.path || '').trim();
  const downloadUrl = resolveDocumentDownloadUrl(req.params.id, storagePath);
  if (!downloadUrl) {
    return res.status(404).json({ error: 'Document file is not available.' });
  }
  res.json({ url: downloadUrl, isLocalRaw: true });
});

app.get('/api/admin/applications/:id/document-raw', requireAdmin, async (req, res) => {
  const storagePath = String(req.query?.path || '').trim();
  let docFile: Awaited<ReturnType<typeof getStoredDocument>>;
  try {
    docFile = await getStoredDocument(req.params.id, storagePath);
  } catch (error) {
    console.error('Private document download failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'The private document store is temporarily unavailable.' });
  }
  if (!docFile) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  const safeHeaderFilename = String(docFile.filename || 'document').replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', docFile.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${safeHeaderFilename}"`);
  res.send(docFile.buffer);
});

// Applicants only ever see Pending / Approved / Rejected; Verified and Under Review are owner-only steps.
const APPLICATION_STATUSES = ['Submitted', 'Under Review', 'Verified', 'Approved', 'Rejected'];

app.put('/api/admin/applications/:id/status', requireAdmin, async (req, res) => {
  const { status, adminRemarks, subsidyPercent, subsidyMonths } = req.body || {};
  const appItem = db.applications.find(a => a.id === req.params.id);
  if (!appItem) {
    return res.status(404).json({ error: 'Application not found' });
  }
  if (typeof status === 'string' && status && !APPLICATION_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Use one of: ${APPLICATION_STATUSES.join(', ')}.` });
  }
  const updatedApp = { ...appItem };
  const previousStatus = updatedApp.status;
  if (typeof status === 'string' && status) {
    updatedApp.status = status;
  }
  if (typeof adminRemarks === 'string') {
    updatedApp.adminRemarks = adminRemarks;
  }
  // The applicant reads these remarks on the track page, so a final decision never goes out
  // with an empty (or the auto-generated "awaiting verification") message.
  const remarkIsEmptyOrAuto = !String(updatedApp.adminRemarks || '').trim() ||
    /^Application submitted for .*Awaiting admin verific/i.test(String(updatedApp.adminRemarks).trim());
  if (updatedApp.status === 'Approved' && remarkIsEmptyOrAuto) {
    updatedApp.adminRemarks = 'Approved with monthly subsidy plan.';
  }
  if (updatedApp.status === 'Rejected' && remarkIsEmptyOrAuto) {
    updatedApp.adminRemarks = 'Your application could not be approved at this time.';
  }
  if (subsidyPercent !== undefined || subsidyMonths !== undefined) {
    const pct = Math.min(80, Math.max(50, Number(subsidyPercent ?? updatedApp.subsidyPercent) || 70));
    const mo = Math.min(12, Math.max(8, Number(subsidyMonths ?? updatedApp.subsidyMonths) || 12));
    const matchedProd = db.products.find(p => p.name === updatedApp.tvModel);
    const basePrice = matchedProd ? matchedProd.price : 25000;
    updatedApp.subsidyPercent = pct;
    updatedApp.subsidyMonths = mo;
    updatedApp.totalSubsidyAmount = Math.round((basePrice * pct) / 100);
    updatedApp.monthlySubsidyAmount = Math.round(updatedApp.totalSubsidyAmount / mo);
  }

  const referrer = db.applications.find(a => a.id === updatedApp.referredByApplicationId);
  if (shouldCreditReferralReward(updatedApp, referrer, db.applications)) {
    updatedApp.referralRewardCreditedAt = new Date().toISOString();
  }

  // Answer right away: the decision must never wait on (or fail because of) an email provider.
  const emailApplicant =
    (updatedApp.status === 'Approved' || updatedApp.status === 'Rejected') && previousStatus !== updatedApp.status;
  const decidedStatus = updatedApp.status;

  try {
    await persistApplication(updatedApp);
  } catch (error) {
    console.error('Application status persistence failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'Application status could not be saved. Please try again.' });
  }
  Object.assign(appItem, updatedApp);

  broadcastAdminEvent('application_updated', appItem);
  res.json({ ...appItem, latestEmailNotification: null, applicantEmailQueued: emailApplicant });

  if (emailApplicant) {
    // Email the applicant in the background (Approved / Rejected only); the result shows under Email Alerts.
    sendApplicantStatusEmail(appItem, decidedStatus)
      .then(() => broadcastAdminEvent('application_updated', appItem))
      .catch((err: any) => console.error('Applicant status email dispatch error:', err?.message || err));
  }
});

app.delete('/api/admin/applications/:id', requireAdmin, async (req, res) => {
  const idx = db.applications.findIndex(a => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Application not found' });

  const appItem = db.applications[idx];
  try {
    const documentPaths = Array.isArray(appItem.documents)
      ? appItem.documents.map((document: any) => String(document.storagePath || '')).filter(Boolean)
      : [];
    await Promise.all(documentPaths.map(deletePrivateDocument));
    await deleteApplicationRecord(appItem.id);
  } catch (error) {
    console.error('Application deletion failed:', error instanceof Error ? error.message : 'Unknown error');
    return res.status(503).json({ error: 'The application and its documents could not be deleted. Please try again.' });
  }
  db.applications.splice(idx, 1);
  res.json({ success: true });
});

app.put('/api/admin/site-config', requireAdmin, async (req, res) => {
  const incoming = req.body || {};
  siteConfig = {
    ...siteConfig,
    brandName: typeof incoming.brandName === 'string' ? incoming.brandName.trim() : siteConfig.brandName,
    brandSub: typeof incoming.brandSub === 'string' ? incoming.brandSub.trim() : siteConfig.brandSub,
    topBannerEnabled: typeof incoming.topBannerEnabled === 'boolean' ? incoming.topBannerEnabled : siteConfig.topBannerEnabled,
    topBannerText: typeof incoming.topBannerText === 'string' ? incoming.topBannerText : siteConfig.topBannerText,
    heroBadge: typeof incoming.heroBadge === 'string' ? incoming.heroBadge : siteConfig.heroBadge,
    heroTitle: typeof incoming.heroTitle === 'string' ? incoming.heroTitle : siteConfig.heroTitle,
    heroSubtitle: typeof incoming.heroSubtitle === 'string' ? incoming.heroSubtitle : siteConfig.heroSubtitle,
    heroPrimaryBtn: typeof incoming.heroPrimaryBtn === 'string' ? incoming.heroPrimaryBtn : siteConfig.heroPrimaryBtn,
    heroSecondaryBtn: typeof incoming.heroSecondaryBtn === 'string' ? incoming.heroSecondaryBtn : siteConfig.heroSecondaryBtn,
    heroImageUrl: sanitizeUrl(incoming.heroImageUrl, siteConfig.heroImageUrl),
    heroCardBadge: typeof incoming.heroCardBadge === 'string' ? incoming.heroCardBadge : siteConfig.heroCardBadge,
    heroCardTitle: typeof incoming.heroCardTitle === 'string' ? incoming.heroCardTitle : siteConfig.heroCardTitle,
    heroCardFooter: typeof incoming.heroCardFooter === 'string' ? incoming.heroCardFooter : siteConfig.heroCardFooter,
    showTopOfferStrip: typeof incoming.showTopOfferStrip === 'boolean' ? incoming.showTopOfferStrip : siteConfig.showTopOfferStrip,
    showQuickCards: typeof incoming.showQuickCards === 'boolean' ? incoming.showQuickCards : siteConfig.showQuickCards,
    showFeaturedProducts: typeof incoming.showFeaturedProducts === 'boolean' ? incoming.showFeaturedProducts : siteConfig.showFeaturedProducts,
    showEligibilityBanner: typeof incoming.showEligibilityBanner === 'boolean' ? incoming.showEligibilityBanner : siteConfig.showEligibilityBanner,
    showHowItWorks: typeof incoming.showHowItWorks === 'boolean' ? incoming.showHowItWorks : siteConfig.showHowItWorks,
    howItWorksSteps: Array.isArray(incoming.howItWorksSteps) ? incoming.howItWorksSteps : siteConfig.howItWorksSteps,
    contactPhone: typeof incoming.contactPhone === 'string' ? incoming.contactPhone : siteConfig.contactPhone,
    contactEmail: typeof incoming.contactEmail === 'string' ? incoming.contactEmail : siteConfig.contactEmail,
    contactAddress: typeof incoming.contactAddress === 'string' ? incoming.contactAddress : siteConfig.contactAddress,
    footerDescription: typeof incoming.footerDescription === 'string' ? incoming.footerDescription : siteConfig.footerDescription,
    navLabels: incoming.navLabels ? { ...siteConfig.navLabels, ...incoming.navLabels } : siteConfig.navLabels,
    navVisibility: incoming.navVisibility ? { ...siteConfig.navVisibility, ...incoming.navVisibility } : siteConfig.navVisibility,
  };
  res.json(siteConfig);
});

// Admin Offers CRUD
app.post('/api/admin/offers', requireAdmin, (req, res) => {
  const b = req.body || {};
  const subsidyPercent = Math.min(80, Math.max(50, Number(b.subsidyPercent) || 70));
  const subsidyMonths = Math.min(12, Math.max(8, Number(b.subsidyMonths) || 12));
  const offerPrice = Number(b.offerPrice) || 22490;
  const totalSubsidy = Math.round((offerPrice * subsidyPercent) / 100);
  const monthlySubsidy = Math.round(totalSubsidy / subsidyMonths);

  const newOffer = {
    id: 'off-' + Date.now(),
    size: String(b.size || '43 Inch'),
    title: String(b.title || 'New LED TV Offer'),
    type: String(b.type || '50%-80% Subsidy'),
    discountPercentage: Number(b.discountPercentage) || 30,
    subsidyPercent,
    subsidyMonths,
    totalSubsidy,
    monthlySubsidy,
    exchangeBonus: Number(b.exchangeBonus) || 5000,
    cashback: Number(b.cashback) || 2500,
    originalPrice: Number(b.originalPrice) || 29990,
    offerPrice,
    model: String(b.model || 'Smart LED TV'),
    description: String(b.description || ''),
    badge: String(b.badge || `${subsidyPercent}% SUBSIDY`),
    discountBadge: `${Number(b.discountPercentage) || 30}% OFF`,
    validUntil: String(b.validUntil || '2026-12-31')
  };
  db.offers.unshift(newOffer);
  res.status(201).json(newOffer);
});

app.delete('/api/admin/offers/:id', requireAdmin, (req, res) => {
  const idx = db.offers.findIndex(o => o.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Offer not found' });
  db.offers.splice(idx, 1);
  res.json({ success: true });
});

// Admin Products CRUD
app.post('/api/admin/products', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const price = Number(b.price) || 23990;
  const subsidyPercent = Math.min(80, Math.max(50, Number(b.subsidyPercent) || 70));
  const defaultMonths = Math.min(12, Math.max(8, Number(b.defaultMonths) || 12));
  const totalSubsidy = Math.round((price * subsidyPercent) / 100);
  const monthlySubsidy = Math.round(totalSubsidy / defaultMonths);

  const newProduct = {
    id: 'prod-' + Date.now(),
    sku: `SNX-TV-${Date.now().toString().slice(-4)}`,
    size: String(b.size || '43 Inch'),
    brandSeries: String(b.brandSeries || 'VisionPro'),
    name: String(b.name || 'New Smart LED TV'),
    panelType: String(b.panelType || '4K UHD LED'),
    price,
    originalPrice: Number(b.originalPrice) || 29990,
    discount: String(b.discount || '30% OFF'),
    discountPercent: Number(b.discountPercent) || 30,
    subsidyPercent,
    totalSubsidy,
    defaultMonths,
    monthlySubsidy,
    exchangeBonus: Number(b.exchangeBonus) || 5000,
    cashback: Number(b.cashback) || 2500,
    offerType: String(b.offerType || 'Up to 80% Subsidy'),
    extraBadge: `${subsidyPercent}% Subsidy • ${defaultMonths} Mo Plan`,
    resolution: String(b.resolution || '4K Ultra HD'),
    sound: String(b.sound || '24W Dolby Audio'),
    connectivity: String(b.connectivity || '3 HDMI, 2 USB, Wi-Fi'),
    warranty: '2 Years Brand Warranty',
    imageUrl: sanitizeUrl(b.imageUrl, 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=600&q=80'),
    inStock: b.inStock !== false,
    availableDistricts: Array.isArray(b.availableDistricts) ? b.availableDistricts : HARYANA_HUBS.map(h => h.district),
    districtHubOffers: Object.fromEntries(
      HARYANA_HUBS.map(h => [h.district, { eta: h.eta, localOffer: h.localOffer, stockCount: 10 }])
    )
  };
  db.products.unshift(newProduct);
  res.status(201).json(newProduct);
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  const idx = db.products.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Product not found' });
  const incoming = req.body || {};
  const current = db.products[idx];
  const price = Number(incoming.price ?? current.price) || current.price || 23990;
  const subsidyPercent = Math.min(80, Math.max(50, Number(incoming.subsidyPercent ?? current.subsidyPercent) || current.subsidyPercent || 70));
  const defaultMonths = Math.min(12, Math.max(8, Number(incoming.defaultMonths ?? current.defaultMonths) || current.defaultMonths || 12));
  const totalSubsidy = Math.round((price * subsidyPercent) / 100);
  const monthlySubsidy = Math.round(totalSubsidy / defaultMonths);

  db.products[idx] = {
    ...current,
    ...incoming,
    price,
    subsidyPercent,
    defaultMonths,
    totalSubsidy,
    monthlySubsidy,
    extraBadge: `${subsidyPercent}% Subsidy • ${defaultMonths} Mo Plan`,
    imageUrl: sanitizeUrl(incoming.imageUrl, current.imageUrl),
    id: req.params.id
  };
  res.json(db.products[idx]);
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const idx = db.products.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Product not found' });
  db.products.splice(idx, 1);
  res.json({ success: true });
});

// Admin Contact Messages
app.get('/api/admin/messages', requireAdmin, (_req, res) => {
  res.json(db.messages);
});

app.put('/api/admin/messages/:id', requireAdmin, (req, res) => {
  const msg = db.messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found' });
  msg.status = req.body?.status === 'Resolved' ? 'Resolved' : 'Read';
  res.json(msg);
});

app.use('/api', (err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!err) return next();
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Uploaded payload is too large. Please upload smaller files.' });
  }
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ error: 'Invalid JSON request payload.' });
  }
  return res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const PORT = isProd ? (Number(process.env.PORT) || 3000) : 3000;
  if (isProd && (!GITHUB_LOGIN_ENABLED || ADMIN_GITHUB_USERS.length === 0)) {
    throw new Error('Production admin access requires GitHub OAuth credentials and an explicit ADMIN_GITHUB_USERS allowlist.');
  }
  if (!isSupabaseConfigured()) {
    if (isProd) {
      throw new Error('Supabase persistence is required in production.');
    }
    console.warn('[persistence] Supabase is not configured; application writes and document uploads will be unavailable.');
  } else {
    db.applications = await loadApplications();
    console.log(`[persistence] Loaded ${db.applications.length} persisted application(s).`);
  }

  // Hide the admin page: with GitHub sign-in on, /admin does not exist for anyone but the signed-in owner.
  app.get(['/admin', '/admin/*'], (req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!GITHUB_LOGIN_ENABLED) return next();
    const cookieToken = readCookie(req, ADMIN_SESSION_COOKIE);
    if (!cookieToken || !verifySessionToken(cookieToken)) {
      return res.status(404).type('text/plain').send('Not found');
    }
    res.setHeader('Cache-Control', 'no-store');
    return next();
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      const refCode = String(req.query?.ref || '').trim();
      if (!refCode) {
        return res.sendFile(indexFile);
      }
      try {
        let html = fs.readFileSync(indexFile, 'utf8');
        const allRanked = getRankedLeaderboard(Math.max(10, db.applications.length));
        const currentEntry = allRanked.find(e => e.referralCode.toLowerCase() === refCode.toLowerCase());
        const ogTitle = currentEntry
          ? `Rank #${currentEntry.rank} (${currentEntry.tier} Badge) — ${currentEntry.displayName} | Sainex Leaderboard`
          : 'Sainex LED TV Referral Leaderboard — Claim 50%–80% Monthly Subsidy';
        const ogDesc = currentEntry
          ? `${currentEntry.displayName} holds Rank #${currentEntry.rank} with ${currentEntry.totalPoints.toLocaleString('en-IN')} Loyalty Points & ${currentEntry.referralsCount} referrals. Join via this link for +250 Welcome Points!`
          : 'Join Sainex LED TV Manufacturing Point Referral Leaderboard and earn +500 Bonus Loyalty Points per friend on 50%–80% monthly subsidy LED TVs.';
        const ogImage = `/api/loyalty/og-card.svg?ref=${encodeURIComponent(refCode)}`;
        html = html
          .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${escapeXml(ogTitle)}" />`)
          .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${escapeXml(ogDesc)}" />`)
          .replace(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${escapeXml(ogImage)}" />`)
          .replace(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${escapeXml(ogTitle)}" />`)
          .replace(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${escapeXml(ogDesc)}" />`)
          .replace(/<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${escapeXml(ogImage)}" />`);
        return res.send(html);
      } catch {
        return res.sendFile(indexFile);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sainex LED TV Manufacturing Point (Pune, Maharashtra) server running on http://0.0.0.0:${PORT} (${db.products.length} TVs, ${db.offers.length} Offers loaded)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
