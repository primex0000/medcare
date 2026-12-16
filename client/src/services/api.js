const API_BASE = '/api';
const TOKEN_KEY = 'medcare_token';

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

export function fetchProducts({ q = '', category = '', rx = 'all' } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (category && category !== 'All') params.set('category', category);
  if (rx && rx !== 'all') params.set('rx', rx);
  const query = params.toString();
  return request(`/products${query ? `?${query}` : ''}`);
}

export function fetchProductDetail(medicineId) {
  return request(`/products/${medicineId}`);
}

export function fetchPrescriptions() {
  return request('/prescriptions');
}

export async function uploadPrescription(file, notes = '') {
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
  return request('/orders', {
    method: 'POST',
    body: JSON.stringify(orderPayload),
  });
}

export function fetchOrders() {
  return request('/orders');
}

export function fetchOrderById(orderId) {
  return request(`/orders/${orderId}`);
}

export function fetchPharmacistQueue() {
  return request('/pharmacist/queue');
}

export function reviewPrescription(prescriptionId, status, notes = '') {
  return request(`/pharmacist/prescriptions/${prescriptionId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, notes }),
  });
}

export function updateOrderFulfillmentStatus(orderId, status, note = '') {
  return request(`/pharmacist/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note }),
  });
}

export function updatePharmacistOrderItems(orderId, items) {
  return request(`/pharmacist/orders/${orderId}/items`, {
    method: 'PATCH',
    body: JSON.stringify({ items }),
  });
}

export function sendPharmacistClarification(orderId, message) {
  return request(`/pharmacist/orders/${orderId}/clarify`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export function approvePharmacistOrder(orderId, items) {
  return request(`/pharmacist/orders/${orderId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

export function restockInventoryBatch(batch_id, add_qty) {
  return request('/pharmacist/inventory/restock', {
    method: 'POST',
    body: JSON.stringify({ batch_id, add_qty }),
  });
}

export function addInventoryStock(payload) {
  return request('/pharmacist/inventory/add-stock', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function importInventoryCsv(csvText) {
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
  return request('/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ phone, otp }),
  });
}

export function loginWithPassword({ email, password, loginType = 'patient' }) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, loginType }),
  });
}

export function registerPatient({ name, phone, email, password }) {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, phone, email, password }),
  });
}

export function fetchCurrentUser() {
  return request('/auth/me');
}

export function fetchAccountOverview() {
  return request('/account');
}

export function updateAccountProfile(profileData) {
  return request('/account/profile', {
    method: 'PUT',
    body: JSON.stringify(profileData),
  });
}

export function addSavedAddress(addressData) {
  return request('/account/addresses', {
    method: 'POST',
    body: JSON.stringify(addressData),
  });
}

export function setDefaultSavedAddress(addressId) {
  return request(`/account/addresses/${addressId}/default`, {
    method: 'PATCH',
  });
}

export function deleteSavedAddress(addressId) {
  return request(`/account/addresses/${addressId}`, {
    method: 'DELETE',
  });
}
