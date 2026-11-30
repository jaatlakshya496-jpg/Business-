import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null | undefined = undefined;

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) {
    return cachedClient;
  }

  const rawUrl = (process.env.SUPABASE_URL || '').trim();
  const rawKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!rawUrl || !rawKey) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      console.warn('Supabase URL must use http or https scheme.');
      cachedClient = null;
      return null;
    }
  } catch {
    console.warn('Invalid SUPABASE_URL configured; falling back to in-memory store.');
    cachedClient = null;
    return null;
  }

  cachedClient = createClient(rawUrl, rawKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseClient() !== null;
}

// ---------------------------------------------------------------------------
// Row Mappers (camelCase <-> snake_case)
// ---------------------------------------------------------------------------

export function productToRow(p: any) {
  return {
    id: String(p.id),
    sku: String(p.sku || ''),
    size: String(p.size || ''),
    brand_series: String(p.brandSeries || ''),
    name: String(p.name || ''),
    panel_type: String(p.panelType || ''),
    original_price: Number(p.originalPrice) || 0,
    price: Number(p.price) || 0,
    discount: String(p.discount || ''),
    discount_percent: Number(p.discountPercent) || 0,
    subsidy_percent: Number(p.subsidyPercent) || 50,
    total_subsidy: Number(p.totalSubsidy) || 0,
    default_months: Number(p.defaultMonths) || 12,
    monthly_subsidy: Number(p.monthlySubsidy) || 0,
    exchange_bonus: Number(p.exchangeBonus) || 0,
    cashback: Number(p.cashback) || 0,
    offer_type: String(p.offerType || ''),
    extra_badge: String(p.extraBadge || ''),
    resolution: String(p.resolution || ''),
    sound: String(p.sound || ''),
    connectivity: String(p.connectivity || ''),
    warranty: String(p.warranty || ''),
    image_url: String(p.imageUrl || ''),
    in_stock: p.inStock !== false,
    available_districts: Array.isArray(p.availableDistricts) ? p.availableDistricts : [],
    district_hub_offers: p.districtHubOffers && typeof p.districtHubOffers === 'object' ? p.districtHubOffers : {},
  };
}

export function rowToProduct(r: any) {
  return {
    id: r.id,
    sku: r.sku,
    size: r.size,
    brandSeries: r.brand_series,
    name: r.name,
    panelType: r.panel_type,
    originalPrice: r.original_price,
    price: r.price,
    discount: r.discount,
    discountPercent: r.discount_percent,
    subsidyPercent: r.subsidy_percent,
    totalSubsidy: r.total_subsidy,
    defaultMonths: r.default_months,
    monthlySubsidy: r.monthly_subsidy,
    exchangeBonus: r.exchange_bonus,
    cashback: r.cashback,
    offerType: r.offer_type,
    extraBadge: r.extra_badge,
    resolution: r.resolution,
    sound: r.sound,
    connectivity: r.connectivity,
    warranty: r.warranty,
    imageUrl: r.image_url,
    inStock: r.in_stock,
    availableDistricts: Array.isArray(r.available_districts) ? r.available_districts : [],
    districtHubOffers: r.district_hub_offers && typeof r.district_hub_offers === 'object' ? r.district_hub_offers : {},
  };
}

export function offerToRow(o: any) {
  return {
    id: String(o.id),
    size: String(o.size || ''),
    title: String(o.title || ''),
    type: String(o.type || ''),
    discount_percentage: Number(o.discountPercentage) || 0,
    subsidy_percent: Number(o.subsidyPercent) || 50,
    subsidy_months: Number(o.subsidyMonths) || 12,
    monthly_subsidy: Number(o.monthlySubsidy) || 0,
    total_subsidy: Number(o.totalSubsidy) || 0,
    exchange_bonus: Number(o.exchangeBonus) || 0,
    cashback: Number(o.cashback) || 0,
    original_price: Number(o.originalPrice) || 0,
    offer_price: Number(o.offerPrice) || 0,
    model: String(o.model || ''),
    description: String(o.description || ''),
    badge: String(o.badge || ''),
    discount_badge: String(o.discountBadge || ''),
    valid_until: String(o.validUntil || '2026-12-31'),
  };
}

export function rowToOffer(r: any) {
  return {
    id: r.id,
    size: r.size,
    title: r.title,
    type: r.type,
    discountPercentage: r.discount_percentage,
    subsidyPercent: r.subsidy_percent,
    subsidyMonths: r.subsidy_months,
    monthlySubsidy: r.monthly_subsidy,
    totalSubsidy: r.total_subsidy,
    exchangeBonus: r.exchange_bonus,
    cashback: r.cashback,
    originalPrice: r.original_price,
    offerPrice: r.offer_price,
    model: r.model,
    description: r.description,
    badge: r.badge,
    discountBadge: r.discount_badge,
    validUntil: r.valid_until,
  };
}

export function applicationToRow(a: any) {
  return {
    id: String(a.id),
    full_name: String(a.fullName || ''),
    mobile: String(a.mobile || ''),
    email: String(a.email || ''),
    address: String(a.address || ''),
    state: String(a.state || 'Maharashtra'),
    district: String(a.district || ''),
    pincode: String(a.pincode || ''),
    application_type: String(a.applicationType || '50%-80% Monthly Subsidy'),
    selected_item: String(a.selectedItem || ''),
    tv_model: String(a.tvModel || ''),
    subsidy_percent: Number(a.subsidyPercent) || 70,
    subsidy_months: Number(a.subsidyMonths) || 12,
    total_subsidy_amount: Number(a.totalSubsidyAmount) || 0,
    monthly_subsidy_amount: Number(a.monthlySubsidyAmount) || 0,
    exchange_included: String(a.exchangeIncluded || 'No'),
    purchase_date: String(a.purchaseDate || ''),
    purchase_invoice_details: String(a.purchaseInvoiceDetails || ''),
    documents: Array.isArray(a.documents) ? a.documents : [],
    referral_code: String(a.referralCode || ''),
    referred_by: String(a.referredBy || ''),
    welcome_referral_bonus: Number(a.welcomeReferralBonus) || 0,
    referral_bonus_points: Number(a.referralBonusPoints) || 0,
    referrals_count: Number(a.referralsCount) || 0,
    referred_friends: Array.isArray(a.referredFriends) ? a.referredFriends : [],
    redeemed_points: Number(a.redeemedPoints) || 0,
    redeemed_coupons: Array.isArray(a.redeemedCoupons) ? a.redeemedCoupons : [],
    email_notifications: Array.isArray(a.emailNotifications) ? a.emailNotifications : [],
    status: String(a.status || 'Submitted'),
    date: String(a.date || ''),
    admin_remarks: String(a.adminRemarks || ''),
    created_at: a.createdAt || new Date().toISOString(),
  };
}

export function rowToApplication(r: any) {
  return {
    id: r.id,
    fullName: r.full_name,
    mobile: r.mobile,
    email: r.email,
    address: r.address,
    state: r.state,
    district: r.district,
    pincode: r.pincode,
    applicationType: r.application_type,
    selectedItem: r.selected_item,
    tvModel: r.tv_model,
    subsidyPercent: r.subsidy_percent,
    subsidyMonths: r.subsidy_months,
    totalSubsidyAmount: r.total_subsidy_amount,
    monthlySubsidyAmount: r.monthly_subsidy_amount,
    exchangeIncluded: r.exchange_included,
    purchaseDate: r.purchase_date,
    purchaseInvoiceDetails: r.purchase_invoice_details,
    documents: Array.isArray(r.documents) ? r.documents : [],
    referralCode: r.referral_code,
    referredBy: r.referred_by,
    welcomeReferralBonus: r.welcome_referral_bonus,
    referralBonusPoints: r.referral_bonus_points,
    referralsCount: r.referrals_count,
    referredFriends: Array.isArray(r.referred_friends) ? r.referred_friends : [],
    redeemedPoints: r.redeemed_points,
    redeemedCoupons: Array.isArray(r.redeemed_coupons) ? r.redeemed_coupons : [],
    emailNotifications: Array.isArray(r.email_notifications) ? r.email_notifications : [],
    status: r.status,
    date: r.date,
    adminRemarks: r.admin_remarks,
    createdAt: r.created_at,
  };
}

export function messageToRow(m: any) {
  return {
    id: String(m.id),
    name: String(m.name || ''),
    email: String(m.email || ''),
    mobile: String(m.mobile || ''),
    message: String(m.message || ''),
    date: String(m.date || ''),
    status: String(m.status || 'Unread'),
  };
}

export function rowToMessage(r: any) {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    mobile: r.mobile,
    message: r.message,
    date: r.date,
    status: r.status,
  };
}

export function emailLogToRow(e: any) {
  return {
    id: String(e.id),
    recipient: String(e.recipient || ''),
    recipient_type: String(e.recipientType || 'Owner'),
    status_trigger: String(e.statusTrigger || 'Submitted'),
    subject: String(e.subject || ''),
    preview_text: String(e.previewText || ''),
    html_body: String(e.htmlBody || ''),
    status: String(e.status || 'Delivered'),
    application_id: e.applicationId || null,
    applicant_name: e.applicantName || null,
    sent_at: e.sentAt || new Date().toISOString(),
    delivery_type: String(e.deliveryType || 'Internal Service'),
    details: e.details && typeof e.details === 'object' ? e.details : {},
  };
}

export function rowToEmailLog(r: any) {
  return {
    id: r.id,
    recipient: r.recipient,
    recipientType: r.recipient_type,
    statusTrigger: r.status_trigger,
    subject: r.subject,
    previewText: r.preview_text,
    htmlBody: r.html_body,
    status: r.status,
    applicationId: r.application_id,
    applicantName: r.applicant_name,
    sentAt: r.sent_at,
    deliveryType: r.delivery_type,
    details: r.details && typeof r.details === 'object' ? r.details : {},
  };
}

// ---------------------------------------------------------------------------
// Hydration & Persistence Helpers (Non-blocking, Safe Fallback)
// ---------------------------------------------------------------------------

export async function hydrateFromSupabase(state: {
  db: {
    offers: any[];
    products: any[];
    applications: any[];
    messages: any[];
    emailLogs: any[];
  };
  siteConfig: any;
  emailConfig: any;
  adminCredentials: { email: string | null; salt: string | null; hash: string | null };
  initialProducts: any[];
  initialOffers: any[];
}): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  try {
    // 1. Products
    const prodRes = await supabase
      .from('sainex_products')
      .select('*')
      .order('created_at', { ascending: true });

    if (prodRes.error) {
      console.warn('Supabase products read skipped:', prodRes.error.message);
      return false;
    }

    if (Array.isArray(prodRes.data) && prodRes.data.length > 0) {
      state.db.products = prodRes.data.map(rowToProduct);
    } else if (state.initialProducts.length > 0) {
      const seedRows = state.initialProducts.map(productToRow);
      const { error: seedProdErr } = await supabase
        .from('sainex_products')
        .upsert(seedRows, { onConflict: 'id' });
      if (seedProdErr) {
        console.warn('Supabase products seed warning:', seedProdErr.message);
      }
    }

    // 2. Offers
    const offRes = await supabase
      .from('sainex_offers')
      .select('*')
      .order('created_at', { ascending: true });
    if (!offRes.error) {
      if (Array.isArray(offRes.data) && offRes.data.length > 0) {
        state.db.offers = offRes.data.map(rowToOffer);
      } else if (state.initialOffers.length > 0) {
        const seedOffers = state.initialOffers.map(offerToRow);
        const { error: seedOffErr } = await supabase
          .from('sainex_offers')
          .upsert(seedOffers, { onConflict: 'id' });
        if (seedOffErr) {
          console.warn('Supabase offers seed warning:', seedOffErr.message);
        }
      }
    }

    // 3. Applications
    const appRes = await supabase
      .from('sainex_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (!appRes.error && Array.isArray(appRes.data)) {
      state.db.applications = appRes.data.map(rowToApplication);
    }

    // 4. Messages
    const msgRes = await supabase
      .from('sainex_messages')
      .select('*')
      .order('created_at', { ascending: false });
    if (!msgRes.error && Array.isArray(msgRes.data)) {
      state.db.messages = msgRes.data.map(rowToMessage);
    }

    // 5. Email logs
    const emailRes = await supabase
      .from('sainex_email_logs')
      .select('*')
      .order('sent_at', { ascending: false })
      .limit(100);
    if (!emailRes.error && Array.isArray(emailRes.data)) {
      state.db.emailLogs = emailRes.data.map(rowToEmailLog);
    }

    // 6. Settings (siteConfig, emailConfig, adminCredentials)
    const setRes = await supabase.from('sainex_settings').select('key, value');
    if (!setRes.error && Array.isArray(setRes.data)) {
      for (const row of setRes.data) {
        if (row.key === 'site_config' && row.value && typeof row.value === 'object') {
          Object.assign(state.siteConfig, row.value);
        } else if (row.key === 'email_config' && row.value && typeof row.value === 'object') {
          Object.assign(state.emailConfig, row.value);
        } else if (row.key === 'admin_credentials' && row.value && typeof row.value === 'object') {
          if (row.value.email && row.value.salt && row.value.hash) {
            state.adminCredentials.email = row.value.email;
            state.adminCredentials.salt = row.value.salt;
            state.adminCredentials.hash = row.value.hash;
          }
        }
      }
    }

    console.log(
      `Supabase connected & synced (${state.db.products.length} products, ${state.db.offers.length} offers, ${state.db.applications.length} applications).`
    );
    return true;
  } catch (err: any) {
    console.warn('Supabase hydration warning:', err?.message || err);
    return false;
  }
}

export async function upsertSupabaseApplication(appItem: any): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from('sainex_applications')
    .upsert(applicationToRow(appItem), { onConflict: 'id' });
  if (error) console.error('Supabase application upsert failed:', error.message);
}

export async function deleteSupabaseApplication(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from('sainex_applications').delete().eq('id', id);
  if (error) console.error('Supabase application delete failed:', error.message);
}

export async function upsertSupabaseProduct(prod: any): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from('sainex_products')
    .upsert(productToRow(prod), { onConflict: 'id' });
  if (error) console.error('Supabase product upsert failed:', error.message);
}

export async function deleteSupabaseProduct(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from('sainex_products').delete().eq('id', id);
  if (error) console.error('Supabase product delete failed:', error.message);
}

export async function upsertSupabaseOffer(offer: any): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from('sainex_offers')
    .upsert(offerToRow(offer), { onConflict: 'id' });
  if (error) console.error('Supabase offer upsert failed:', error.message);
}

export async function deleteSupabaseOffer(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from('sainex_offers').delete().eq('id', id);
  if (error) console.error('Supabase offer delete failed:', error.message);
}

export async function upsertSupabaseMessage(msg: any): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from('sainex_messages')
    .upsert(messageToRow(msg), { onConflict: 'id' });
  if (error) console.error('Supabase message upsert failed:', error.message);
}

export async function insertSupabaseEmailLog(logEntry: any): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from('sainex_email_logs')
    .upsert(emailLogToRow(logEntry), { onConflict: 'id' });
  if (error) console.error('Supabase email log insert failed:', error.message);
}

export async function saveSupabaseSetting(key: string, value: any): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from('sainex_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) console.error(`Supabase setting (${key}) save failed:`, error.message);
}

const ALLOWED_DOC_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const DOCUMENTS_BUCKET = 'sainex-documents';

const inMemoryDocumentStore = new Map<
  string,
  { buffer: Buffer; mimeType: string; filename: string }
>();

export function getInMemoryDocument(appId: string, storagePath: string) {
  const safeAppId = String(appId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanPath = String(storagePath || '').trim();
  if (!safeAppId || !cleanPath || !cleanPath.startsWith(`local/${safeAppId}/`)) {
    return null;
  }
  return inMemoryDocumentStore.get(cleanPath) || null;
}

export async function uploadDocumentToSupabaseStorage(
  appId: string,
  doc: {
    name?: string;
    type?: string;
    size?: string;
    mimeType?: string;
    contentBase64?: string;
  }
): Promise<{ name: string; type: string; size: string; storagePath?: string }> {
  const cleanName = String(doc?.name || 'Document').slice(0, 120);
  const cleanType = String(doc?.type || 'Supporting Document').slice(0, 60);
  const cleanSize = String(doc?.size || 'Unknown').slice(0, 30);

  const baseDoc = { name: cleanName, type: cleanType, size: cleanSize };

  const supabase = getSupabaseClient();
  const rawBase64 = typeof doc?.contentBase64 === 'string' ? doc.contentBase64.trim() : '';
  if (!rawBase64) {
    return baseDoc;
  }

  let mimeType = String(doc?.mimeType || 'application/octet-stream').toLowerCase().trim();
  let base64Payload = rawBase64;
  const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase().trim();
    base64Payload = dataUrlMatch[2];
  }

  if (!ALLOWED_DOC_MIME_TYPES.has(mimeType)) {
    return baseDoc;
  }

  const buffer = Buffer.from(base64Payload, 'base64');
  if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
    return baseDoc;
  }

  const safeAppId = String(appId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeAppId) return baseDoc;

  const safeFilename = cleanName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'document';
  const storagePath = `${safeAppId}/${Date.now()}-${safeFilename}`;

  if (!supabase) {
    const localKey = `local/${storagePath}`;
    inMemoryDocumentStore.set(localKey, { buffer, mimeType, filename: safeFilename });
    return { ...baseDoc, storagePath: localKey };
  }

  try {
    let uploadRes = await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .upload(storagePath, buffer, { contentType: mimeType, upsert: false });

    if (uploadRes.error && /bucket.*not found/i.test(uploadRes.error.message)) {
      await supabase.storage.createBucket(DOCUMENTS_BUCKET, { public: false });
      uploadRes = await supabase.storage
        .from(DOCUMENTS_BUCKET)
        .upload(storagePath, buffer, { contentType: mimeType, upsert: false });
    }

    if (uploadRes.error) {
      console.warn('Supabase Storage upload warning:', uploadRes.error.message);
      const localKey = `local/${storagePath}`;
      inMemoryDocumentStore.set(localKey, { buffer, mimeType, filename: safeFilename });
      return { ...baseDoc, storagePath: localKey };
    }

    return { ...baseDoc, storagePath };
  } catch (err: any) {
    console.warn('Supabase Storage upload skipped:', err?.message || err);
    const localKey = `local/${storagePath}`;
    inMemoryDocumentStore.set(localKey, { buffer, mimeType, filename: safeFilename });
    return { ...baseDoc, storagePath: localKey };
  }
}

export async function createSignedDocumentUrl(
  appId: string,
  storagePath: string
): Promise<string | null> {
  const safeAppId = String(appId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanPath = String(storagePath || '').trim();
  if (!safeAppId || !cleanPath || cleanPath.includes('..')) {
    return null;
  }

  if (cleanPath.startsWith(`local/${safeAppId}/`)) {
    if (inMemoryDocumentStore.has(cleanPath)) {
      return `/api/admin/applications/${encodeURIComponent(safeAppId)}/document-raw?path=${encodeURIComponent(cleanPath)}`;
    }
    return null;
  }

  const supabase = getSupabaseClient();
  if (!supabase || !cleanPath.startsWith(`${safeAppId}/`)) {
    return null;
  }

  const { data, error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(cleanPath, 300);

  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Customer Supabase Auth Helpers (isolated per-request client)
// ---------------------------------------------------------------------------

function createSupabaseAuthClient(): SupabaseClient | null {
  const rawUrl = (process.env.SUPABASE_URL || '').trim();
  const rawKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  if (!rawUrl || !rawKey) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  } catch {
    return null;
  }
  return createClient(rawUrl, rawKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export interface CustomerUser {
  id: string;
  email: string;
  fullName: string;
}

export async function supabaseSignUp(
  email: string,
  password: string,
  fullName: string
): Promise<{ token: string; user: CustomerUser } | { error: string; status?: number }> {
  const adminClient = getSupabaseClient();
  const authClient = createSupabaseAuthClient();
  if (!adminClient || !authClient) {
    return { error: 'SUPABASE_NOT_CONFIGURED' };
  }

  const hasServiceRole = Boolean(
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim()
  );

  if (hasServiceRole) {
    const created = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (created.error) {
      return { error: created.error.message, status: 400 };
    }
    const signedIn = await authClient.auth.signInWithPassword({ email, password });
    if (signedIn.error || !signedIn.data.session || !signedIn.data.user) {
      return { error: signedIn.error?.message || 'Account created, please sign in.', status: 400 };
    }
    return {
      token: signedIn.data.session.access_token,
      user: {
        id: signedIn.data.user.id,
        email: signedIn.data.user.email || email,
        fullName: String(signedIn.data.user.user_metadata?.full_name || fullName || ''),
      },
    };
  }

  const res = await authClient.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (res.error || !res.data.user) {
    return { error: res.error?.message || 'Sign up failed.', status: 400 };
  }
  if (!res.data.session) {
    return {
      error: 'Account created! Please check your email to confirm your address before signing in.',
      status: 202,
    };
  }
  return {
    token: res.data.session.access_token,
    user: {
      id: res.data.user.id,
      email: res.data.user.email || email,
      fullName: String(res.data.user.user_metadata?.full_name || fullName || ''),
    },
  };
}

export async function supabaseSignIn(
  email: string,
  password: string
): Promise<{ token: string; user: CustomerUser } | { error: string; status?: number }> {
  const authClient = createSupabaseAuthClient();
  if (!authClient) {
    return { error: 'SUPABASE_NOT_CONFIGURED' };
  }
  const res = await authClient.auth.signInWithPassword({ email, password });
  if (res.error || !res.data.session || !res.data.user) {
    return { error: res.error?.message || 'Invalid email or password.', status: 401 };
  }
  return {
    token: res.data.session.access_token,
    user: {
      id: res.data.user.id,
      email: res.data.user.email || email,
      fullName: String(res.data.user.user_metadata?.full_name || ''),
    },
  };
}

export async function supabaseGetUser(token: string): Promise<CustomerUser | null> {
  const authClient = createSupabaseAuthClient();
  if (!authClient || !token) return null;
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data?.user) return null;
  return {
    id: data.user.id,
    email: data.user.email || '',
    fullName: String(data.user.user_metadata?.full_name || ''),
  };
}


