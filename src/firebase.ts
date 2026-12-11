import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// ---------------------------------------------------------------------------
// Validation Synchronicity Constants (Mirrors firebase-blueprint.json & rules)
// ---------------------------------------------------------------------------
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const BLUEPRINT_LIMITS = {
  idMax: 128,
  applicationIdMax: 64,
  displayNameMax: 100,
  fullNameMax: 100,
  emailMax: 150,
  mobileMax: 20,
  addressMax: 300,
  stateMax: 60,
  districtMax: 60,
  pincodeMax: 12,
  tvModelMax: 150,
  selectedItemMax: 180,
  exchangeIncludedMax: 80,
  referralCodeMax: 40,
  referredByMax: 40,
  docNameMax: 160,
  docMaxCount: 5,
  adminRemarksMax: 400,
  enquiryMessageMax: 1500,
} as const;

function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, BLUEPRINT_LIMITS.applicationIdMax);
  return cleaned.length >= 3 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = String(val ?? fallback).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

export async function syncFirebaseUserProfile(
  user: FirebaseUser,
  overrides?: {
    displayName?: string;
    district?: string;
    state?: string;
    mobile?: string;
    address?: string;
    pincode?: string;
  }
): Promise<void> {
  if (!user?.uid || !user.emailVerified || !ID_REGEX.test(user.uid)) return;

  const userDocPath = `users/${user.uid}`;
  const privateDocPath = `users/${user.uid}/private/info`;
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  const displayName = clampStr(
    overrides?.displayName || user.displayName || user.email?.split('@')[0] || 'Sainex Customer',
    BLUEPRINT_LIMITS.displayNameMax,
    'Sainex Customer'
  );
  const district = clampStr(overrides?.district || 'Pune', BLUEPRINT_LIMITS.districtMax, 'Pune');
  const state = clampStr(overrides?.state || 'Maharashtra', BLUEPRINT_LIMITS.stateMax, 'Maharashtra');
  const email = clampStr(user.email || 'user@example.com', BLUEPRINT_LIMITS.emailMax, 'user@example.com');
  const mobile = clampStr(overrides?.mobile || '', BLUEPRINT_LIMITS.mobileMax);
  const address = clampStr(overrides?.address || '', BLUEPRINT_LIMITS.addressMax);
  const pincode = clampStr(overrides?.pincode || '', BLUEPRINT_LIMITS.pincodeMax);

  if (!existingSnap.exists()) {
    try {
      const batch = writeBatch(db);
      batch.set(userRef, {
        uid: user.uid,
        displayName,
        district,
        state,
        tier: 'Bronze',
        totalPoints: 0,
        referralsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(privateRef, {
        uid: user.uid,
        email,
        mobile,
        address,
        pincode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userDocPath);
    }
    return;
  }

  if (overrides && (overrides.displayName || overrides.district || overrides.state)) {
    try {
      await updateDoc(userRef, {
        displayName,
        district,
        state,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userDocPath);
    }
  }

  if (overrides && (overrides.mobile || overrides.address || overrides.pincode)) {
    try {
      await updateDoc(privateRef, {
        email,
        mobile,
        address,
        pincode,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, privateDocPath);
    }
  }
}

export async function saveApplicationToFirestore(
  user: FirebaseUser | null,
  appData: {
    id: string;
    fullName: string;
    mobile: string;
    email: string;
    address: string;
    state: string;
    district: string;
    pincode: string;
    tvModel: string;
    selectedItem?: string;
    subsidyPercent: number;
    subsidyMonths: number;
    monthlySubsidyAmount: number;
    totalSubsidyAmount: number;
    exchangeIncluded?: string;
    referralCode?: string;
    referredBy?: string;
    documents?: Array<{ name?: string }>;
    adminRemarks?: string;
  }
): Promise<void> {
  if (!user?.uid || !user.emailVerified || !ID_REGEX.test(user.uid)) return;

  const applicationId = sanitizeId(appData.id, 'APP');
  const docPath = `applications/${applicationId}`;
  const documentNames = Array.isArray(appData.documents)
    ? appData.documents
        .slice(0, BLUEPRINT_LIMITS.docMaxCount)
        .map(d => clampStr(d?.name || 'Document', BLUEPRINT_LIMITS.docNameMax, 'Document'))
    : [];

  const subsidyPercent = Math.min(80, Math.max(50, Number(appData.subsidyPercent) || 70));
  const subsidyMonths = Math.min(12, Math.max(8, Math.round(Number(appData.subsidyMonths) || 12)));

  const payload = {
    applicationId,
    ownerId: user.uid,
    fullName: clampStr(appData.fullName, BLUEPRINT_LIMITS.fullNameMax, 'Applicant'),
    mobile: clampStr(appData.mobile, BLUEPRINT_LIMITS.mobileMax, '0000000000'),
    email: clampStr(appData.email || user.email, BLUEPRINT_LIMITS.emailMax, 'user@example.com'),
    address: clampStr(appData.address, BLUEPRINT_LIMITS.addressMax, 'Address'),
    state: clampStr(appData.state || 'Maharashtra', BLUEPRINT_LIMITS.stateMax, 'Maharashtra'),
    district: clampStr(appData.district || 'Pune', BLUEPRINT_LIMITS.districtMax, 'Pune'),
    pincode: clampStr(appData.pincode || '411001', BLUEPRINT_LIMITS.pincodeMax, '411001'),
    tvModel: clampStr(appData.tvModel, BLUEPRINT_LIMITS.tvModelMax, 'Sainex LED TV'),
    selectedItem: clampStr(appData.selectedItem || '', BLUEPRINT_LIMITS.selectedItemMax),
    subsidyPercent,
    subsidyMonths,
    monthlySubsidyAmount: Math.max(0, Math.min(1000000, Number(appData.monthlySubsidyAmount) || 0)),
    totalSubsidyAmount: Math.max(0, Math.min(5000000, Number(appData.totalSubsidyAmount) || 0)),
    exchangeIncluded: clampStr(appData.exchangeIncluded || 'No', BLUEPRINT_LIMITS.exchangeIncludedMax),
    referralCode: clampStr(appData.referralCode || '', BLUEPRINT_LIMITS.referralCodeMax),
    referredBy: clampStr(appData.referredBy || '', BLUEPRINT_LIMITS.referredByMax),
    documentNames,
    status: 'Submitted',
    adminRemarks: clampStr(appData.adminRemarks || '', BLUEPRINT_LIMITS.adminRemarksMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'applications', applicationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchMyFirestoreApplications(uid: string) {
  if (!uid || !ID_REGEX.test(uid)) return [];
  const path = 'applications';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEnquiryToFirestore(
  user: FirebaseUser | null,
  enquiry: {
    name: string;
    email: string;
    mobile?: string;
    enquiryType: 'Contact' | 'Feedback';
    message: string;
  }
): Promise<void> {
  if (!user?.uid || !user.emailVerified || !ID_REGEX.test(user.uid)) return;

  const enquiryId = `enq-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const docPath = `enquiries/${enquiryId}`;

  try {
    await setDoc(doc(db, 'enquiries', enquiryId), {
      ownerId: user.uid,
      name: clampStr(enquiry.name, BLUEPRINT_LIMITS.fullNameMax, 'Visitor'),
      email: clampStr(enquiry.email || user.email, BLUEPRINT_LIMITS.emailMax, 'user@example.com'),
      mobile: clampStr(enquiry.mobile || '', BLUEPRINT_LIMITS.mobileMax),
      enquiryType: enquiry.enquiryType,
      message: clampStr(enquiry.message, BLUEPRINT_LIMITS.enquiryMessageMax, 'Enquiry'),
      status: 'Unread',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}
