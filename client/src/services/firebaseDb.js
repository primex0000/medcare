import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { firestoreDb } from '../firebase/config.js';
import { uploadToCloudinary } from './cloudinary.js';
import { INITIAL_MEDICINES } from '../firebase/seedCatalog.js';

const STORE_PICKUP_ADDRESS =
  'MedCare Pharmacy Store — 100 Feet Road, Indiranagar, Bengaluru 560038';

let seedPromise = null;

function nowIso() {
  return new Date().toISOString();
}

function getHsnCode(med) {
  if (Number(med.rx_required) === 1) return '300420';
  if (med.category === 'Medical Equipment & Devices') return '901890';
  if (med.category === 'First Aid & Surgical') return '300590';
  return '300490';
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read prescription file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Seed initial 31 medicines & 36 batches into Firestore if empty.
 */
export async function ensureFirestoreSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const medsSnap = await getDocs(collection(firestoreDb, 'medicines'));
      if (!medsSnap.empty) return;

      const batch = writeBatch(firestoreDb);
      for (const item of INITIAL_MEDICINES) {
        const medRef = doc(firestoreDb, 'medicines', String(item.id));
        const { batches, ...medFields } = item;
        batch.set(medRef, { ...medFields, created_at: nowIso() });

        for (const b of batches) {
          const batchId = `${item.id}_${b.batch_number}`;
          batch.set(doc(firestoreDb, 'batches', batchId), {
            id: batchId,
            medicine_id: item.id,
            batch_number: b.batch_number,
            expiry_date: b.expiry_date,
            stock_qty: Number(b.stock_qty),
            created_at: nowIso(),
          });
        }
      }
      await batch.commit();
    } catch {
      // Allow graceful fallback if Firestore rules block initial unauthenticated write
    } finally {
      seedPromise = null;
    }
  })();
  return seedPromise;
}

export async function ensureUserProfileDoc(firebaseUser, extra = {}) {
  const userRef = doc(firestoreDb, 'users', firebaseUser.uid);
  const existing = await getDoc(userRef);

  if (existing.exists()) {
    const data = existing.data();
    let resolvedRole = data.role || 'patient';
    if (extra.role === 'pharmacist' && resolvedRole !== 'pharmacist' && resolvedRole !== 'admin') {
      resolvedRole = 'pharmacist';
      await updateDoc(userRef, { role: 'pharmacist' });
    }
    return {
      id: firebaseUser.uid,
      uid: firebaseUser.uid,
      name: data.name || firebaseUser.displayName || 'MedCare User',
      username: data.username || '',
      email: data.email || firebaseUser.email || '',
      phone: data.phone || firebaseUser.phoneNumber || '',
      role: resolvedRole,
      profile: data.profile || {
        full_name: data.name || firebaseUser.displayName || 'MedCare User',
        age: null,
        relation: 'Self',
        address: '',
      },
    };
  }

  const cleanName =
    extra.name || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'MedCare Patient';
  const cleanUsername = (
    extra.username ||
    firebaseUser.email?.split('@')[0] ||
    firebaseUser.uid.slice(0, 8)
  )
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');

  const newUser = {
    uid: firebaseUser.uid,
    name: cleanName,
    username: cleanUsername,
    email: firebaseUser.email || '',
    phone: extra.phone || firebaseUser.phoneNumber || '',
    role: extra.role || 'patient',
    profile: {
      full_name: cleanName,
      age: null,
      relation: 'Self',
      address: '',
    },
    created_at: nowIso(),
  };

  await setDoc(userRef, newUser);
  return { id: firebaseUser.uid, ...newUser };
}

export async function resolveEmailForUsername(usernameOrEmail) {
  const raw = String(usernameOrEmail || '').trim();
  if (!raw) throw new Error('Username or email is required.');
  if (raw.includes('@')) return raw;

  const q = query(
    collection(firestoreDb, 'users'),
    where('username', '==', raw.toLowerCase())
  );
  const snap = await getDocs(q);
  if (!snap.empty) {
    const userDoc = snap.docs[0].data();
    if (userDoc.email) return userDoc.email;
  }
  return `${raw.toLowerCase()}@medcare.local`;
}

export async function fsFetchProducts({ q = '', category = '', rx = 'all' } = {}) {
  await ensureFirestoreSeeded();

  let medicines = [];
  const batchesByMed = new Map();

  try {
    const [medsSnap, batchesSnap] = await Promise.all([
      getDocs(collection(firestoreDb, 'medicines')),
      getDocs(collection(firestoreDb, 'batches')),
    ]);

    medicines = medsSnap.docs.map((d) => ({ ...d.data(), id: Number(d.data().id || d.id) }));
    batchesSnap.docs.forEach((d) => {
      const b = d.data();
      const medId = Number(b.medicine_id);
      if (!batchesByMed.has(medId)) batchesByMed.set(medId, []);
      batchesByMed.get(medId).push(b);
    });
  } catch {
    // Fallback to built-in catalog when Firestore rules are not yet published
  }

  if (medicines.length === 0) {
    medicines = INITIAL_MEDICINES.map(({ batches: _b, ...m }) => m);
    INITIAL_MEDICINES.forEach((item) => {
      batchesByMed.set(
        Number(item.id),
        (item.batches || []).map((b) => ({
          id: `${item.id}_${b.batch_number}`,
          medicine_id: item.id,
          ...b,
        }))
      );
    });
  }

  const saltLowest = new Map();
  for (const m of medicines) {
    const key = String(m.generic_salt || '').trim().toLowerCase();
    const price = Number(m.selling_price || 0);
    const prev = saltLowest.get(key) || { minPrice: price, variantCount: 0 };
    saltLowest.set(key, {
      minPrice: Math.min(prev.minPrice, price),
      variantCount: prev.variantCount + 1,
    });
  }

  const categories = Array.from(new Set(medicines.map((m) => m.category).filter(Boolean))).sort();

  const search = String(q).trim().toLowerCase();
  const catFilter = String(category).trim();
  const rxMode = String(rx).trim().toLowerCase();

  const enriched = medicines
    .filter((m) => {
      if (catFilter && catFilter !== 'All' && m.category !== catFilter) return false;
      if (rxMode === 'rx' && Number(m.rx_required) !== 1) return false;
      if (rxMode === 'otc' && Number(m.rx_required) !== 0) return false;
      if (!search) return true;
      return (
        m.name.toLowerCase().includes(search) ||
        m.generic_salt.toLowerCase().includes(search) ||
        m.category.toLowerCase().includes(search) ||
        m.manufacturer.toLowerCase().includes(search)
      );
    })
    .map((m) => {
      const medBatches = batchesByMed.get(m.id) || [];
      const totalStock = medBatches.reduce((sum, b) => sum + Number(b.stock_qty || 0), 0);
      const saltInfo = saltLowest.get(String(m.generic_salt || '').trim().toLowerCase());
      return {
        ...m,
        total_stock: totalStock,
        has_cheaper_substitute:
          Boolean(saltInfo) &&
          saltInfo.variantCount > 1 &&
          saltInfo.minPrice < Number(m.selling_price),
        cheapest_salt_price: saltInfo ? saltInfo.minPrice : Number(m.selling_price),
      };
    })
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  return { products: enriched, categories };
}

export async function fsFetchProductDetail(medicineId) {
  const numId = Number(medicineId);
  const { products } = await fsFetchProducts();
  const medicine = products.find((p) => p.id === numId);
  if (!medicine) throw new Error('Medicine not found.');

  let batches = [];
  try {
    const batchesSnap = await getDocs(
      query(collection(firestoreDb, 'batches'), where('medicine_id', '==', numId))
    );
    batches = batchesSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date)));
  } catch {
    const seedItem = INITIAL_MEDICINES.find((m) => Number(m.id) === numId);
    batches = (seedItem?.batches || []).map((b) => ({
      id: `${numId}_${b.batch_number}`,
      medicine_id: numId,
      ...b,
    }));
  }

  const saltKey = String(medicine.generic_salt || '').trim().toLowerCase();
  const currentPrice = Number(medicine.selling_price);
  const substitutes = products
    .filter((p) => p.id !== numId && String(p.generic_salt || '').trim().toLowerCase() === saltKey)
    .map((sub) => {
      const subPrice = Number(sub.selling_price);
      const savingsAmount = Number((currentPrice - subPrice).toFixed(2));
      const savingsPercent =
        currentPrice > 0 ? Math.round(((currentPrice - subPrice) / currentPrice) * 100) : 0;
      return {
        ...sub,
        is_cheaper: subPrice < currentPrice,
        savings_amount: savingsAmount,
        savings_percent: savingsPercent,
      };
    })
    .sort((a, b) => Number(a.selling_price) - Number(b.selling_price));

  return {
    medicine,
    batches,
    substitutes,
    cheaperSubstitutes: substitutes.filter((s) => s.is_cheaper),
  };
}

export async function fsFetchAccountOverview(user) {
  const userSnap = await getDoc(doc(firestoreDb, 'users', user.uid));
  const userData = userSnap.exists() ? userSnap.data() : user;

  const [addrSnap, rxSnap, orderSnap] = await Promise.all([
    getDocs(collection(firestoreDb, 'users', user.uid, 'addresses')),
    getDocs(query(collection(firestoreDb, 'prescriptions'), where('user_id', '==', user.uid))),
    getDocs(query(collection(firestoreDb, 'orders'), where('user_id', '==', user.uid))),
  ]);

  const addresses = addrSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(b.is_default || 0) - Number(a.is_default || 0));

  const prescriptions = rxSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  const orders = orderSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  return {
    user: { id: user.uid, ...userData },
    profile: userData.profile || null,
    addresses,
    prescriptions,
    orders,
  };
}

export async function fsUpdateAccountProfile(user, profileData) {
  const cleanName = String(profileData.full_name || profileData.name || '').trim();
  const userRef = doc(firestoreDb, 'users', user.uid);
  const nextProfile = {
    full_name: cleanName,
    age: profileData.age ? Number(profileData.age) : null,
    relation: profileData.relation || 'Self',
    address: String(profileData.address || '').trim(),
  };

  await setDoc(
    userRef,
    {
      name: String(profileData.name || cleanName).trim(),
      phone: String(profileData.phone || '').trim(),
      profile: nextProfile,
    },
    { merge: true }
  );

  const updatedSnap = await getDoc(userRef);
  const updated = updatedSnap.data();
  return {
    user: { id: user.uid, uid: user.uid, ...updated },
    profile: nextProfile,
  };
}

export async function fsAddSavedAddress(user, addressData) {
  const colRef = collection(firestoreDb, 'users', user.uid, 'addresses');
  const existing = await getDocs(colRef);
  const shouldBeDefault = Boolean(addressData.is_default) || existing.empty;

  if (shouldBeDefault && !existing.empty) {
    const batch = writeBatch(firestoreDb);
    existing.docs.forEach((d) => batch.update(d.ref, { is_default: 0 }));
    await batch.commit();
  }

  const newRef = doc(colRef);
  const record = {
    id: newRef.id,
    user_id: user.uid,
    label: addressData.label || 'Home',
    recipient_name: addressData.recipient_name,
    phone: addressData.phone,
    address_line: addressData.address_line,
    city: addressData.city,
    pincode: addressData.pincode,
    is_default: shouldBeDefault ? 1 : 0,
    created_at: nowIso(),
  };
  await setDoc(newRef, record);

  const allSnap = await getDocs(colRef);
  const addresses = allSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(b.is_default || 0) - Number(a.is_default || 0));
  return { address: record, addresses };
}

export async function fsSetDefaultAddress(user, addressId) {
  const colRef = collection(firestoreDb, 'users', user.uid, 'addresses');
  const snap = await getDocs(colRef);
  const batch = writeBatch(firestoreDb);
  snap.docs.forEach((d) => {
    batch.update(d.ref, { is_default: d.id === String(addressId) ? 1 : 0 });
  });
  await batch.commit();

  const updated = await getDocs(colRef);
  return {
    addresses: updated.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => Number(b.is_default || 0) - Number(a.is_default || 0)),
  };
}

export async function fsDeleteSavedAddress(user, addressId) {
  await deleteDoc(doc(firestoreDb, 'users', user.uid, 'addresses', String(addressId)));
  const updated = await getDocs(collection(firestoreDb, 'users', user.uid, 'addresses'));
  return {
    addresses: updated.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => Number(b.is_default || 0) - Number(a.is_default || 0)),
  };
}

export async function fsFetchPrescriptions(user) {
  const snap = await getDocs(
    query(collection(firestoreDb, 'prescriptions'), where('user_id', '==', user.uid))
  );
  return {
    prescriptions: snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
  };
}

export async function fsUploadPrescription(user, file, notes = '') {
  const uploaded = await uploadToCloudinary(file, 'medcare/prescriptions');

  const rxId = String(Date.now());
  const rxDoc = {
    id: rxId,
    user_id: user.uid,
    patient_name: user.name || 'Patient',
    patient_phone: user.phone || '',
    patient_email: user.email || '',
    file_url: uploaded.url,
    file_name: file.name,
    notes: String(notes || '').trim(),
    status: 'pending',
    created_at: nowIso(),
  };

  await setDoc(doc(firestoreDb, 'prescriptions', rxId), rxDoc);
  return { prescription: rxDoc };
}

export async function fsCreateOrder(user, { items, delivery_type = 'delivery', address = '', prescription_id }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Cart is empty. Add at least one medicine.');
  }

  const resolvedAddress =
    delivery_type === 'pickup' ? STORE_PICKUP_ADDRESS : String(address || '').trim();
  if (delivery_type === 'delivery' && !resolvedAddress) {
    throw new Error('Please select or enter a delivery address.');
  }

  const { products } = await fsFetchProducts();
  const medById = new Map(products.map((m) => [m.id, m]));

  const resolvedItems = [];
  let anyRxRequired = false;
  let totalAmount = 0;

  for (const raw of items) {
    const medId = Number(raw.medicine_id ?? raw.id);
    const qty = Number(raw.qty);
    const med = medById.get(medId);
    if (!med) throw new Error(`Medicine #${medId} not found.`);
    if (med.total_stock < qty) {
      throw new Error(`Insufficient stock for ${med.name}. Available: ${med.total_stock}.`);
    }
    if (Number(med.rx_required) === 1) anyRxRequired = true;

    const batchesSnap = await getDocs(
      query(collection(firestoreDb, 'batches'), where('medicine_id', '==', medId))
    );
    const sortedBatches = batchesSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((b) => Number(b.stock_qty) > 0)
      .sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date)));

    const primaryBatch = sortedBatches[0] || null;
    totalAmount += Number(med.selling_price) * qty;
    resolvedItems.push({
      medicine_id: med.id,
      name: med.name,
      generic_salt: med.generic_salt,
      pack_size: med.pack_size,
      category: med.category,
      dosage_tag: med.dosage_tag,
      image_url: med.image_url || null,
      batch_number: primaryBatch?.batch_number || 'STD-01',
      expiry_date: primaryBatch?.expiry_date || '',
      hsn_code: getHsnCode(med),
      qty,
      mrp: Number(med.mrp),
      unit_price: Number(med.selling_price),
      rx_required: Number(med.rx_required) === 1,
    });
  }

  let linkedRx = null;
  if (anyRxRequired) {
    if (!prescription_id) {
      throw new Error('Rx Required: Please upload or select a prescription before placing order.');
    }
    const rxSnap = await getDoc(doc(firestoreDb, 'prescriptions', String(prescription_id)));
    if (!rxSnap.exists()) throw new Error('Selected prescription was not found.');
    linkedRx = rxSnap.data();
  } else if (prescription_id) {
    const rxSnap = await getDoc(doc(firestoreDb, 'prescriptions', String(prescription_id)));
    if (rxSnap.exists()) linkedRx = rxSnap.data();
  }

  const shouldDeductNow = !anyRxRequired || linkedRx?.status === 'approved';
  const initialStatus = anyRxRequired
    ? linkedRx?.status === 'approved'
      ? 'approved'
      : 'awaiting_rx_review'
    : 'pending';

  if (shouldDeductNow) {
    await adjustBatchesFefo(resolvedItems, 'deduct');
  }

  const orderId = String(Date.now());
  const orderDoc = {
    id: orderId,
    user_id: user.uid,
    patient_name: user.name || 'MedCare Patient',
    patient_phone: user.phone || '',
    patient_email: user.email || '',
    prescription_id: linkedRx ? linkedRx.id : null,
    prescription_status: linkedRx ? linkedRx.status : null,
    prescription_notes: linkedRx ? linkedRx.notes : null,
    prescription_file_url: linkedRx ? linkedRx.file_url : null,
    items: resolvedItems,
    delivery_type,
    address: resolvedAddress,
    total_amount: Number(totalAmount.toFixed(2)),
    status: initialStatus,
    clarification_note: null,
    stock_deducted: shouldDeductNow,
    created_at: nowIso(),
  };

  await setDoc(doc(firestoreDb, 'orders', orderId), orderDoc);
  return { order: orderDoc };
}

async function adjustBatchesFefo(items, mode) {
  await runTransaction(firestoreDb, async (tx) => {
    for (const item of items) {
      const qty = Number(item.qty || 0);
      const medId = Number(item.medicine_id);
      if (qty <= 0) continue;

      const batchesSnap = await getDocs(
        query(collection(firestoreDb, 'batches'), where('medicine_id', '==', medId))
      );
      const batchDocs = batchesSnap.docs
        .map((d) => ({ ref: d.ref, ...d.data() }))
        .sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date)));

      if (mode === 'deduct') {
        let remaining = qty;
        for (const b of batchDocs) {
          if (remaining <= 0) break;
          const avail = Number(b.stock_qty || 0);
          if (avail <= 0) continue;
          const take = Math.min(remaining, avail);
          tx.update(b.ref, { stock_qty: avail - take });
          remaining -= take;
        }
        if (remaining > 0) {
          throw new Error(`Insufficient stock for ${item.name}.`);
        }
      } else if (mode === 'restore') {
        const target =
          batchDocs.find((b) => b.batch_number === item.batch_number) || batchDocs[0];
        if (target) {
          tx.update(target.ref, { stock_qty: Number(target.stock_qty || 0) + qty });
        }
      }
    }
  });
}

export async function fsFetchOrderById(orderId) {
  const snap = await getDoc(doc(firestoreDb, 'orders', String(orderId)));
  if (!snap.exists()) throw new Error('Order not found.');
  return { order: { id: snap.id, ...snap.data() } };
}

export async function fsFetchPharmacistQueue() {
  const [{ products }, batchesSnap, ordersSnap, rxSnap] = await Promise.all([
    fsFetchProducts(),
    getDocs(collection(firestoreDb, 'batches')),
    getDocs(collection(firestoreDb, 'orders')),
    getDocs(collection(firestoreDb, 'prescriptions')),
  ]);

  const medById = new Map(products.map((m) => [m.id, m]));
  const subsBySalt = new Map();
  for (const m of products) {
    const k = String(m.generic_salt || '').trim().toLowerCase();
    if (!subsBySalt.has(k)) subsBySalt.set(k, []);
    subsBySalt.get(k).push(m);
  }

  const orders = ordersSnap.docs
    .map((d) => {
      const o = d.data();
      const enrichedItems = (o.items || []).map((item) => {
        const med = medById.get(Number(item.medicine_id));
        const k = String(item.generic_salt || med?.generic_salt || '').trim().toLowerCase();
        const substitutes = (subsBySalt.get(k) || [])
          .filter((s) => s.id !== Number(item.medicine_id))
          .map((s) => ({
            id: s.id,
            name: s.name,
            generic_salt: s.generic_salt,
            pack_size: s.pack_size,
            category: s.category,
            dosage_tag: s.dosage_tag,
            image_url: s.image_url,
            selling_price: Number(s.selling_price),
            mrp: Number(s.mrp),
            rx_required: Number(s.rx_required) === 1,
            live_stock: s.total_stock,
          }));
        return {
          ...item,
          live_stock: med ? med.total_stock : 0,
          substitutes,
        };
      });
      return { id: d.id, ...o, items: enrichedItems };
    })
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  const inventory = batchesSnap.docs
    .map((d) => {
      const b = d.data();
      const med = medById.get(Number(b.medicine_id));
      return {
        batch_id: d.id,
        batch_number: b.batch_number,
        expiry_date: b.expiry_date,
        stock_qty: Number(b.stock_qty || 0),
        medicine_id: Number(b.medicine_id),
        medicine_name: med?.name || `Item #${b.medicine_id}`,
        generic_salt: med?.generic_salt || '',
        pack_size: med?.pack_size || '',
        category: med?.category || 'General',
        dosage_tag: med?.dosage_tag || 'Pack',
        image_url: med?.image_url || null,
        rx_required: med?.rx_required || 0,
        mrp: med?.mrp || 0,
        selling_price: med?.selling_price || 0,
      };
    })
    .sort((a, b) => a.stock_qty - b.stock_qty);

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() + 365);
  const expiringCutoffIso = cutoffDate.toISOString().slice(0, 10);

  const lowStockBatchesCount = inventory.filter((b) => b.stock_qty < 50).length;
  const expiringSoonBatchesCount = inventory.filter(
    (b) => b.expiry_date && b.expiry_date <= expiringCutoffIso
  ).length;
  const alertBatchesCount = inventory.filter(
    (b) => b.stock_qty < 50 || (b.expiry_date && b.expiry_date <= expiringCutoffIso)
  ).length;

  return {
    orders,
    prescriptions: rxSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    inventory,
    catalog: products,
    stats: {
      pendingReviewCount: orders.filter((o) => ['awaiting_rx_review', 'pending'].includes(o.status))
        .length,
      clarificationNeededCount: orders.filter((o) => o.status === 'clarification_needed').length,
      readyToPackCount: orders.filter((o) => ['approved', 'packed'].includes(o.status)).length,
      lowStockBatchesCount,
      expiringSoonBatchesCount,
      alertBatchesCount,
      expiringCutoffIso,
    },
  };
}

export async function fsUpdateOrderItems(orderId, rawItems) {
  const { products } = await fsFetchProducts();
  const medById = new Map(products.map((m) => [m.id, m]));
  let totalAmount = 0;

  const resolvedItems = rawItems.map((raw) => {
    const med = medById.get(Number(raw.medicine_id));
    if (!med) throw new Error('Medicine not found.');
    const qty = Number(raw.qty || 1);
    totalAmount += Number(med.selling_price) * qty;
    return {
      medicine_id: med.id,
      name: med.name,
      generic_salt: med.generic_salt,
      pack_size: med.pack_size,
      category: med.category,
      dosage_tag: med.dosage_tag,
      image_url: med.image_url || null,
      batch_number: 'FEFO',
      expiry_date: '',
      hsn_code: getHsnCode(med),
      qty,
      mrp: Number(med.mrp),
      unit_price: Number(med.selling_price),
      rx_required: Number(med.rx_required) === 1,
    };
  });

  await updateDoc(doc(firestoreDb, 'orders', String(orderId)), {
    items: resolvedItems,
    total_amount: Number(totalAmount.toFixed(2)),
  });
  return fsFetchOrderById(orderId);
}

export async function fsSendClarification(orderId, message) {
  await updateDoc(doc(firestoreDb, 'orders', String(orderId)), {
    status: 'clarification_needed',
    clarification_note: String(message || '').trim(),
  });
  return fsFetchOrderById(orderId);
}

export async function fsApproveOrder(orderId, items) {
  const orderRef = doc(firestoreDb, 'orders', String(orderId));
  const snap = await getDoc(orderRef);
  if (!snap.exists()) throw new Error('Order not found.');
  const order = snap.data();

  if (items) {
    await fsUpdateOrderItems(orderId, items);
  }
  const latestSnap = await getDoc(orderRef);
  const latest = latestSnap.data();

  if (!latest.stock_deducted) {
    await adjustBatchesFefo(latest.items || [], 'deduct');
  }

  await updateDoc(orderRef, {
    status: 'approved',
    stock_deducted: true,
    clarification_note: null,
  });

  if (order.prescription_id) {
    await updateDoc(doc(firestoreDb, 'prescriptions', String(order.prescription_id)), {
      status: 'approved',
    }).catch(() => {});
  }

  return fsFetchOrderById(orderId);
}

export async function fsUpdateOrderStatus(orderId, status, note = '') {
  const orderRef = doc(firestoreDb, 'orders', String(orderId));
  const snap = await getDoc(orderRef);
  if (!snap.exists()) throw new Error('Order not found.');
  const order = snap.data();

  const willCancelOrReject = ['rejected', 'cancelled'].includes(status);
  const willFulfill = ['approved', 'packed', 'dispatched', 'delivered'].includes(status);
  let nextDeducted = Boolean(order.stock_deducted);

  if (nextDeducted && willCancelOrReject) {
    await adjustBatchesFefo(order.items || [], 'restore');
    nextDeducted = false;
  } else if (!nextDeducted && willFulfill) {
    await adjustBatchesFefo(order.items || [], 'deduct');
    nextDeducted = true;
  }

  await updateDoc(orderRef, {
    status,
    stock_deducted: nextDeducted,
    ...(note ? { clarification_note: note } : {}),
  });
  return fsFetchOrderById(orderId);
}

export async function fsRestockBatch(batchId, addQty) {
  const ref = doc(firestoreDb, 'batches', String(batchId));
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Batch not found.');
  const nextQty = Number(snap.data().stock_qty || 0) + Number(addQty);
  await updateDoc(ref, { stock_qty: nextQty });
  return { batch: { id: snap.id, ...snap.data(), stock_qty: nextQty } };
}

export async function fsAddInventoryStock(payload) {
  let medId = Number(payload.medicine_id);
  if (!medId) {
    medId = Date.now();
    await setDoc(doc(firestoreDb, 'medicines', String(medId)), {
      id: medId,
      name: String(payload.name || '').trim(),
      generic_salt: String(payload.generic_salt || '').trim(),
      manufacturer: String(payload.manufacturer || 'MedCare Pharmacy').trim(),
      pack_size: String(payload.pack_size || '1 Pack').trim(),
      category: String(payload.category || 'Pain & Fever').trim(),
      rx_required: payload.rx_required ? 1 : 0,
      dosage_tag: String(payload.dosage_tag || 'Tablet').trim(),
      storage_tag: 'Cool & dry place',
      mrp: Number(payload.mrp),
      selling_price: Number(payload.selling_price),
      image_url: payload.image_url ? String(payload.image_url).trim() : null,
      created_at: nowIso(),
    });
  }

  const batchNo = String(payload.batch_number || '').trim().toUpperCase();
  const batchId = `${medId}_${batchNo}`;
  const batchRef = doc(firestoreDb, 'batches', batchId);
  const existingBatch = await getDoc(batchRef);
  const nextQty =
    (existingBatch.exists() ? Number(existingBatch.data().stock_qty || 0) : 0) +
    Number(payload.stock_qty);

  const batchData = {
    id: batchId,
    medicine_id: medId,
    batch_number: batchNo,
    expiry_date: payload.expiry_date,
    stock_qty: nextQty,
    created_at: nowIso(),
  };
  await setDoc(batchRef, batchData);
  return { medicine_id: medId, batch: batchData };
}

export async function fsImportInventoryCsv(csvText) {
  const lines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) throw new Error('CSV must contain a header row and at least one data row.');

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const { products } = await fsFetchProducts();
  const byName = new Map(products.map((p) => [p.name.toLowerCase(), p]));

  let count = 0;
  for (const line of lines.slice(1)) {
    const vals = line.split(',').map((v) => v.trim());
    const row = {};
    headers.forEach((h, i) => {
      row[h] = vals[i] ?? '';
    });
    const existing = byName.get(String(row.name || '').toLowerCase());
    await fsAddInventoryStock({
      medicine_id: existing?.id || null,
      name: row.name,
      generic_salt: row.generic_salt,
      manufacturer: row.manufacturer,
      pack_size: row.pack_size,
      category: row.category,
      rx_required: row.rx_required === '1' || row.rx_required === 'true',
      dosage_tag: row.dosage_tag,
      mrp: row.mrp,
      selling_price: row.selling_price || row.mrp,
      batch_number: row.batch_number,
      expiry_date: row.expiry_date,
      stock_qty: row.stock_qty,
    });
    count += 1;
  }
  return { importedCount: count };
}
