import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { firebaseAuth, googleProvider } from '../firebase/config.js';
import {
  ensureUserProfileDoc,
  fsAddInventoryStock,
  fsAddSavedAddress,
  fsApproveOrder,
  fsCreateOrder,
  fsDeleteSavedAddress,
  fsFetchAccountOverview,
  fsFetchOrderById,
  fsFetchPharmacistQueue,
  fsFetchPrescriptions,
  fsFetchProductDetail,
  fsFetchProducts,
  fsImportInventoryCsv,
  fsRestockBatch,
  fsSendClarification,
  fsSetDefaultAddress,
  fsUpdateAccountProfile,
  fsUpdateOrderItems,
  fsUpdateOrderStatus,
  fsUploadPrescription,
  resolveEmailForUsername,
} from './firebaseDb.js';

const API_BASE = '/api';
const TOKEN_KEY = 'medcare_token';
const AUTH_MODE_KEY = 'medcare_auth_mode';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function setAuthMode(mode) {
  if (mode) {
    localStorage.setItem(AUTH_MODE_KEY, mode);
  } else {
    localStorage.removeItem(AUTH_MODE_KEY);
  }
}

export function isFirebaseSession() {
  return Boolean(firebaseAuth.currentUser) || localStorage.getItem(AUTH_MODE_KEY) === 'firebase';
}

function getActiveFirebaseUser() {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) {
    throw new Error('Firebase session expired. Please sign in again.');
  }
  return {
    uid: fbUser.uid,
    name: fbUser.displayName || fbUser.email?.split('@')[0] || 'MedCare User',
    email: fbUser.email || '',
    phone: fbUser.phoneNumber || '',
  };
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }

  return data;
}

export function fetchHealth() {
  return request('/health');
}

export function fetchProducts(paramsObj = {}) {
  if (isFirebaseSession()) {
    return fsFetchProducts(paramsObj);
  }
  const { q = '', category = '', rx = 'all' } = paramsObj;
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (category && category !== 'All') params.set('category', category);
  if (rx && rx !== 'all') params.set('rx', rx);
  const query = params.toString();
  return request(`/products${query ? `?${query}` : ''}`);
}

export function fetchProductDetail(medicineId) {
  if (isFirebaseSession()) {
    return fsFetchProductDetail(medicineId);
  }
  return request(`/products/${medicineId}`);
}

export function fetchPrescriptions() {
  if (isFirebaseSession()) {
    return fsFetchPrescriptions(getActiveFirebaseUser());
  }
  return request('/prescriptions');
}

export async function uploadPrescription(file, notes = '') {
  if (isFirebaseSession()) {
    return fsUploadPrescription(getActiveFirebaseUser(), file, notes);
  }
  const token = getStoredToken();
  const formData = new FormData();
  formData.append('file', file);
  formData.append('notes', notes);

  const response = await fetch(`${API_BASE}/prescriptions`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Upload failed with status ${response.status}`);
  }
  return data;
}

export function createOrder(orderPayload) {
  if (isFirebaseSession()) {
    return fsCreateOrder(getActiveFirebaseUser(), orderPayload);
  }
  return request('/orders', {
    method: 'POST',
    body: JSON.stringify(orderPayload),
  });
}

export function fetchOrders() {
  if (isFirebaseSession()) {
    return fsFetchAccountOverview(getActiveFirebaseUser()).then((d) => ({ orders: d.orders }));
  }
  return request('/orders');
}

export function fetchOrderById(orderId) {
  if (isFirebaseSession()) {
    return fsFetchOrderById(orderId);
  }
  return request(`/orders/${orderId}`);
}

export function fetchPharmacistQueue() {
  if (isFirebaseSession()) {
    return fsFetchPharmacistQueue();
  }
  return request('/pharmacist/queue');
}

export function reviewPrescription(prescriptionId, status, notes = '') {
  return request(`/pharmacist/prescriptions/${prescriptionId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, notes }),
  });
}

export function updateOrderFulfillmentStatus(orderId, status, note = '') {
  if (isFirebaseSession()) {
    return fsUpdateOrderStatus(orderId, status, note);
  }
  return request(`/pharmacist/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note }),
  });
}

export function updatePharmacistOrderItems(orderId, items) {
  if (isFirebaseSession()) {
    return fsUpdateOrderItems(orderId, items);
  }
  return request(`/pharmacist/orders/${orderId}/items`, {
    method: 'PATCH',
    body: JSON.stringify({ items }),
  });
}

export function sendPharmacistClarification(orderId, message) {
  if (isFirebaseSession()) {
    return fsSendClarification(orderId, message);
  }
  return request(`/pharmacist/orders/${orderId}/clarify`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export function approvePharmacistOrder(orderId, items) {
  if (isFirebaseSession()) {
    return fsApproveOrder(orderId, items);
  }
  return request(`/pharmacist/orders/${orderId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

export function restockInventoryBatch(batch_id, add_qty) {
  if (isFirebaseSession()) {
    return fsRestockBatch(batch_id, add_qty);
  }
  return request('/pharmacist/inventory/restock', {
    method: 'POST',
    body: JSON.stringify({ batch_id, add_qty }),
  });
}

export function addInventoryStock(payload) {
  if (isFirebaseSession()) {
    return fsAddInventoryStock(payload);
  }
  return request('/pharmacist/inventory/add-stock', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function importInventoryCsv(csvText) {
  if (isFirebaseSession()) {
    return fsImportInventoryCsv(csvText);
  }
  return request('/pharmacist/inventory/import-csv', {
    method: 'POST',
    body: JSON.stringify({ csvText }),
  });
}

export function requestOtp(phone) {
  return request('/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
}

export function verifyOtp(phone, otp) {
  setAuthMode('express');
  return request('/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ phone, otp }),
  });
}

export async function loginWithPassword({ email, password, loginType = 'patient' }) {
  const cleanIdentifier = String(email || '').trim();
  const isLocalDemo =
    cleanIdentifier.toLowerCase() === 'patient@medcare.demo' ||
    cleanIdentifier.toLowerCase() === 'pharmacist@medcare.demo';

  if (isLocalDemo) {
    try {
      const data = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: cleanIdentifier, password, loginType }),
      });
      setAuthMode('express');
      return { ...data, authMode: 'express' };
    } catch {
      // Fall through to Firebase Auth if local Express server is not running (e.g. Vercel)
    }
  }

  const targetRole = loginType === 'staff' ? 'pharmacist' : 'patient';
  sessionStorage.setItem('medcare_pending_role', targetRole);
  const resolvedEmail = await resolveEmailForUsername(cleanIdentifier);
  const cred = await signInWithEmailAndPassword(firebaseAuth, resolvedEmail, password);
  setAuthMode('firebase');
  const profileUser = await ensureUserProfileDoc(cred.user, {
    role: targetRole,
  });
  const token = await cred.user.getIdToken();
  return { token, user: profileUser, authMode: 'firebase' };
}

export async function loginWithGoogle() {
  const cred = await signInWithPopup(firebaseAuth, googleProvider);
  setAuthMode('firebase');
  const profileUser = await ensureUserProfileDoc(cred.user, { role: 'patient' });
  const token = await cred.user.getIdToken();
  return { token, user: profileUser, authMode: 'firebase' };
}

export async function registerPatient({ name, username, phone, email, password }) {
  const cleanEmail =
    String(email || '').trim() ||
    `${String(username || name || 'user')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')}@medcare.local`;
  const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
  if (name) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  setAuthMode('firebase');
  const profileUser = await ensureUserProfileDoc(cred.user, {
    name: name.trim(),
    username: username || cleanEmail.split('@')[0],
    phone,
    role: 'patient',
  });
  const token = await cred.user.getIdToken();
  return { token, user: profileUser, authMode: 'firebase' };
}

export async function logoutSession() {
  setStoredToken(null);
  setAuthMode(null);
  if (firebaseAuth.currentUser) {
    await signOut(firebaseAuth).catch(() => {});
  }
}

export function fetchCurrentUser() {
  return request('/auth/me');
}

export function fetchAccountOverview() {
  if (isFirebaseSession()) {
    return fsFetchAccountOverview(getActiveFirebaseUser());
  }
  return request('/account');
}

export function updateAccountProfile(profileData) {
  if (isFirebaseSession()) {
    return fsUpdateAccountProfile(getActiveFirebaseUser(), profileData);
  }
  return request('/account/profile', {
    method: 'PUT',
    body: JSON.stringify(profileData),
  });
}

export function addSavedAddress(addressData) {
  if (isFirebaseSession()) {
    return fsAddSavedAddress(getActiveFirebaseUser(), addressData);
  }
  return request('/account/addresses', {
    method: 'POST',
    body: JSON.stringify(addressData),
  });
}

export function setDefaultSavedAddress(addressId) {
  if (isFirebaseSession()) {
    return fsSetDefaultAddress(getActiveFirebaseUser(), addressId);
  }
  return request(`/account/addresses/${addressId}/default`, {
    method: 'PATCH',
  });
}

export function deleteSavedAddress(addressId) {
  if (isFirebaseSession()) {
    return fsDeleteSavedAddress(getActiveFirebaseUser(), addressId);
  }
  return request(`/account/addresses/${addressId}`, {
    method: 'DELETE',
  });
}
