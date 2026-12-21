import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CreditCard,
  Edit3,
  Globe,
  History,
  KeyRound,
  LogOut,
  Mail,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  Shield,
  ShoppingCart,
  Smartphone,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DESIGNATED_ADMIN_EMAIL,
  OFFICIAL_CONTACT_EMAIL,
  OFFICIAL_CONTACT_PHONE,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TRANSITIONS,
  SUPPORTED_COUNTRIES,
  WORLD_CURRENCIES,
  type AdminAuditLog,
  type AdminStats,
  type AdminUser,
  type ContactInquiry,
  type DeviceCondition,
  type FxProviderId,
  type HardwareProfile,
  type NotificationResult,
  type OrderRecord,
  type OrderStatus,
  type PaymentProviderId,
  type Product,
  type ProductVariant,
  type SiteSettings,
} from '../../shared/types';
import { formatCurrency, getVariantDisplayPrice } from '../utils/currency';
import {
  getFirebaseIdToken,
  isVerifiedCloudAdminUser,
  sendAdminPasswordReset,
  signInAdminWithFirebaseEmail,
  signInAdminWithGoogle,
  signOutFirebaseAdmin,
  subscribeAdminInquiries,
  subscribeAdminOrders,
  subscribeFirebaseAdminAuth,
  updateFirestoreInquiryStatus,
  updateFirestoreOrderStatus,
} from '../firebase';

interface AdminPortalViewProps {
  onCatalogUpdated: () => void;
  onSettingsUpdated: (settings: SiteSettings) => void;
  onBackToStore: () => void;
}

type AdminTab = 'overview' | 'orders' | 'catalog' | 'settings';

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'approved',
  'rejected',
  'processing',
  'shipped',
  'delivered',
];

const HARDWARE_PROFILE_OPTIONS: Array<{ value: HardwareProfile; label: string }> = [
  { value: '18-pro', label: 'iPhone 18 Pro / Pro Max (Plateau Triple)' },
  { value: 'duo-fold', label: 'iPhone Duo (Foldable)' },
  { value: '17-pro', label: 'iPhone 17 Pro / Pro Max' },
  { value: 'air-slim', label: 'iPhone Air (Ultra-Thin Single)' },
  { value: '17-pill', label: 'iPhone 17 (Vertical Pill)' },
  { value: '17e-single', label: 'iPhone 17e (Single Lens)' },
  { value: '16-pro', label: 'iPhone 16 Pro / Pro Max' },
  { value: '16-pill', label: 'iPhone 16 / 16 Plus' },
  { value: '16e-single', label: 'iPhone 16e' },
  { value: '15-pro', label: 'iPhone 15 Pro / Pro Max' },
  { value: '15-diag', label: 'iPhone 15 / 15 Plus' },
  { value: '14-pro', label: 'iPhone 14 Pro / Pro Max' },
  { value: '14-diag', label: 'iPhone 14 / 14 Plus' },
  { value: '13-pro', label: 'iPhone 13 Pro / Pro Max' },
  { value: '13-diag', label: 'iPhone 13 / 13 mini' },
  { value: '12-pro', label: 'iPhone 12 Pro / Pro Max' },
  { value: '12-dual', label: 'iPhone 12 / 12 mini' },
  { value: '11-pro', label: 'iPhone 11 Pro / Pro Max' },
  { value: '11-dual', label: 'iPhone 11' },
  { value: 'se-home', label: 'iPhone SE (Home Button)' },
  { value: 'xs-pill', label: 'iPhone XS / XS Max' },
  { value: 'xr-single', label: 'iPhone XR' },
];

const FX_PREVIEW_CODES = ['NGN', 'USD', 'IDR', 'GBP', 'EUR', 'GHS', 'ZAR', 'CAD', 'INR', 'KES'];

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  onCatalogUpdated,
  onSettingsUpdated,
  onBackToStore,
}) => {
  // Auth state stored strictly in React memory (never localStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudOrders, setCloudOrders] = useState<OrderRecord[]>([]);
  const [cloudInquiries, setCloudInquiries] = useState<ContactInquiry[]>([]);
  const [cloudSyncError, setCloudSyncError] = useState('');
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [claimed, setClaimed] = useState(true);
  const [adminEmailHint, setAdminEmailHint] = useState<string>(DESIGNATED_ADMIN_EMAIL);

  // Login / Claim form state
  const [emailInput, setEmailInput] = useState(DESIGNATED_ADMIN_EMAIL);
  const [fullNameInput, setFullNameInput] = useState('Store Administrator');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Change password form state
  const [currentPwInput, setCurrentPwInput] = useState('');
  const [newPwInput, setNewPwInput] = useState('');
  const [confirmNewPwInput, setConfirmNewPwInput] = useState('');
  const [pwChanging, setPwChanging] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [settingsForm, setSettingsForm] = useState<SiteSettings | null>(null);
  const [manualNgnRate, setManualNgnRate] = useState('1400');
  const [manualIdrRate, setManualIdrRate] = useState('18430');
  const [refreshingFx, setRefreshingFx] = useState(false);
  const [dashboardNotice, setDashboardNotice] = useState('');
  const [dashboardError, setDashboardError] = useState('');
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [confirmRejectOrderId, setConfirmRejectOrderId] = useState<string | null>(null);
  const [selectedPaymentProvider, setSelectedPaymentProvider] = useState<PaymentProviderId>('none');

  // Orders filter
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [statusNoteMap, setStatusNoteMap] = useState<Record<string, string>>({});

  // Catalog management
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);
  const [confirmDeleteVariantId, setConfirmDeleteVariantId] = useState<string | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProdForm, setEditProdForm] = useState<{
    name: string;
    series: string;
    releaseYear: string;
    chip: string;
    displaySize: string;
    cameraSummary: string;
    description: string;
    hardwareProfile: HardwareProfile;
    isFeatured: boolean;
  } | null>(null);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editVarForm, setEditVarForm] = useState<{
    storage: string;
    color: string;
    colorHex: string;
    condition: DeviceCondition;
    basePrice: string;
    priceNgnOverride: string;
    priceIdrOverride: string;
    stockQty: string;
    isAvailable: boolean;
  } | null>(null);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdSeries, setNewProdSeries] = useState('iPhone 18 Series');
  const [newProdYear, setNewProdYear] = useState('2026');
  const [newProdChip, setNewProdChip] = useState('');
  const [newProdDisplay, setNewProdDisplay] = useState('');
  const [newProdCamera, setNewProdCamera] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdProfile, setNewProdProfile] = useState<HardwareProfile>('18-pro');
  const [newProdStorage, setNewProdStorage] = useState('256GB');
  const [newProdColor, setNewProdColor] = useState('Silver');
  const [newProdColorHex, setNewProdColorHex] = useState('#D8DADF');
  const [newProdCondition, setNewProdCondition] =
    useState<DeviceCondition>('Brand New (Sealed)');
  const [newProdBasePrice, setNewProdBasePrice] = useState('1750000');
  const [newProdStockQty, setNewProdStockQty] = useState('5');

  // New variant inline form
  const [newVarStorage, setNewVarStorage] = useState('512GB');
  const [newVarColor, setNewVarColor] = useState('Black');
  const [newVarColorHex, setNewVarColorHex] = useState('#1C1D20');
  const [newVarCondition, setNewVarCondition] =
    useState<DeviceCondition>('Brand New (Sealed)');
  const [newVarBasePrice, setNewVarBasePrice] = useState('1950000');
  const [newVarStockQty, setNewVarStockQty] = useState('5');

  const isCloudAdmin = isVerifiedCloudAdminUser(firebaseUser);
  const hasServerSession = Boolean(adminUser && authToken);
  const hasAnyDashboardAccess = hasServerSession || isCloudAdmin;
  const storeBaseCurrency = settingsForm?.baseCurrency || stats?.baseCurrency || 'NGN';

  useEffect(() => {
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((data) => {
        setClaimed(Boolean(data.claimed));
        const configured =
          data.designatedAdminEmail || data.adminEmailConfigured || DESIGNATED_ADMIN_EMAIL;
        setAdminEmailHint(configured);
        setEmailInput(configured);
      })
      .catch(() => {})
      .finally(() => setAuthStatusLoading(false));
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeFirebaseAdminAuth((user) => {
      setFirebaseUser(user);
      if (user && !isVerifiedCloudAdminUser(user)) {
        setCloudSyncError(
          `Signed in Google account (${user.email || 'unknown'}) is not an authorized store admin. Please sign in with ${DESIGNATED_ADMIN_EMAIL}.`,
        );
      } else {
        setCloudSyncError('');
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isCloudAdmin) {
      setCloudOrders([]);
      setCloudInquiries([]);
      return;
    }

    const unsubOrders = subscribeAdminOrders(
      (list) => {
        setCloudOrders(list);
        setCloudSyncError('');
      },
      (err) => {
        setCloudSyncError(err.message || 'Unable to sync global orders from cloud.');
      },
    );

    const unsubInquiries = subscribeAdminInquiries(
      (list) => {
        setCloudInquiries(list);
      },
      () => {},
    );

    return () => {
      unsubOrders();
      unsubInquiries();
    };
  }, [isCloudAdmin]);

  const authFetch = async (url: string, options: RequestInit = {}) => {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (res.status === 401) {
      setAuthToken('');
      setAdminUser(null);
    }
    return res;
  };

  const loadDashboardData = async (tokenOverride?: string) => {
    const tok = tokenOverride ?? authToken;
    if (!tok) return;
    const headers = { Authorization: `Bearer ${tok}` };
    const [dashRes, ordersRes, prodRes] = await Promise.all([
      fetch('/api/admin/dashboard', { headers }),
      fetch('/api/admin/orders', { headers }),
      fetch('/api/admin/products', { headers }),
    ]);

    if (dashRes.ok) {
      const d = await dashRes.json();
      setStats(d.stats);
      setSettingsForm(d.settings);
      setSelectedPaymentProvider(d.settings?.paymentConfig?.provider || 'none');
      setInquiries(d.inquiries || []);
      setAuditLogs(d.auditLogs || []);
      const usdRates = d.settings?.exchangeRates?.usdRates || {};
      if (usdRates.NGN) setManualNgnRate(String(usdRates.NGN));
      if (usdRates.IDR) setManualIdrRate(String(usdRates.IDR));
    }
    if (ordersRes.ok) {
      const o = await ordersRes.json();
      setOrders(o.orders || []);
    }
    if (prodRes.ok) {
      const p = await prodRes.json();
      setProducts(p.products || []);
    }
  };

  const flashNotice = (msg: string) => {
    setDashboardError('');
    setDashboardNotice(msg);
    window.setTimeout(() => setDashboardNotice(''), 4500);
  };

  const flashError = (msg: string) => {
    setDashboardNotice('');
    setDashboardError(msg);
    window.setTimeout(() => setDashboardError(''), 6000);
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    if (passwordInput.trim().length < 10) {
      setAuthError('Administrator password must contain at least 10 non-whitespace characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput,
          fullName: fullNameInput,
          password: passwordInput,
          confirmPassword: confirmPasswordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Unable to claim administrator credentials.');
        return;
      }
      setAuthToken(data.token);
      setAdminUser(data.admin);
      setClaimed(true);
      setPasswordInput('');
      setConfirmPasswordInput('');
      await loadDashboardData(data.token);
    } catch {
      setAuthError('Network error during setup.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput, password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Also try Firebase Email/Password if server says invalid/unconfigured
        try {
          const fbUser = await signInAdminWithFirebaseEmail(emailInput, passwordInput);
          if (isVerifiedCloudAdminUser(fbUser)) {
            setPasswordInput('');
            return;
          }
        } catch {
          // Ignore and show primary server error
        }
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setAuthToken(data.token);
      setAdminUser(data.admin);
      setPasswordInput('');
      await loadDashboardData(data.token);
    } catch {
      setAuthError('Network error during sign-in.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleGoogleCloudSignIn = async () => {
    setAuthError('');
    setAuthNotice('');
    setAuthSubmitting(true);
    try {
      const user = await signInAdminWithGoogle();
      if (!isVerifiedCloudAdminUser(user)) {
        await signOutFirebaseAdmin().catch(() => {});
        setAuthError(
          `Access denied for ${user.email || 'this account'}. Only ${DESIGNATED_ADMIN_EMAIL} is authorized to access the admin dashboard.`,
        );
        return;
      }

      // Exchange verified Firebase Google ID token for a real server admin session
      const idToken = await getFirebaseIdToken(true);
      if (idToken) {
        const res = await fetch('/api/admin/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          await signOutFirebaseAdmin().catch(() => {});
          setAuthError(
            data.error ||
              `Server rejected Google Sign-In. Please sign in with ${DESIGNATED_ADMIN_EMAIL}.`,
          );
          return;
        }
        setAuthToken(data.token);
        setAdminUser(data.admin);
        await loadDashboardData(data.token);
        flashNotice(`Google administrator sign-in verified for ${data.admin.email}.`);
      } else {
        setAuthError('Could not retrieve a verified Google ID token. Please try again.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Could not complete Google Sign-In. Please allow popups and try again.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleFirebasePasswordReset = async () => {
    setAuthError('');
    setAuthNotice('');
    try {
      await sendAdminPasswordReset(emailInput || DESIGNATED_ADMIN_EMAIL);
      setAuthNotice(`Password reset link sent to ${emailInput || DESIGNATED_ADMIN_EMAIL} (if registered with Firebase Email auth).`);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Firebase Email/Password sign-in is not yet enabled in Firebase Console. Use your Store Password above or Sign In with Google.',
        );
      } else {
        setAuthError('Unable to send reset email right now. Use your Store Password or Google Sign-In.');
      }
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      await authFetch('/api/admin/auth/logout', { method: 'POST' }).catch(() => {});
    }
    await signOutFirebaseAdmin().catch(() => {});
    setAuthToken('');
    setAdminUser(null);
    setCloudOrders([]);
    setCloudInquiries([]);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (!hasServerSession) {
      setPwFeedback({
        type: 'error',
        text: 'Sign in with your Store Password first to update server credentials.',
      });
      return;
    }
    if (newPwInput.trim().length < 10) {
      setPwFeedback({
        type: 'error',
        text: 'New password must contain at least 10 non-whitespace characters.',
      });
      return;
    }
    if (newPwInput !== confirmNewPwInput) {
      setPwFeedback({
        type: 'error',
        text: 'New passwords do not match.',
      });
      return;
    }
    setPwChanging(true);
    try {
      const res = await authFetch('/api/admin/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPwInput,
          newPassword: newPwInput,
          confirmPassword: confirmNewPwInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Could not update password.';
        setPwFeedback({ type: 'error', text: msg });
        flashNotice(msg);
        return;
      }
      setCurrentPwInput('');
      setNewPwInput('');
      setConfirmNewPwInput('');
      setPwFeedback({
        type: 'success',
        text: 'Administrator password updated and active session secured.',
      });
      flashNotice('Administrator password updated successfully.');
    } catch {
      setPwFeedback({ type: 'error', text: 'Network error while updating password.' });
    } finally {
      setPwChanging(false);
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    const note = statusNoteMap[orderId] || '';
    setBusyOrderId(orderId);
    let updatedAny = false;
    let notification: NotificationResult | null = null;

    try {
      if (hasServerSession) {
        const res = await authFetch(`/api/admin/orders/${orderId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status, note }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          flashError(data.error || 'Unable to update order status.');
          return;
        }
        setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
        notification = data.notification || null;
        updatedAny = true;
        setConfirmRejectOrderId(null);
        await loadDashboardData();
        onCatalogUpdated();
      }

      if (isCloudAdmin) {
        try {
          await updateFirestoreOrderStatus(orderId, status, note);
          updatedAny = true;
        } catch {
          // Document may exist only on local server if placed offline
        }
      }

      if (updatedAny) {
        const label = ORDER_STATUS_LABELS[status] || status;
        if (notification && notification.sent) {
          flashNotice(`Order updated to ${label}. Status email sent to ${notification.recipient}.`);
        } else if (notification && !notification.configured) {
          flashNotice(
            `Order updated to ${label}. Note: customer email was NOT sent (SMTP email is not configured on the server).`,
          );
        } else if (notification && !notification.sent) {
          flashNotice(`Order updated to ${label}. Email send failed: ${notification.reason || 'unknown error'}.`);
        } else {
          flashNotice(`Order updated to ${label}.`);
        }
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleUpdateVariant = async (
    variantId: string,
    payload: {
      storage?: string;
      color?: string;
      colorHex?: string;
      condition?: DeviceCondition;
      basePrice?: number;
      priceNgnOverride?: number | null;
      priceIdrOverride?: number | null;
      stockQty?: number;
      isAvailable?: boolean;
    },
  ): Promise<boolean> => {
    const res = await authFetch(`/api/admin/variants/${variantId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not update variant.');
      return false;
    }
    setProducts((prev) => prev.map((p) => (p.id === data.product.id ? data.product : p)));
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice('Variant saved and updated on storefront.');
    return true;
  };

  const startEditVariant = (v: ProductVariant) => {
    setEditingVariantId(v.id);
    setEditVarForm({
      storage: v.storage,
      color: v.color,
      colorHex: v.colorHex,
      condition: v.condition,
      basePrice: String(v.basePrice),
      priceNgnOverride: v.priceNgnOverride != null ? String(v.priceNgnOverride) : '',
      priceIdrOverride: v.priceIdrOverride != null ? String(v.priceIdrOverride) : '',
      stockQty: String(v.stockQty),
      isAvailable: v.isAvailable,
    });
  };

  const handleSaveVariantEdit = async (variantId: string) => {
    if (!editVarForm) return;
    const basePrice = Number(editVarForm.basePrice);
    const stockQty = Math.floor(Number(editVarForm.stockQty));
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      flashError(`Enter a valid non-negative base price (${storeBaseCurrency}).`);
      return;
    }
    if (!Number.isFinite(stockQty) || stockQty < 0) {
      flashError('Stock quantity must be zero or a positive integer.');
      return;
    }
    const ok = await handleUpdateVariant(variantId, {
      storage: editVarForm.storage.trim(),
      color: editVarForm.color.trim(),
      colorHex: editVarForm.colorHex.trim() || '#D8DADF',
      condition: editVarForm.condition,
      basePrice,
      priceNgnOverride:
        editVarForm.priceNgnOverride.trim() === '' ? null : Number(editVarForm.priceNgnOverride),
      priceIdrOverride:
        editVarForm.priceIdrOverride.trim() === '' ? null : Number(editVarForm.priceIdrOverride),
      stockQty,
      isAvailable: stockQty > 0 ? editVarForm.isAvailable : false,
    });
    if (ok) {
      setEditingVariantId(null);
      setEditVarForm(null);
    }
  };

  const handleAddVariant = async (productId: string) => {
    const res = await authFetch(`/api/admin/products/${productId}/variants`, {
      method: 'POST',
      body: JSON.stringify({
        storage: newVarStorage,
        color: newVarColor,
        colorHex: newVarColorHex,
        condition: newVarCondition,
        basePrice: Number(newVarBasePrice),
        stockQty: Number(newVarStockQty),
        isAvailable: Number(newVarStockQty) > 0,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not add variant.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === productId ? data.product : p)));
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice('New variant added.');
  };

  const handleDeleteVariant = async (variantId: string) => {
    const res = await authFetch(`/api/admin/variants/${variantId}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not remove variant.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === data.product.id ? data.product : p)));
    setConfirmDeleteVariantId(null);
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice('Variant removed.');
  };

  const handleUploadProductImage = async (productId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const uploadRes = await authFetch('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      if (!uploadRes.ok) {
        const errData = await uploadRes.json().catch(() => ({}));
        flashError(errData.error || 'Image upload failed.');
        return;
      }
      const { imageUrl } = await uploadRes.json();
      const prodRes = await authFetch(`/api/admin/products/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ imageUrl }),
      });
      const data = await prodRes.json().catch(() => ({}));
      if (!prodRes.ok) {
        flashError(data.error || 'Could not attach uploaded image.');
        return;
      }
      setProducts((prev) => prev.map((p) => (p.id === productId ? data.product : p)));
      await loadDashboardData();
      onCatalogUpdated();
      flashNotice('Primary product image uploaded.');
    };
    reader.readAsDataURL(file);
  };

  const handleUploadGalleryImage = async (productId: string, file: File, label = 'Custom Angle') => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const uploadRes = await authFetch('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      if (!uploadRes.ok) {
        const errData = await uploadRes.json().catch(() => ({}));
        flashError(errData.error || 'Image upload failed.');
        return;
      }
      const { imageUrl } = await uploadRes.json();
      const galRes = await authFetch(`/api/admin/products/${productId}/images`, {
        method: 'POST',
        body: JSON.stringify({ url: imageUrl, label, viewType: 'press' }),
      });
      const data = await galRes.json().catch(() => ({}));
      if (!galRes.ok) {
        flashError(data.error || 'Could not save gallery image.');
        return;
      }
      setProducts((prev) => prev.map((p) => (p.id === productId ? data.product : p)));
      await loadDashboardData();
      onCatalogUpdated();
      flashNotice('Gallery photo added.');
    };
    reader.readAsDataURL(file);
  };

  const handleSetPrimaryGalleryImage = async (productId: string, imageId: string) => {
    const res = await authFetch(`/api/admin/products/${productId}/images/${imageId}/primary`, {
      method: 'POST',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not set primary photo.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === productId ? data.product : p)));
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice('Primary product photo updated.');
  };

  const handleDeleteGalleryImage = async (imageId: string) => {
    const res = await authFetch(`/api/admin/images/${imageId}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not remove gallery photo.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === data.product.id ? data.product : p)));
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice('Gallery photo removed.');
  };

  const handleProductToggle = async (
    product: Product,
    patch: { isFeatured?: boolean; isActive?: boolean; imageUrl?: string | null },
  ) => {
    const res = await authFetch(`/api/admin/products/${product.id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not update product.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === product.id ? data.product : p)));
    await loadDashboardData();
    onCatalogUpdated();
    if (patch.isActive === false) {
      flashNotice(`${product.name} archived and hidden from storefront.`);
    } else if (patch.isActive === true) {
      flashNotice(`${product.name} restored and visible on storefront.`);
    } else {
      flashNotice(`${product.name} updated.`);
    }
  };

  const startEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setEditProdForm({
      name: product.name,
      series: product.series,
      releaseYear: String(product.releaseYear),
      chip: product.chip,
      displaySize: product.displaySize,
      cameraSummary: product.cameraSummary,
      description: product.description,
      hardwareProfile: product.hardwareProfile,
      isFeatured: product.isFeatured,
    });
  };

  const handleSaveProductEdit = async (e: React.FormEvent, productId: string) => {
    e.preventDefault();
    if (!editProdForm) return;
    const res = await authFetch(`/api/admin/products/${productId}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: editProdForm.name.trim(),
        series: editProdForm.series.trim(),
        releaseYear: Number(editProdForm.releaseYear),
        chip: editProdForm.chip.trim(),
        displaySize: editProdForm.displaySize.trim(),
        cameraSummary: editProdForm.cameraSummary.trim(),
        description: editProdForm.description.trim(),
        hardwareProfile: editProdForm.hardwareProfile,
        isFeatured: editProdForm.isFeatured,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not update product details.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === productId ? data.product : p)));
    setEditingProductId(null);
    setEditProdForm(null);
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice(`${data.product.name} details updated.`);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name: newProdName,
        series: newProdSeries,
        releaseYear: Number(newProdYear),
        chip: newProdChip,
        displaySize: newProdDisplay,
        cameraSummary: newProdCamera,
        description: newProdDesc,
        hardwareProfile: newProdProfile,
        isFeatured: true,
        isActive: true,
        initialStorage: newProdStorage,
        initialColor: newProdColor,
        initialColorHex: newProdColorHex,
        initialCondition: newProdCondition,
        initialBasePrice: Number(newProdBasePrice),
        initialStockQty: Number(newProdStockQty),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not add iPhone model.');
      return;
    }
    setProducts((prev) => [data.product, ...prev]);
    setShowAddProduct(false);
    setNewProdName('');
    setNewProdChip('');
    setNewProdDisplay('');
    setNewProdCamera('');
    setNewProdDesc('');
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice(`${data.product.name} added to catalogue.`);
  };

  const handleDeleteProduct = async (productId: string) => {
    const res = await authFetch(`/api/admin/products/${productId}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not remove product.');
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setConfirmDeleteProductId(null);
    await loadDashboardData();
    onCatalogUpdated();
    flashNotice('Product permanently deleted from catalogue.');
  };

  const handleRefreshFxNow = async () => {
    setRefreshingFx(true);
    try {
      const res = await authFetch('/api/admin/fx/refresh', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setSettingsForm(data.settings);
        onSettingsUpdated(data.settings);
        flashNotice(`Live exchange rates refreshed via ${data.settings.exchangeRates.provider}.`);
      } else {
        flashNotice('Could not refresh live rates right now.');
      }
    } finally {
      setRefreshingFx(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    const res = await authFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        baseCurrency: settingsForm.baseCurrency,
        fxProvider: settingsForm.fxProvider,
        fxUpdateFrequencyMinutes: Number(settingsForm.fxUpdateFrequencyMinutes),
        supportedCurrencies: settingsForm.supportedCurrencies,
        supportEmail: settingsForm.supportEmail || OFFICIAL_CONTACT_EMAIL,
        supportPhone: settingsForm.supportPhone || OFFICIAL_CONTACT_PHONE,
        businessAddress: settingsForm.businessAddress,
        shippingNotice: settingsForm.shippingNotice,
        paymentNotice: settingsForm.paymentNotice,
        shippingConfigured: settingsForm.shippingConfigured,
        enabledCountries: settingsForm.enabledCountries,
        allowAutoFx: settingsForm.fxProvider !== 'manual',
        manualNgnRate: Number(manualNgnRate),
        manualIdrRate: Number(manualIdrRate),
        paymentProvider: selectedPaymentProvider,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      flashError(data.error || 'Could not save website settings.');
      return;
    }
    setSettingsForm(data.settings);
    setSelectedPaymentProvider(data.settings?.paymentConfig?.provider || 'none');
    onSettingsUpdated(data.settings);
    if (Array.isArray(data.products)) {
      setProducts(data.products);
    }
    onCatalogUpdated();
    await loadDashboardData();
    flashNotice('Website, currency, payment preference & FX settings saved.');
  };

  const handleMarkInquiryReviewed = async (id: string) => {
    if (hasServerSession) {
      const res = await authFetch(`/api/admin/inquiries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'reviewed' }),
      });
      if (res.ok) {
        setInquiries((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'reviewed' } : i)));
        await loadDashboardData();
      }
    }
    if (isCloudAdmin) {
      await updateFirestoreInquiryStatus(id, 'reviewed').catch(() => {});
    }
  };

  const mergedOrders = useMemo(() => {
    const byNumber = new Map<string, OrderRecord>();
    for (const o of orders) {
      byNumber.set(o.orderNumber, { ...o, source: 'server' });
    }
    for (const c of cloudOrders) {
      const existing = byNumber.get(c.orderNumber);
      if (existing) {
        byNumber.set(c.orderNumber, {
          ...existing,
          deviceType: existing.deviceType || c.deviceType,
          devicePlatform: existing.devicePlatform || c.devicePlatform,
          browserLanguage: existing.browserLanguage || c.browserLanguage,
          source: 'synced',
        });
      } else {
        byNumber.set(c.orderNumber, { ...c, source: 'cloud' });
      }
    }
    return Array.from(byNumber.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [orders, cloudOrders]);

  const mergedInquiries = useMemo(() => {
    const byId = new Map<string, ContactInquiry>();
    for (const inq of inquiries) {
      byId.set(inq.id, inq);
    }
    for (const c of cloudInquiries) {
      if (!byId.has(c.id)) {
        byId.set(c.id, c);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [inquiries, cloudInquiries]);

  const buyerPortfolio = useMemo(() => {
    const map = new Map<
      string,
      {
        email: string;
        name: string;
        phone: string;
        country: string;
        stateRegion: string;
        deviceType: string;
        devicePlatform: string;
        orderCount: number;
        totalBaseSpent: number;
        baseCurrency: string;
        latestOrderNumber: string;
        latestStatus: OrderStatus;
        lastOrderAt: string;
      }
    >();

    for (const o of mergedOrders) {
      const key = o.customerEmail.trim().toLowerCase() || o.customerPhone;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          email: o.customerEmail,
          name: o.customerName,
          phone: o.customerPhone,
          country: o.country,
          stateRegion: o.stateRegion,
          deviceType: o.deviceType || 'Web',
          devicePlatform: o.devicePlatform || 'Browser',
          orderCount: 1,
          totalBaseSpent: o.status !== 'rejected' ? o.baseTotal : 0,
          baseCurrency: o.baseCurrency || storeBaseCurrency,
          latestOrderNumber: o.orderNumber,
          latestStatus: o.status,
          lastOrderAt: o.createdAt,
        });
      } else {
        prev.orderCount += 1;
        if (o.status !== 'rejected') {
          prev.totalBaseSpent += o.baseTotal;
        }
        if (new Date(o.createdAt).getTime() > new Date(prev.lastOrderAt).getTime()) {
          prev.lastOrderAt = o.createdAt;
          prev.latestOrderNumber = o.orderNumber;
          prev.latestStatus = o.status;
          prev.country = o.country;
          prev.stateRegion = o.stateRegion;
          prev.deviceType = o.deviceType || prev.deviceType;
          prev.devicePlatform = o.devicePlatform || prev.devicePlatform;
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.lastOrderAt).getTime() - new Date(a.lastOrderAt).getTime(),
    );
  }, [mergedOrders, storeBaseCurrency]);

  const effectiveStats = useMemo<AdminStats>(() => {
    const totalOrders = mergedOrders.length;
    const pendingOrders = mergedOrders.filter((o) => o.status === 'pending').length;
    const approvedOrders = mergedOrders.filter((o) => o.status === 'approved').length;
    const processingOrders = mergedOrders.filter((o) => o.status === 'processing').length;
    const shippedOrders = mergedOrders.filter((o) => o.status === 'shipped').length;
    const deliveredOrders = mergedOrders.filter((o) => o.status === 'delivered').length;
    const shippedOrDelivered = shippedOrders + deliveredOrders;
    const rejectedOrders = mergedOrders.filter((o) => o.status === 'rejected').length;
    const grossOrderValueBase = mergedOrders
      .filter((o) => o.status !== 'rejected')
      .reduce((sum, o) => sum + (Number(o.baseTotal) || 0), 0);
    const completedSalesBase = mergedOrders
      .filter((o) => o.status === 'delivered')
      .reduce((sum, o) => sum + (Number(o.baseTotal) || 0), 0);
    const amountReceivedBase = mergedOrders
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((sum, o) => sum + (Number(o.amountPaidBase) || 0), 0);
    const unreadInquiries = mergedInquiries.filter((i) => i.status === 'new').length;
    const activeProductsList = products.filter((p) => p.isActive);
    const archivedProductsList = products.filter((p) => !p.isActive);
    const availableProductsCount = activeProductsList.filter((p) =>
      p.variants.some((v) => v.isAvailable && v.stockQty > 0),
    ).length;

    return {
      totalOrders,
      pendingOrders,
      approvedOrders,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      shippedOrDelivered,
      rejectedOrders,
      grossOrderValueBase,
      completedSalesBase,
      amountReceivedBase,
      totalRevenueBase: grossOrderValueBase,
      baseCurrency: storeBaseCurrency,
      activeProducts: stats?.activeProducts ?? activeProductsList.length,
      availableProducts: stats?.availableProducts ?? availableProductsCount,
      outOfStockProducts:
        stats?.outOfStockProducts ?? Math.max(0, activeProductsList.length - availableProductsCount),
      archivedProducts: stats?.archivedProducts ?? archivedProductsList.length,
      outOfStockVariants: stats?.outOfStockVariants ?? 0,
      unreadInquiries,
    };
  }, [mergedOrders, mergedInquiries, stats, products, storeBaseCurrency]);

  const filteredProducts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (catalogFilter === 'active' && !p.isActive) return false;
      if (catalogFilter === 'archived' && p.isActive) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.series.toLowerCase().includes(q) ||
        p.chip.toLowerCase().includes(q)
      );
    });
  }, [products, catalogFilter, catalogSearch]);

  const uniqueCountryCount = useMemo(() => {
    return new Set(mergedOrders.map((o) => o.country.trim()).filter(Boolean)).size;
  }, [mergedOrders]);

  const filteredOrders = mergedOrders.filter((o) => {
    if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerEmail.toLowerCase().includes(q) ||
      o.customerPhone.toLowerCase().includes(q) ||
      o.country.toLowerCase().includes(q) ||
      (o.devicePlatform || '').toLowerCase().includes(q)
    );
  });

  // ================= ADMIN AUTH GATE (ONLY LOGIN SYSTEM ON SITE) =================
  if (!hasAnyDashboardAccess) {
    return (
      <section className="bg-zinc-50 dark:bg-zinc-950 py-14 min-h-[75vh] flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <Shield className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
              <span>Admin Access Only</span>
            </div>
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
            >
              Back to Store
            </button>
          </div>

          {authStatusLoading ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400 py-8 text-center">Checking server auth status...</p>
          ) : !claimed ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div className="space-y-1">
                <h1 className="text-2xl font-bold text-zinc-950 dark:text-white">Set Administrator Password</h1>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Create the password for designated administrator{' '}
                  <strong className="text-zinc-950 dark:text-white">{adminEmailHint}</strong> to manage orders,
                  buyers worldwide, pricing, and store settings.
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-800 dark:text-red-200">
                  {authError}
                </div>
              )}
              {authNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 text-xs text-emerald-800 dark:text-emerald-200">
                  {authNotice}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullNameInput}
                  onChange={(e) => setFullNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Designated Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder={DESIGNATED_ADMIN_EMAIL}
                  className="w-full px-3.5 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Create Password (min. 10 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer min-h-[44px] transition-colors"
              >
                {authSubmitting ? 'Securing Admin Account...' : 'Save Password & Open Dashboard'}
              </button>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <button
                  type="button"
                  disabled={authSubmitting}
                  onClick={handleGoogleCloudSignIn}
                  className="w-full py-2.5 px-4 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs font-semibold rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center gap-2 cursor-pointer min-h-[44px] transition-colors"
                >
                  <Cloud className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
                  <span>Or Sign In with Google ({DESIGNATED_ADMIN_EMAIL})</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1">
                <h1 className="text-2xl font-bold text-zinc-950 dark:text-white">Administrator Sign In</h1>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Authorized owner access for <strong className="text-zinc-950 dark:text-white">{adminEmailHint}</strong>.
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-800 dark:text-red-200">
                  {authError}
                </div>
              )}
              {authNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 text-xs text-emerald-800 dark:text-emerald-200">
                  {authNotice}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Password</label>
                  <button
                    type="button"
                    onClick={handleFirebasePasswordReset}
                    className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                  >
                    Reset via Email
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer min-h-[44px] transition-colors"
              >
                {authSubmitting ? 'Signing In...' : 'Sign In to Admin Dashboard'}
              </button>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <button
                  type="button"
                  disabled={authSubmitting}
                  onClick={handleGoogleCloudSignIn}
                  className="w-full py-2.5 px-4 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs font-semibold rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center gap-2 cursor-pointer min-h-[44px] transition-colors"
                >
                  <Cloud className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
                  <span>Sign In with Google ({DESIGNATED_ADMIN_EMAIL})</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    );
  }

  // ================= AUTHENTICATED ADMIN DASHBOARD =================
  const activeAdminEmail = adminUser?.email || firebaseUser?.email || DESIGNATED_ADMIN_EMAIL;
  const activeAdminName = adminUser?.fullName || firebaseUser?.displayName || 'Store Administrator';

  return (
    <section className="bg-zinc-50 dark:bg-zinc-950 min-h-[82vh] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Top Admin Header */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
              YOUR iPHONE CHOICE · Admin Portfolio &amp; Console · Base Currency: {storeBaseCurrency}
            </p>
            <h1 className="text-xl font-bold text-zinc-950 dark:text-white">
              {activeAdminName} ({activeAdminEmail})
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {isCloudAdmin
                ? `Global cloud order sync connected (${cloudOrders.length} worldwide orders streamed)`
                : 'Local server session active — connect Google Cloud Sync to stream orders across all countries & devices'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isCloudAdmin && (
              <button
                type="button"
                onClick={handleGoogleCloudSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer min-h-[40px] transition-colors"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Connect Global Sync</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToStore}
              className="px-3.5 py-2 text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer min-h-[40px] transition-colors"
            >
              View Storefront
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer min-h-[40px] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {cloudSyncError && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900/70 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
            <span>{cloudSyncError}</span>
            <button
              type="button"
              onClick={handleGoogleCloudSignIn}
              className="px-3 py-1.5 bg-amber-900 dark:bg-amber-600 text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
            >
              Switch Account
            </button>
          </div>
        )}

        {!hasServerSession && (
          <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-semibold text-zinc-950 dark:text-white">
                Global Cloud Orders &amp; Buyer Portfolio Ready
              </p>
              <p className="text-zinc-600 dark:text-zinc-400">
                To also edit iPhone prices, upload photos, or update shipping/currency settings, unlock your store password session.
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await handleLogin(e);
              }}
              className="flex items-center gap-2 shrink-0"
            >
              <input
                type="password"
                required
                placeholder="Store Admin Password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg text-xs w-44 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
              />
              <button
                type="submit"
                disabled={authSubmitting}
                className="px-3 py-2 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors"
              >
                Unlock
              </button>
            </form>
          </div>
        )}

        {dashboardNotice && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-medium flex items-center justify-between gap-3"
          >
            <span>{dashboardNotice}</span>
            <button type="button" onClick={() => setDashboardNotice('')} className="cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {dashboardError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 text-red-800 dark:text-red-200 text-xs font-medium flex items-center justify-between gap-3"
          >
            <span>{dashboardError}</span>
            <button type="button" onClick={() => setDashboardError('')} className="cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'orders', label: 'Orders & Approvals', icon: ShoppingCart },
              { id: 'overview', label: 'Buyer Portfolio & Inquiries', icon: Users },
              { id: 'catalog', label: 'iPhone Catalogue & Pricing', icon: Package },
              { id: 'settings', label: 'Credentials, FX & Shipping', icon: SettingsIcon },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[44px] ${
                  activeTab === tab.id
                    ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB: OVERVIEW, BUYER PORTFOLIO & INQUIRIES */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {[
                { label: 'Total Orders', value: String(effectiveStats.totalOrders), sub: `${uniqueCountryCount} countries · ${buyerPortfolio.length} buyers` },
                { label: 'Pending Orders', value: String(effectiveStats.pendingOrders), sub: 'Awaiting review' },
                { label: 'Approved Orders', value: String(effectiveStats.approvedOrders), sub: 'Ready for processing' },
                { label: 'Processing', value: String(effectiveStats.processingOrders), sub: 'Being prepared' },
                { label: 'Shipped', value: String(effectiveStats.shippedOrders), sub: 'In transit' },
                { label: 'Delivered', value: String(effectiveStats.deliveredOrders), sub: 'Completed orders' },
                { label: 'Rejected Orders', value: String(effectiveStats.rejectedOrders), sub: 'Stock restored' },
                { label: 'Unread Inquiries', value: String(effectiveStats.unreadInquiries), sub: 'Customer messages' },
                {
                  label: `Gross Order Value (${effectiveStats.baseCurrency})`,
                  value: formatCurrency(effectiveStats.grossOrderValueBase, effectiveStats.baseCurrency),
                  sub: 'All non-rejected orders (not yet paid)',
                },
                {
                  label: `Completed Sales (${effectiveStats.baseCurrency})`,
                  value: formatCurrency(effectiveStats.completedSalesBase, effectiveStats.baseCurrency),
                  sub: 'Delivered orders only',
                },
                {
                  label: `Verified Payments (${effectiveStats.baseCurrency})`,
                  value: formatCurrency(effectiveStats.amountReceivedBase, effectiveStats.baseCurrency),
                  sub: settingsForm?.paymentConfig?.enabled
                    ? 'Confirmed by gateway'
                    : 'No payment gateway active',
                },
                {
                  label: 'Inventory Status',
                  value: `${effectiveStats.availableProducts} / ${effectiveStats.activeProducts}`,
                  sub: `${effectiveStats.outOfStockProducts} out of stock · ${effectiveStats.archivedProducts} archived · ${effectiveStats.outOfStockVariants} low/empty variants`,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-1"
                >
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">{stat.label}</p>
                  <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white break-words">
                    {stat.value}
                  </p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{stat.sub}</p>
                </div>
              ))}
            </div>

            {/* Global Buyer Portfolio */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                    Global Buyers &amp; Devices ({buyerPortfolio.length})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Every customer ordering from any country or device appears here automatically.
                  </p>
                </div>
              </div>

              {buyerPortfolio.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No buyer orders recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                        <th className="py-2 pr-3">Buyer</th>
                        <th className="py-2 pr-3">Contact</th>
                        <th className="py-2 pr-3">Country / Region</th>
                        <th className="py-2 pr-3">Device Used</th>
                        <th className="py-2 pr-3">Orders</th>
                        <th className="py-2 pr-3">Total Value</th>
                        <th className="py-2">Latest Order</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {buyerPortfolio.map((buyer) => (
                        <tr key={buyer.email || buyer.phone}>
                          <td className="py-3 pr-3 font-semibold text-zinc-950 dark:text-white">{buyer.name}</td>
                          <td className="py-3 pr-3 text-zinc-600 dark:text-zinc-400">
                            <div>{buyer.email}</div>
                            <div className="font-mono text-[11px]">{buyer.phone}</div>
                          </td>
                          <td className="py-3 pr-3 text-zinc-700 dark:text-zinc-300">
                            {buyer.stateRegion ? `${buyer.stateRegion}, ` : ''}
                            {buyer.country}
                          </td>
                          <td className="py-3 pr-3 text-zinc-700 dark:text-zinc-300">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">{buyer.deviceType}</span>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{buyer.devicePlatform}</div>
                          </td>
                          <td className="py-3 pr-3 font-mono font-semibold text-zinc-950 dark:text-white">
                            {buyer.orderCount}
                          </td>
                          <td className="py-3 pr-3 font-mono font-semibold text-zinc-950 dark:text-white">
                            {formatCurrency(buyer.totalBaseSpent, buyer.baseCurrency)}
                          </td>
                          <td className="py-3 font-mono text-zinc-600 dark:text-zinc-400">
                            <div>{buyer.latestOrderNumber}</div>
                            <div className="uppercase text-[11px] text-zinc-500 dark:text-zinc-400">
                              {buyer.latestStatus} · {new Date(buyer.lastOrderAt).toLocaleDateString()}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">Customer Contact Inquiries</h2>
              {mergedInquiries.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No contact enquiries submitted yet.</p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {mergedInquiries.map((inq) => (
                    <div key={inq.id} className="py-4 flex flex-col sm:flex-row justify-between gap-4">
                      <div className="space-y-1 text-sm">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">{inq.name}</span>
                          <span>·</span>
                          <span>{inq.email}</span>
                          {inq.country && (
                            <>
                              <span>·</span>
                              <span>{inq.country}</span>
                            </>
                          )}
                          {inq.devicePlatform && (
                            <>
                              <span>·</span>
                              <span>{inq.devicePlatform}</span>
                            </>
                          )}
                          {inq.orderNumber && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-zinc-900 dark:text-zinc-100">{inq.orderNumber}</span>
                            </>
                          )}
                        </div>
                        <p className="font-semibold text-zinc-950 dark:text-white">{inq.subject}</p>
                        <p className="text-zinc-600 dark:text-zinc-400 text-xs">{inq.message}</p>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        {inq.status === 'new' ? (
                          <button
                            type="button"
                            onClick={() => handleMarkInquiryReviewed(inq.id)}
                            className="px-3 py-1.5 text-xs font-semibold bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors"
                          >
                            Mark Reviewed
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Reviewed</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: ORDERS MANAGEMENT */}
        {activeTab === 'orders' && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                  Global Customer Orders ({filteredOrders.length}) · Base Currency {storeBaseCurrency}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Showing buyers across {uniqueCountryCount} countries · {buyerPortfolio.length}{' '}
                  unique customers
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Order #, buyer, country, device..."
                    className="pl-8 pr-3 py-2 text-xs bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-zinc-200 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                >
                  <option value="all">All Statuses</option>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => setOrderStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  orderStatusFilter === 'all'
                    ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                All ({mergedOrders.length})
              </button>
              {ORDER_STATUSES.map((s) => {
                const cnt = mergedOrders.filter((o) => o.status === s).length;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setOrderStatusFilter(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border uppercase cursor-pointer transition-colors ${
                      orderStatusFilter === s
                        ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {s} ({cnt})
                  </button>
                );
              })}
            </div>

            {filteredOrders.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400 py-8 text-center">
                No orders found matching this filter.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => {
                  const isOpen = expandedOrderId === order.id;
                  return (
                    <div
                      key={order.id}
                      className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-white dark:bg-zinc-900"
                    >
                      <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-zinc-50/70 dark:bg-zinc-950/60">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-zinc-950 dark:text-white">
                              {order.orderNumber}
                            </span>
                            <span className="text-zinc-400 dark:text-zinc-600">·</span>
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {order.customerName}
                            </span>
                            <span className="text-zinc-400 dark:text-zinc-600">·</span>
                            <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                              <Globe className="w-3 h-3 text-zinc-500 dark:text-zinc-400" />
                              {order.stateRegion ? `${order.stateRegion}, ` : ''}
                              {order.country}
                            </span>
                            {order.devicePlatform && (
                              <>
                                <span className="text-zinc-400 dark:text-zinc-600">·</span>
                                <span className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
                                  <Smartphone className="w-3 h-3 text-zinc-500 dark:text-zinc-400" />
                                  {order.deviceType ? `${order.deviceType} · ` : ''}
                                  {order.devicePlatform}
                                </span>
                              </>
                            )}
                            <span className="text-zinc-400 dark:text-zinc-600">·</span>
                            <span className="font-mono text-zinc-500 dark:text-zinc-400">
                              {new Date(order.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400">
                            {order.items.map((i) => `${i.productName} (${i.storage}) ×${i.quantity}`).join(', ')}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-left sm:text-right mr-1">
                            <span className="font-mono font-bold tabular-nums text-sm text-zinc-950 dark:text-white block">
                              {formatCurrency(order.baseTotal, order.baseCurrency)} ({order.baseCurrency})
                            </span>
                            {order.currency !== order.baseCurrency && (
                              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                Customer view: {formatCurrency(order.totalDisplayAmount, order.currency)} ({order.currency})
                              </span>
                            )}
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wide border ${
                              order.status === 'delivered'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : order.status === 'rejected'
                                  ? 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
                                  : order.status === 'pending'
                                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700'
                            }`}
                          >
                            {ORDER_STATUS_LABELS[order.status] || order.status}
                          </span>

                          <span className="px-2 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wide bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                            Pay: {order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                          </span>

                          {(ORDER_STATUS_TRANSITIONS[order.status] || []).map((nextStatus) => {
                            const isBusy = busyOrderId === order.id;
                            if (nextStatus === 'rejected') {
                              return confirmRejectOrderId === order.id ? (
                                <div key={nextStatus} className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleOrderStatusChange(order.id, 'rejected')}
                                    className="px-3 py-1.5 bg-red-700 text-white text-xs font-semibold rounded-lg hover:bg-red-800 cursor-pointer min-h-[36px] disabled:opacity-50"
                                  >
                                    {isBusy ? 'Saving...' : 'Confirm Reject'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRejectOrderId(null)}
                                    className="px-2 py-1.5 border border-zinc-300 dark:border-zinc-700 text-xs font-semibold rounded-lg text-zinc-700 dark:text-zinc-300 cursor-pointer min-h-[36px]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  key={nextStatus}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmRejectOrderId(order.id)}
                                  className="px-3 py-1.5 bg-red-700 dark:bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-800 dark:hover:bg-red-500 cursor-pointer min-h-[36px] disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              );
                            }
                            const actionLabel: Record<OrderStatus, string> = {
                              pending: 'Pending',
                              approved: 'Approve',
                              processing: 'Start Processing',
                              shipped: 'Mark Shipped',
                              delivered: 'Mark Delivered',
                              rejected: 'Reject',
                            };
                            const colorClass =
                              nextStatus === 'approved' || nextStatus === 'delivered'
                                ? 'bg-emerald-700 dark:bg-emerald-600 hover:bg-emerald-800 dark:hover:bg-emerald-500 text-white'
                                : 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200';
                            return (
                              <button
                                key={nextStatus}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleOrderStatusChange(order.id, nextStatus)}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer min-h-[36px] transition-colors disabled:opacity-50 ${colorClass}`}
                              >
                                {isBusy ? 'Saving...' : actionLabel[nextStatus]}
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            aria-label={`Toggle details for ${order.orderNumber}`}
                            onClick={() => setExpandedOrderId(isOpen ? null : order.id)}
                            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 space-y-4 text-xs">
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div>
                              <p className="font-semibold text-zinc-500 dark:text-zinc-400 uppercase mb-1">
                                Customer Contact
                              </p>
                              <p className="text-zinc-950 dark:text-white font-medium">{order.customerName}</p>
                              <p className="text-zinc-700 dark:text-zinc-300">{order.customerEmail}</p>
                              <p className="text-zinc-700 dark:text-zinc-300">{order.customerPhone}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-zinc-500 dark:text-zinc-400 uppercase mb-1">
                                Delivery Details
                              </p>
                              <p className="text-zinc-950 dark:text-white">{order.deliveryAddress}</p>
                              <p className="text-zinc-700 dark:text-zinc-300">
                                {order.stateRegion}, {order.country}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400 mt-1">{order.deliveryMethod}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-zinc-500 dark:text-zinc-400 uppercase mb-1">
                                Device &amp; Region
                              </p>
                              <p className="text-zinc-950 dark:text-white font-medium">
                                {order.deviceType || 'Web'} · {order.devicePlatform || 'Browser'}
                              </p>
                              <p className="text-zinc-600 dark:text-zinc-400">
                                Language: {order.browserLanguage || 'Default'}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400 mt-1 capitalize">
                                Record Source: {order.source || 'server'}
                              </p>
                            </div>
                            <div>
                              <p className="font-semibold text-zinc-500 dark:text-zinc-400 uppercase mb-1">
                                Currency &amp; Admin Note
                              </p>
                              <p className="text-zinc-700 dark:text-zinc-300 mb-2">
                                Base: <strong className="text-zinc-950 dark:text-white">{formatCurrency(order.baseTotal, order.baseCurrency)}</strong> · Display:{' '}
                                <strong className="text-zinc-950 dark:text-white">{formatCurrency(order.totalDisplayAmount, order.currency)}</strong> (rate {order.exchangeRateUsed.toFixed(6)})
                              </p>
                              <input
                                type="text"
                                value={statusNoteMap[order.id] || ''}
                                onChange={(e) =>
                                  setStatusNoteMap((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional note saved on status change"
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg text-xs placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                              />
                              {order.orderNotes && (
                                <p className="mt-2 text-zinc-600 dark:text-zinc-400">
                                  <strong className="text-zinc-950 dark:text-white">Customer Note:</strong> {order.orderNotes}
                                </p>
                              )}
                            </div>
                          </div>

                          <div>
                            <p className="font-semibold text-zinc-500 dark:text-zinc-400 uppercase mb-1.5">
                              Ordered Items Breakdown
                            </p>
                            <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-100 dark:divide-zinc-800">
                              {order.items.map((item) => (
                                <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-zinc-700 dark:text-zinc-300">
                                  <span>
                                    <strong className="text-zinc-950 dark:text-white">{item.productName}</strong> ({item.storage}, {item.color}, {item.condition}) ×{item.quantity}
                                  </span>
                                  <span className="font-mono text-zinc-900 dark:text-zinc-100">
                                    {formatCurrency(item.baseLineTotal, item.baseCurrency)} {item.baseCurrency}
                                    {item.displayCurrency !== item.baseCurrency && (
                                      <span className="text-zinc-500 dark:text-zinc-400">
                                        {' '}
                                        / {formatCurrency(item.displayLineTotal, item.displayCurrency)} {item.displayCurrency}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div>
                            <p className="font-semibold text-zinc-500 dark:text-zinc-400 uppercase mb-1.5">
                              Status History
                            </p>
                            <div className="space-y-1 text-zinc-700 dark:text-zinc-300">
                              {order.history.map((h) => (
                                <div
                                  key={h.id}
                                  className="flex flex-wrap justify-between gap-2 py-1 border-b border-zinc-100 dark:border-zinc-800 last:border-none"
                                >
                                  <span>
                                    <strong className="uppercase text-zinc-950 dark:text-white">{h.newStatus}</strong> — {h.note} (
                                    {h.changedBy})
                                  </span>
                                  <span className="font-mono text-zinc-500 dark:text-zinc-400">
                                    {new Date(h.createdAt).toLocaleString()}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: CATALOGUE & PRICING */}
        {activeTab === 'catalog' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                    Manage Apple iPhones ({filteredProducts.length} of {products.length})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Admin prices are entered in your store base currency ({storeBaseCurrency}). Storefront automatically converts into each customer&apos;s local currency.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddProduct((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors min-h-[42px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New iPhone Model</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Filter models by name, series, or chip..."
                    className="w-full pl-8 pr-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>
                {(['all', 'active', 'archived'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCatalogFilter(f)}
                    className={`px-3 py-2 rounded-lg font-semibold border capitalize cursor-pointer min-h-[38px] ${
                      catalogFilter === f
                        ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {f} ({f === 'all' ? products.length : f === 'active' ? products.filter((p) => p.isActive).length : products.filter((p) => !p.isActive).length})
                  </button>
                ))}
              </div>
            </div>

            {showAddProduct && (
              <form
                onSubmit={handleCreateProduct}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4"
              >
                <h3 className="text-sm font-bold text-zinc-950 dark:text-white">Add New Apple iPhone Model</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <input
                    required
                    placeholder="Model Name (e.g. iPhone 18)"
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    required
                    placeholder="Series (e.g. iPhone 18 Series)"
                    value={newProdSeries}
                    onChange={(e) => setNewProdSeries(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    required
                    type="number"
                    placeholder="Release Year"
                    value={newProdYear}
                    onChange={(e) => setNewProdYear(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    required
                    placeholder="Chip (e.g. A20)"
                    value={newProdChip}
                    onChange={(e) => setNewProdChip(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    required
                    placeholder="Display Size"
                    value={newProdDisplay}
                    onChange={(e) => setNewProdDisplay(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    placeholder="Camera Summary"
                    value={newProdCamera}
                    onChange={(e) => setNewProdCamera(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <select
                    value={newProdProfile}
                    onChange={(e) => setNewProdProfile(e.target.value as HardwareProfile)}
                    className="px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  >
                    {HARDWARE_PROFILE_OPTIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Initial Storage (e.g. 256GB)"
                    value={newProdStorage}
                    onChange={(e) => setNewProdStorage(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    placeholder="Initial Color"
                    value={newProdColor}
                    onChange={(e) => setNewProdColor(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    placeholder="Color Hex (#D8DADF)"
                    value={newProdColorHex}
                    onChange={(e) => setNewProdColorHex(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <select
                    value={newProdCondition}
                    onChange={(e) => setNewProdCondition(e.target.value as DeviceCondition)}
                    className="px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  >
                    <option value="Brand New (Sealed)">Brand New (Sealed)</option>
                    <option value="Certified Refurbished">Certified Refurbished</option>
                    <option value="Pre-Owned (Mint)">Pre-Owned (Mint)</option>
                  </select>
                  <input
                    type="number"
                    required
                    placeholder={`Base Price (${storeBaseCurrency})`}
                    value={newProdBasePrice}
                    onChange={(e) => setNewProdBasePrice(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg font-mono placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Stock Qty"
                    value={newProdStockQty}
                    onChange={(e) => setNewProdStockQty(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                  <input
                    placeholder="Short Description"
                    value={newProdDesc}
                    onChange={(e) => setNewProdDesc(e.target.value)}
                    className="sm:col-span-2 lg:col-span-3 px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors"
                  >
                    Save Model
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddProduct(false)}
                    className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs font-semibold rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {filteredProducts.map((product) => {
                const isExpanded = expandedProductId === product.id;
                const isEditingProd = editingProductId === product.id && editProdForm !== null;
                return (
                  <div
                    key={product.id}
                    className={`bg-white dark:bg-zinc-900 border rounded-xl overflow-hidden ${
                      product.isActive
                        ? 'border-zinc-200 dark:border-zinc-800'
                        : 'border-amber-300 dark:border-amber-900/70 opacity-90'
                    }`}
                  >
                    <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white p-1 shrink-0 flex items-center justify-center overflow-hidden">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-zinc-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-zinc-950 dark:text-white truncate">
                            {product.name}{' '}
                            {!product.isActive && (
                              <span className="ml-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                                Archived
                              </span>
                            )}
                            <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                              {' '}· {product.series} ({product.releaseYear}) · {product.variants.length}{' '}
                              variants · {product.images?.length || 0} photos
                            </span>
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {product.chip} · {product.displaySize}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 rounded-lg cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors min-h-[36px]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Photo</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadProductImage(product.id, file);
                              e.currentTarget.value = '';
                            }}
                          />
                        </label>

                        {product.imageUrl && (
                          <button
                            type="button"
                            onClick={() => handleProductToggle(product, { imageUrl: null })}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer min-h-[36px]"
                          >
                            Clear Photo
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            isEditingProd ? setEditingProductId(null) : startEditProduct(product)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer min-h-[36px]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Details</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleProductToggle(product, { isActive: !product.isActive })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer min-h-[36px] ${
                            product.isActive
                              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                              : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {product.isActive ? (
                            <>
                              <Archive className="w-3.5 h-3.5" />
                              <span>Archive</span>
                            </>
                          ) : (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedProductId(isExpanded ? null : product.id)}
                          className="px-3 py-1.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors min-h-[36px]"
                        >
                          {isExpanded ? 'Close' : 'Prices & Gallery'}
                        </button>

                        {confirmDeleteProductId === product.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(product.id)}
                              className="px-2.5 py-1.5 bg-red-700 text-white font-semibold rounded-lg cursor-pointer min-h-[36px]"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProductId(null)}
                              className="px-2 py-1.5 border border-zinc-300 dark:border-zinc-700 rounded-lg cursor-pointer min-h-[36px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProductId(product.id)}
                            aria-label={`Delete ${product.name}`}
                            className="p-2 text-zinc-400 dark:text-zinc-500 hover:text-red-700 dark:hover:text-red-400 cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditingProd && editProdForm && (
                      <form
                        onSubmit={(e) => handleSaveProductEdit(e, product.id)}
                        className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 space-y-3 text-xs"
                      >
                        <p className="font-bold text-zinc-950 dark:text-white">Edit Product Details — {product.name}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <input
                            required
                            value={editProdForm.name}
                            onChange={(e) => setEditProdForm({ ...editProdForm, name: e.target.value })}
                            placeholder="Model Name"
                            className="px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                          />
                          <input
                            required
                            value={editProdForm.series}
                            onChange={(e) => setEditProdForm({ ...editProdForm, series: e.target.value })}
                            placeholder="Series"
                            className="px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                          />
                          <input
                            required
                            type="number"
                            value={editProdForm.releaseYear}
                            onChange={(e) => setEditProdForm({ ...editProdForm, releaseYear: e.target.value })}
                            placeholder="Year"
                            className="px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg font-mono"
                          />
                          <input
                            required
                            value={editProdForm.chip}
                            onChange={(e) => setEditProdForm({ ...editProdForm, chip: e.target.value })}
                            placeholder="Chip"
                            className="px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                          />
                          <input
                            required
                            value={editProdForm.displaySize}
                            onChange={(e) => setEditProdForm({ ...editProdForm, displaySize: e.target.value })}
                            placeholder="Display Size"
                            className="px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                          />
                          <input
                            value={editProdForm.cameraSummary}
                            onChange={(e) => setEditProdForm({ ...editProdForm, cameraSummary: e.target.value })}
                            placeholder="Camera Summary"
                            className="px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                          />
                          <select
                            value={editProdForm.hardwareProfile}
                            onChange={(e) =>
                              setEditProdForm({
                                ...editProdForm,
                                hardwareProfile: e.target.value as HardwareProfile,
                              })
                            }
                            className="px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                          >
                            {HARDWARE_PROFILE_OPTIONS.map((p) => (
                              <option key={p.value} value={p.value}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                          <label className="inline-flex items-center gap-2 px-3 py-2 text-zinc-800 dark:text-zinc-200">
                            <input
                              type="checkbox"
                              checked={editProdForm.isFeatured}
                              onChange={(e) =>
                                setEditProdForm({ ...editProdForm, isFeatured: e.target.checked })
                              }
                            />
                            <span>Featured on Storefront</span>
                          </label>
                          <textarea
                            rows={2}
                            value={editProdForm.description}
                            onChange={(e) =>
                              setEditProdForm({ ...editProdForm, description: e.target.value })
                            }
                            placeholder="Product description"
                            className="sm:col-span-2 lg:col-span-4 px-3 py-2 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            className="px-4 py-2 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold rounded-lg cursor-pointer min-h-[38px]"
                          >
                            Save Product Details
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProductId(null);
                              setEditProdForm(null);
                            }}
                            className="px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-700 dark:text-zinc-300 cursor-pointer min-h-[38px]"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {isExpanded && (
                      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 space-y-4">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs min-w-[700px]">
                            <thead>
                              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                                <th className="py-2 pr-3">Storage</th>
                                <th className="py-2 pr-3">Colour</th>
                                <th className="py-2 pr-3">Condition</th>
                                <th className="py-2 pr-3">Base Price ({storeBaseCurrency})</th>
                                <th className="py-2 pr-3">Est. USD / IDR</th>
                                <th className="py-2 pr-3">Stock</th>
                                <th className="py-2 pr-3">Status</th>
                                <th className="py-2">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-zinc-800 dark:text-zinc-200">
                              {product.variants.map((v) => {
                                const isEditingVar = editingVariantId === v.id && editVarForm !== null;
                                if (isEditingVar && editVarForm) {
                                  return (
                                    <tr key={v.id} className="bg-zinc-100/80 dark:bg-zinc-900/90">
                                      <td className="py-2 pr-2">
                                        <input
                                          value={editVarForm.storage}
                                          onChange={(e) => setEditVarForm({ ...editVarForm, storage: e.target.value })}
                                          className="w-20 px-2 py-1 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 font-mono"
                                        />
                                      </td>
                                      <td className="py-2 pr-2">
                                        <div className="flex items-center gap-1">
                                          <input
                                            value={editVarForm.color}
                                            onChange={(e) => setEditVarForm({ ...editVarForm, color: e.target.value })}
                                            className="w-24 px-2 py-1 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950"
                                          />
                                          <input
                                            value={editVarForm.colorHex}
                                            onChange={(e) => setEditVarForm({ ...editVarForm, colorHex: e.target.value })}
                                            className="w-16 px-1 py-1 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 font-mono"
                                          />
                                        </div>
                                      </td>
                                      <td className="py-2 pr-2">
                                        <select
                                          value={editVarForm.condition}
                                          onChange={(e) =>
                                            setEditVarForm({
                                              ...editVarForm,
                                              condition: e.target.value as DeviceCondition,
                                            })
                                          }
                                          className="px-2 py-1 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950"
                                        >
                                          <option value="Brand New (Sealed)">Brand New (Sealed)</option>
                                          <option value="Certified Refurbished">Certified Refurbished</option>
                                          <option value="Pre-Owned (Mint)">Pre-Owned (Mint)</option>
                                        </select>
                                      </td>
                                      <td className="py-2 pr-2">
                                        <input
                                          type="number"
                                          value={editVarForm.basePrice}
                                          onChange={(e) => setEditVarForm({ ...editVarForm, basePrice: e.target.value })}
                                          className="w-28 px-2 py-1 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 font-mono"
                                        />
                                      </td>
                                      <td className="py-2 pr-2">
                                        <div className="flex flex-col gap-1">
                                          <input
                                            type="number"
                                            placeholder="NGN override"
                                            value={editVarForm.priceNgnOverride}
                                            onChange={(e) =>
                                              setEditVarForm({ ...editVarForm, priceNgnOverride: e.target.value })
                                            }
                                            className="w-28 px-1.5 py-0.5 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 font-mono text-[10px]"
                                          />
                                          <input
                                            type="number"
                                            placeholder="IDR override"
                                            value={editVarForm.priceIdrOverride}
                                            onChange={(e) =>
                                              setEditVarForm({ ...editVarForm, priceIdrOverride: e.target.value })
                                            }
                                            className="w-28 px-1.5 py-0.5 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 font-mono text-[10px]"
                                          />
                                        </div>
                                      </td>
                                      <td className="py-2 pr-2">
                                        <input
                                          type="number"
                                          min={0}
                                          value={editVarForm.stockQty}
                                          onChange={(e) => setEditVarForm({ ...editVarForm, stockQty: e.target.value })}
                                          className="w-16 px-2 py-1 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 font-mono"
                                        />
                                      </td>
                                      <td className="py-2 pr-2">
                                        <label className="inline-flex items-center gap-1">
                                          <input
                                            type="checkbox"
                                            checked={editVarForm.isAvailable}
                                            onChange={(e) =>
                                              setEditVarForm({ ...editVarForm, isAvailable: e.target.checked })
                                            }
                                          />
                                          <span>Available</span>
                                        </label>
                                      </td>
                                      <td className="py-2">
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleSaveVariantEdit(v.id)}
                                            className="px-2.5 py-1 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold rounded cursor-pointer"
                                          >
                                            Save
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingVariantId(null);
                                              setEditVarForm(null);
                                            }}
                                            className="px-2 py-1 border border-zinc-300 dark:border-zinc-700 rounded cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                }
                                return (
                                  <tr key={v.id}>
                                    <td className="py-2 pr-3 font-mono font-semibold text-zinc-950 dark:text-white">{v.storage}</td>
                                    <td className="py-2 pr-3">
                                      <span className="inline-flex items-center gap-1.5">
                                        <span
                                          className="w-2.5 h-2.5 rounded-full border border-zinc-300 dark:border-zinc-600 inline-block"
                                          style={{ backgroundColor: v.colorHex }}
                                        />
                                        {v.color}
                                      </span>
                                    </td>
                                    <td className="py-2 pr-3">{v.condition}</td>
                                    <td className="py-2 pr-3 font-mono font-semibold text-zinc-950 dark:text-white">
                                      {formatCurrency(v.basePrice, v.baseCurrency)}
                                    </td>
                                    <td className="py-2 pr-3 font-mono text-zinc-500 dark:text-zinc-400">
                                      {settingsForm
                                        ? `${formatCurrency(
                                            getVariantDisplayPrice(v, 'USD', settingsForm.exchangeRates),
                                            'USD',
                                          )} · ${formatCurrency(
                                            getVariantDisplayPrice(v, 'IDR', settingsForm.exchangeRates),
                                            'IDR',
                                          )}`
                                        : `$${v.priceUsd}`}
                                    </td>
                                    <td className="py-2 pr-3 font-mono">{v.stockQty}</td>
                                    <td className="py-2 pr-3">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateVariant(v.id, {
                                            isAvailable: !v.isAvailable,
                                          })
                                        }
                                        className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                                          v.isAvailable && v.stockQty > 0
                                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                            : 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300'
                                        }`}
                                      >
                                        {v.isAvailable && v.stockQty > 0 ? 'In Stock' : 'Out of Stock'}
                                      </button>
                                    </td>
                                    <td className="py-2">
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => startEditVariant(v)}
                                          className="text-zinc-900 dark:text-zinc-100 font-semibold hover:underline cursor-pointer"
                                        >
                                          Edit
                                        </button>
                                        {confirmDeleteVariantId === v.id ? (
                                          <span className="inline-flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteVariant(v.id)}
                                              className="px-2 py-0.5 bg-red-700 text-white rounded cursor-pointer"
                                            >
                                              Yes
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteVariantId(null)}
                                              className="px-1.5 py-0.5 border border-zinc-300 dark:border-zinc-700 rounded cursor-pointer"
                                            >
                                              No
                                            </button>
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteVariantId(v.id)}
                                            className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                                          >
                                            Remove
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Add Variant Inline */}
                        <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-zinc-700 dark:text-zinc-300 mr-1">Add Variant:</span>
                          <input
                            value={newVarStorage}
                            onChange={(e) => setNewVarStorage(e.target.value)}
                            placeholder="Storage"
                            className="w-20 px-2 py-1.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                          />
                          <input
                            value={newVarColor}
                            onChange={(e) => setNewVarColor(e.target.value)}
                            placeholder="Color"
                            className="w-28 px-2 py-1.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                          />
                          <input
                            value={newVarColorHex}
                            onChange={(e) => setNewVarColorHex(e.target.value)}
                            placeholder="#Hex"
                            className="w-20 px-2 py-1.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded font-mono placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                          />
                          <select
                            value={newVarCondition}
                            onChange={(e) => setNewVarCondition(e.target.value as DeviceCondition)}
                            className="px-2 py-1.5 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100"
                          >
                            <option value="Brand New (Sealed)">Brand New (Sealed)</option>
                            <option value="Certified Refurbished">Certified Refurbished</option>
                            <option value="Pre-Owned (Mint)">Pre-Owned (Mint)</option>
                          </select>
                          <input
                            type="number"
                            value={newVarBasePrice}
                            onChange={(e) => setNewVarBasePrice(e.target.value)}
                            placeholder={`Price (${storeBaseCurrency})`}
                            className="w-28 px-2 py-1.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded font-mono placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                          />
                          <input
                            type="number"
                            value={newVarStockQty}
                            onChange={(e) => setNewVarStockQty(e.target.value)}
                            placeholder="Qty"
                            className="w-16 px-2 py-1.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded font-mono placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddVariant(product.id)}
                            className="px-3 py-1.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold rounded hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors"
                          >
                            + Add
                          </button>
                        </div>

                        {/* Product Photo Gallery Overview */}
                        <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                              Verified Gallery Images ({product.images?.length || 0})
                            </span>
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 rounded-lg cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800 font-medium transition-colors">
                              <Upload className="w-3 h-3" />
                              <span>Add Gallery Image</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleUploadGalleryImage(product.id, file);
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                          </div>
                          {product.images && product.images.length > 0 && (
                            <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                              {product.images.map((img) => {
                                const isPrimary = product.imageUrl === img.url;
                                return (
                                  <div
                                    key={img.id}
                                    className={`relative w-20 shrink-0 border rounded-lg overflow-hidden bg-white flex flex-col ${
                                      isPrimary
                                        ? 'border-emerald-600 ring-1 ring-emerald-500'
                                        : 'border-zinc-200 dark:border-zinc-700'
                                    }`}
                                  >
                                    <div className="w-20 h-14 p-1 flex items-center justify-center">
                                      <img
                                        src={img.url}
                                        alt={img.label}
                                        className="w-full h-full object-contain"
                                      />
                                    </div>
                                    <p className="px-1 py-0.5 text-[9px] text-zinc-500 dark:text-zinc-300 truncate border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                                      {img.color || img.viewType}
                                    </p>
                                    <button
                                      type="button"
                                      disabled={isPrimary}
                                      onClick={() => handleSetPrimaryGalleryImage(product.id, img.id)}
                                      className={`px-1 py-0.5 text-[9px] font-semibold border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-center gap-0.5 ${
                                        isPrimary
                                          ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 cursor-default'
                                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer'
                                      }`}
                                    >
                                      <Star className="w-2.5 h-2.5" />
                                      <span>{isPrimary ? 'Primary' : 'Set Main'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      title={`Remove ${img.label}`}
                                      onClick={() => handleDeleteGalleryImage(img.id)}
                                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-zinc-950/75 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB: CREDENTIALS & WEBSITE SETTINGS */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Administrator Email, Password & Cloud Sync Credentials Card */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
                    <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                      Administrator Email, Password &amp; Cloud Order Sync
                    </h2>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Designated Store Admin Email:{' '}
                    <strong className="text-zinc-950 dark:text-white">{DESIGNATED_ADMIN_EMAIL}</strong>
                  </p>
                </div>
                <div className="text-xs">
                  {isCloudAdmin ? (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Cloud Sync Active ({firebaseUser?.email})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGoogleCloudSignIn}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Connect Google Cloud Sync</span>
                    </button>
                  )}
                </div>
              </div>

              {hasServerSession ? (
                <div className="space-y-3">
                  {pwFeedback && (
                    <div
                      role="status"
                      className={`p-3 rounded-lg border text-xs ${
                        pwFeedback.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900/70 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/70 text-red-800 dark:text-red-200'
                      }`}
                    >
                      {pwFeedback.text}
                    </div>
                  )}
                  <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end text-xs">
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        Current Store Password
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPwInput}
                        onChange={(e) => setCurrentPwInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        New Password (min. 10 characters)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={10}
                        value={newPwInput}
                        onChange={(e) => setNewPwInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex-1">
                        <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          required
                          minLength={10}
                          value={confirmNewPwInput}
                          onChange={(e) => setConfirmNewPwInput(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={pwChanging}
                        className="px-4 py-2.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer shrink-0 min-h-[42px] transition-colors"
                      >
                        {pwChanging ? 'Updating...' : 'Update Password'}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Unlock your Store Admin Password above to update your password or edit website settings.
                </p>
              )}
            </div>

            {settingsForm && (
              <form
                onSubmit={handleSaveSettings}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-6"
              >
                <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                  Website Contact, Shipping &amp; Worldwide Currency Configuration
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Official Contact Email
                    </label>
                    <input
                      type="email"
                      value={settingsForm.supportEmail || OFFICIAL_CONTACT_EMAIL}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, supportEmail: e.target.value })
                      }
                      placeholder={OFFICIAL_CONTACT_EMAIL}
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Official Business Phone Number (Call &amp; WhatsApp)
                    </label>
                    <input
                      type="tel"
                      value={settingsForm.supportPhone || OFFICIAL_CONTACT_PHONE}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, supportPhone: e.target.value })
                      }
                      placeholder={OFFICIAL_CONTACT_PHONE}
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg font-mono placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                    />
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      Powers both the Call Us and Chat with Us on WhatsApp buttons.
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Business Address (Optional)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.businessAddress}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, businessAddress: e.target.value })
                      }
                      placeholder="Storefront or office location"
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Payment Gateway Status Notice
                    </label>
                    <textarea
                      rows={2}
                      value={settingsForm.paymentNotice}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, paymentNotice: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      International Shipping Notice
                    </label>
                    <textarea
                      rows={2}
                      value={settingsForm.shippingNotice}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, shippingNotice: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-center gap-3">
                    <input
                      id="ship-conf"
                      type="checkbox"
                      checked={settingsForm.shippingConfigured}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, shippingConfigured: e.target.checked })
                      }
                      className="accent-zinc-950 dark:accent-white"
                    />
                    <label htmlFor="ship-conf" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Regional shipping logistics are configured and active
                    </label>
                  </div>

                  {/* Worldwide Currency & Live Exchange Rate Engine */}
                  <div className="sm:col-span-2 border-t border-zinc-200 dark:border-zinc-800 pt-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                          Base Currency &amp; Live Exchange-Rate Provider
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Changing Base Currency converts all existing catalogue variant base prices automatically.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={refreshingFx}
                        onClick={handleRefreshFxNow}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshingFx ? 'animate-spin' : ''}`} />
                        <span>{refreshingFx ? 'Refreshing...' : 'Refresh Live Rates Now'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          Store Base Currency
                        </label>
                        <select
                          value={settingsForm.baseCurrency}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, baseCurrency: e.target.value })
                          }
                          className="w-full px-3.5 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                        >
                          {Object.values(WORLD_CURRENCIES).map((meta) => (
                            <option key={meta.code} value={meta.code}>
                              {meta.defaultFlag} {meta.code} — {meta.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          Exchange-Rate Provider
                        </label>
                        <select
                          value={settingsForm.fxProvider}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              fxProvider: e.target.value as FxProviderId,
                            })
                          }
                          className="w-full px-3.5 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                        >
                          <option value="open-er-api">Open Exchange Rates (open.er-api.com)</option>
                          <option value="fawaz-currency-api">Fawaz Currency API (jsDelivr CDN)</option>
                          <option value="manual">Manual / Offline Fallback Rates</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          Cache Refresh Frequency
                        </label>
                        <select
                          value={settingsForm.fxUpdateFrequencyMinutes}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              fxUpdateFrequencyMinutes: Number(e.target.value),
                            })
                          }
                          className="w-full px-3.5 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                        >
                          <option value={15}>Every 15 minutes</option>
                          <option value={60}>Every 1 hour</option>
                          <option value={360}>Every 6 hours (Recommended)</option>
                          <option value={720}>Every 12 hours</option>
                          <option value={1440}>Every 24 hours</option>
                        </select>
                      </div>
                    </div>

                    {/* Live Snapshot Preview */}
                    <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                        <span>
                          Active Snapshot: <strong className="text-zinc-950 dark:text-white">{settingsForm.exchangeRates.provider}</strong>
                        </span>
                        <span className="font-mono">
                          Updated {new Date(settingsForm.exchangeRates.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                        {FX_PREVIEW_CODES.map((code) => {
                          const rate = settingsForm.exchangeRates.ratesFromBase[code];
                          return (
                            <div key={code} className="px-2.5 py-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono">
                              <span className="text-zinc-500 dark:text-zinc-400">1 {settingsForm.exchangeRates.base} = </span>
                              <span className="font-semibold text-zinc-950 dark:text-white">
                                {rate != null ? rate.toFixed(rate < 1 ? 6 : 2) : '—'} {code}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          Manual / Fallback NGN per 1 USD
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={manualNgnRate}
                          onChange={(e) => setManualNgnRate(e.target.value)}
                          className="w-full px-3.5 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg font-mono focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          Manual / Fallback IDR per 1 USD
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={manualIdrRate}
                          onChange={(e) => setManualIdrRate(e.target.value)}
                          className="w-full px-3.5 py-2 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg font-mono focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                        />
                      </div>
                    </div>

                    {/* Supported Currencies Multi-Select */}
                    <div className="space-y-2 pt-2">
                      <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Supported Storefront Currencies ({settingsForm.supportedCurrencies.length} enabled)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.values(WORLD_CURRENCIES).map((meta) => {
                          const active = settingsForm.supportedCurrencies.includes(meta.code);
                          return (
                            <button
                              key={meta.code}
                              type="button"
                              onClick={() => {
                                const next = active
                                  ? settingsForm.supportedCurrencies.filter((x) => x !== meta.code)
                                  : [...settingsForm.supportedCurrencies, meta.code];
                                if (next.length > 0) {
                                  setSettingsForm({ ...settingsForm, supportedCurrencies: next });
                                }
                              }}
                              className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                                  : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700 hover:border-zinc-500 dark:hover:border-zinc-500'
                              }`}
                            >
                              {meta.defaultFlag} {meta.code}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                    <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                      Selectable Checkout Countries
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {SUPPORTED_COUNTRIES.map((c) => {
                        const active = settingsForm.enabledCountries.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? settingsForm.enabledCountries.filter((x) => x !== c)
                                : [...settingsForm.enabledCountries, c];
                              setSettingsForm({ ...settingsForm, enabledCountries: next });
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                              active
                                ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                                : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700 hover:border-zinc-500 dark:hover:border-zinc-500'
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Website Settings</span>
                </button>
              </form>
            )}

            {/* Future-Ready Payment Gateway & Email Status Cards */}
            {settingsForm && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
                      <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                        Payment Gateway Readiness
                      </h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                        settingsForm.paymentConfig?.enabled
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {settingsForm.paymentConfig?.enabled ? settingsForm.paymentConfig.mode : 'Not Active'}
                    </span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    Online payment processing is disabled until verified provider API keys are configured in server environment variables. No order is ever marked as paid without verified provider confirmation.
                  </p>
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300">
                      Preferred Future Provider
                    </label>
                    <select
                      value={selectedPaymentProvider}
                      onChange={(e) => setSelectedPaymentProvider(e.target.value as PaymentProviderId)}
                      className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100"
                    >
                      <option value="none">None (Manual Review Only)</option>
                      <option value="paystack">Paystack (Ready when keys added)</option>
                      <option value="flutterwave">Flutterwave (Ready when keys added)</option>
                      <option value="stripe">Stripe (Ready when keys added)</option>
                    </select>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Save Website Settings above to store your preferred provider. Server keys: Public ({settingsForm.paymentConfig?.publicKeyConfigured ? 'Set' : 'Missing'}), Secret ({settingsForm.paymentConfig?.secretKeyConfigured ? 'Set' : 'Missing'}), Webhook ({settingsForm.paymentConfig?.webhookSecretConfigured ? 'Set' : 'Missing'}).
                    </p>
                  </div>
                </div>

                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
                      <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                        Customer Email Notifications
                      </h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                        settingsForm.emailNotificationsConfigured
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {settingsForm.emailNotificationsConfigured ? 'SMTP Ready' : 'Not Configured'}
                    </span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {settingsForm.emailNotificationsConfigured
                      ? 'SMTP credentials are configured. Order status updates will send customer notifications automatically.'
                      : 'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not yet set on the server. Order updates are saved to the database immediately, and the dashboard will notify you truthfully that emails were not dispatched.'}
                  </p>
                </div>
              </div>
            )}

            {/* Admin Audit Log */}
            {hasServerSession && (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                    Recent Administrator Activity Log ({auditLogs.length})
                  </h3>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">No admin actions recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[600px]">
                      <thead>
                        <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                          <th className="py-2 pr-3">Time</th>
                          <th className="py-2 pr-3">Action</th>
                          <th className="py-2 pr-3">Target</th>
                          <th className="py-2 pr-3">Details</th>
                          <th className="py-2">Admin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-zinc-700 dark:text-zinc-300">
                        {auditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="py-2 pr-3 font-mono whitespace-nowrap">
                              {new Date(log.createdAt).toLocaleString()}
                            </td>
                            <td className="py-2 pr-3 font-mono font-semibold text-zinc-950 dark:text-white">
                              {log.action}
                            </td>
                            <td className="py-2 pr-3 font-mono">
                              {log.targetType}
                              {log.targetId ? `:${log.targetId.slice(0, 18)}` : ''}
                            </td>
                            <td className="py-2 pr-3">{log.details}</td>
                            <td className="py-2 font-mono">{log.adminEmail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
