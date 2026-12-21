import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  DESIGNATED_ADMIN_EMAIL,
  type ContactInquiry,
  type DeviceCondition,
  type OrderItemRecord,
  type OrderRecord,
  type OrderStatus,
} from '../shared/types';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const AUTHORIZED_CLOUD_ADMIN_EMAILS = [
  DESIGNATED_ADMIN_EMAIL.toLowerCase(),
];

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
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
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration or network connection.');
    }
  }
}
void testConnection();

export function isVerifiedCloudAdminUser(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return AUTHORIZED_CLOUD_ADMIN_EMAILS.includes(user.email.trim().toLowerCase());
}

export function detectClientDeviceInfo(): {
  deviceType: string;
  devicePlatform: string;
  browserLanguage: string;
} {
  if (typeof navigator === 'undefined') {
    return {
      deviceType: 'Desktop',
      devicePlatform: 'Web Browser',
      browserLanguage: 'en',
    };
  }

  const ua = navigator.userAgent || '';
  const lower = ua.toLowerCase();
  const isTouchMac =
    /macintosh/.test(lower) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;

  let deviceType = 'Desktop';
  if (/ipad|tablet|playbook|silk/.test(lower) || isTouchMac) {
    deviceType = 'Tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone/.test(lower)) {
    deviceType = 'Mobile';
  }

  let os = 'Web Browser';
  if (/iphone/.test(lower)) os = 'iPhone (iOS)';
  else if (/ipad/.test(lower) || isTouchMac) os = 'iPad (iPadOS)';
  else if (/android/.test(lower)) os = 'Android';
  else if (/macintosh|mac os x/.test(lower)) os = 'macOS';
  else if (/windows/.test(lower)) os = 'Windows';
  else if (/linux/.test(lower)) os = 'Linux';

  let browser = '';
  if (/edg\//.test(lower)) browser = 'Edge';
  else if (/opr\/|opera/.test(lower)) browser = 'Opera';
  else if (/chrome\//.test(lower) && !/chromium/.test(lower)) browser = 'Chrome';
  else if (/safari\//.test(lower) && !/chrome\//.test(lower)) browser = 'Safari';
  else if (/firefox\//.test(lower)) browser = 'Firefox';

  const platformStr = browser ? `${os} · ${browser}` : os;
  const lang = (navigator.language || 'en').slice(0, 30);

  return {
    deviceType: deviceType.slice(0, 40),
    devicePlatform: platformStr.slice(0, 120),
    browserLanguage: lang,
  };
}

function clampStr(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const cleaned = (typeof val === 'string' ? val : '').trim();
  const resolved = cleaned || fallback;
  return resolved.slice(0, maxLen);
}

function formatFirestoreTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: unknown }).toDate === 'function') {
    return ((val as { toDate: () => Date }).toDate()).toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

export async function syncOrderToFirestore(order: OrderRecord): Promise<void> {
  const path = `orders/${order.id}`;
  const clientDevice = detectClientDeviceInfo();
  const itemCount = Math.max(
    1,
    Math.min(
      100,
      order.items.reduce((sum, item) => sum + Math.max(1, Math.floor(item.quantity)), 0) || 1,
    ),
  );
  const itemsSummary = clampStr(
    order.items
      .map(
        (i) =>
          `${i.productName} (${i.storage}, ${i.color}, ${i.condition}) x${i.quantity}`,
      )
      .join(' | '),
    600,
    'iPhone Order',
  );

  const payload = {
    id: order.id,
    orderNumber: clampStr(order.orderNumber, 40, order.id),
    customerName: clampStr(order.customerName, 120, 'Guest Buyer'),
    customerEmail: clampStr(order.customerEmail, 160, 'guest@example.com'),
    customerPhone: clampStr(order.customerPhone, 40, '0000000'),
    country: clampStr(order.country, 80, 'International'),
    stateRegion: clampStr(order.stateRegion, 100, 'Region'),
    deliveryAddress: clampStr(order.deliveryAddress, 300, 'Delivery address'),
    deliveryMethod: clampStr(order.deliveryMethod, 120, 'Standard Regional Courier'),
    orderNotes: clampStr(order.orderNotes, 500, ''),
    deviceType: clampStr(order.deviceType || clientDevice.deviceType, 40, 'Desktop'),
    devicePlatform: clampStr(order.devicePlatform || clientDevice.devicePlatform, 120, 'Web Browser'),
    browserLanguage: clampStr(order.browserLanguage || clientDevice.browserLanguage, 30, 'en'),
    baseCurrency: clampStr(order.baseCurrency, 10, 'NGN'),
    baseSubtotal: Number(order.baseSubtotal) || 0,
    baseTotal: Number(order.baseTotal) || 0,
    currency: clampStr(order.currency, 10, 'NGN'),
    exchangeRateUsed: Number(order.exchangeRateUsed) > 0 ? Number(order.exchangeRateUsed) : 1,
    totalDisplayAmount: Number(order.totalDisplayAmount) || 0,
    totalUsd: Number(order.totalUsd) || 0,
    itemsSummary,
    itemCount,
    status: 'pending' as const,
    paymentStatus: 'awaiting_gateway' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', order.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncInquiryToFirestore(params: {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  orderNumber: string;
  message: string;
  devicePlatform?: string;
  country?: string;
}): Promise<void> {
  const path = `inquiries/${params.id}`;
  const clientDevice = detectClientDeviceInfo();

  const payload = {
    id: params.id,
    name: clampStr(params.name, 100, 'Customer'),
    email: clampStr(params.email, 160, 'customer@example.com'),
    phone: clampStr(params.phone, 40, ''),
    subject: clampStr(params.subject, 140, 'General Enquiry'),
    orderNumber: clampStr(params.orderNumber, 40, ''),
    message: clampStr(params.message, 1500, ''),
    devicePlatform: clampStr(params.devicePlatform || clientDevice.devicePlatform, 120, 'Web Browser'),
    country: clampStr(params.country, 80, ''),
    status: 'new' as const,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'inquiries', params.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function parseItemsSummary(
  orderId: string,
  itemsSummary: string,
  baseCurrency: string,
  baseTotal: number,
  displayCurrency: string,
  totalDisplayAmount: number,
  totalUsd: number,
): OrderItemRecord[] {
  const parts = itemsSummary
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return [
      {
        id: `${orderId}-item-0`,
        orderId,
        productId: '',
        variantId: '',
        productName: 'iPhone Order',
        storage: 'Standard',
        color: 'Configured',
        condition: 'Brand New (Sealed)',
        quantity: 1,
        baseCurrency,
        baseUnitPrice: baseTotal,
        baseLineTotal: baseTotal,
        displayCurrency,
        displayUnitPrice: totalDisplayAmount,
        displayLineTotal: totalDisplayAmount,
        unitPriceUsd: totalUsd,
        lineTotalUsd: totalUsd,
      },
    ];
  }

  return parts.map((segment, index) => {
    const match = segment.match(/^(.+?)\s+\(([^,]+),\s*([^,]+),\s*([^)]+)\)\s*x(\d+)$/i);
    if (match) {
      const qty = Math.max(1, Number(match[5]) || 1);
      return {
        id: `${orderId}-item-${index}`,
        orderId,
        productId: '',
        variantId: '',
        productName: match[1].trim(),
        storage: match[2].trim(),
        color: match[3].trim(),
        condition: match[4].trim() as DeviceCondition,
        quantity: qty,
        baseCurrency,
        baseUnitPrice: index === 0 ? baseTotal / qty : 0,
        baseLineTotal: index === 0 ? baseTotal : 0,
        displayCurrency,
        displayUnitPrice: index === 0 ? totalDisplayAmount / qty : 0,
        displayLineTotal: index === 0 ? totalDisplayAmount : 0,
        unitPriceUsd: index === 0 ? totalUsd / qty : 0,
        lineTotalUsd: index === 0 ? totalUsd : 0,
      };
    }

    return {
      id: `${orderId}-item-${index}`,
      orderId,
      productId: '',
      variantId: '',
      productName: segment,
      storage: '—',
      color: '—',
      condition: 'Brand New (Sealed)',
      quantity: 1,
      baseCurrency,
      baseUnitPrice: index === 0 ? baseTotal : 0,
      baseLineTotal: index === 0 ? baseTotal : 0,
      displayCurrency,
      displayUnitPrice: index === 0 ? totalDisplayAmount : 0,
      displayLineTotal: index === 0 ? totalDisplayAmount : 0,
      unitPriceUsd: index === 0 ? totalUsd : 0,
      lineTotalUsd: index === 0 ? totalUsd : 0,
    };
  });
}

export function subscribeAdminOrders(
  onOrders: (orders: OrderRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: OrderRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const baseCurrency = String(d.baseCurrency || 'NGN');
        const baseSubtotal = Number(d.baseSubtotal) || 0;
        const baseTotal = Number(d.baseTotal) || 0;
        const currency = String(d.currency || baseCurrency);
        const totalDisplayAmount = Number(d.totalDisplayAmount) || 0;
        const totalUsd = Number(d.totalUsd) || 0;
        const createdAt = formatFirestoreTimestamp(d.createdAt);
        const updatedAt = formatFirestoreTimestamp(d.updatedAt);
        const id = String(d.id || docSnap.id);
        const status = (d.status || 'pending') as OrderStatus;
        const adminNote = String(d.adminNote || '');

        return {
          id,
          orderNumber: String(d.orderNumber || docSnap.id),
          customerName: String(d.customerName || 'Guest Buyer'),
          customerEmail: String(d.customerEmail || ''),
          customerPhone: String(d.customerPhone || ''),
          country: String(d.country || 'International'),
          stateRegion: String(d.stateRegion || ''),
          deliveryAddress: String(d.deliveryAddress || ''),
          deliveryMethod: String(d.deliveryMethod || ''),
          orderNotes: String(d.orderNotes || ''),
          baseCurrency,
          baseSubtotal,
          baseShipping: 0,
          baseTotal,
          currency,
          exchangeRateUsed: Number(d.exchangeRateUsed) || 1,
          subtotalDisplayAmount: totalDisplayAmount,
          shippingDisplayAmount: 0,
          totalDisplayAmount,
          subtotalUsd: totalUsd,
          shippingUsd: 0,
          totalUsd,
          status,
          paymentStatus:
            d.paymentStatus === 'instructions_pending'
              ? 'instructions_pending'
              : 'awaiting_gateway',
          deviceType: String(d.deviceType || ''),
          devicePlatform: String(d.devicePlatform || ''),
          browserLanguage: String(d.browserLanguage || ''),
          source: 'cloud',
          createdAt,
          updatedAt,
          items: parseItemsSummary(
            id,
            String(d.itemsSummary || ''),
            baseCurrency,
            baseTotal,
            currency,
            totalDisplayAmount,
            totalUsd,
          ),
          history: [
            {
              id: `${id}-cloud-hist`,
              orderId: id,
              previousStatus: null,
              newStatus: status,
              note:
                adminNote ||
                'Synced globally via cloud checkout so any country/device is visible.',
              changedBy: 'cloud-sync',
              createdAt: updatedAt,
            },
          ],
        };
      });
      onOrders(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export function subscribeAdminInquiries(
  onInquiries: (inquiries: ContactInquiry[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'inquiries'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ContactInquiry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          name: String(d.name || ''),
          email: String(d.email || ''),
          phone: String(d.phone || ''),
          subject: String(d.subject || ''),
          orderNumber: String(d.orderNumber || ''),
          message: String(d.message || ''),
          devicePlatform: String(d.devicePlatform || ''),
          country: String(d.country || ''),
          status: d.status === 'reviewed' ? 'reviewed' : 'new',
          createdAt: formatFirestoreTimestamp(d.createdAt),
        };
      });
      onInquiries(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'inquiries');
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export async function updateFirestoreOrderStatus(
  orderId: string,
  status: OrderStatus,
  adminNote: string,
): Promise<void> {
  const path = `orders/${orderId}`;
  const paymentStatus = status === 'approved' ? 'instructions_pending' : 'awaiting_gateway';
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      paymentStatus,
      adminNote: clampStr(adminNote, 400, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFirestoreInquiryStatus(
  inquiryId: string,
  status: 'new' | 'reviewed',
): Promise<void> {
  const path = `inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeFirebaseAdminAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function signInAdminWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    login_hint: DESIGNATED_ADMIN_EMAIL,
    prompt: 'select_account',
  });
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function signInAdminWithFirebaseEmail(
  email: string,
  password: string,
): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function registerAdminWithFirebaseEmail(
  email: string,
  password: string,
): Promise<User> {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (credential.user && !credential.user.emailVerified) {
    await sendEmailVerification(credential.user).catch(() => {});
  }
  return credential.user;
}

export async function sendAdminPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function getFirebaseIdToken(forceRefresh = true): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken(forceRefresh);
}

export async function signOutFirebaseAdmin(): Promise<void> {
  await signOut(auth);
}
