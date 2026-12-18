import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';

const CART_STORAGE_KEY = 'medcare_cart';
const CART_RX_STORAGE_KEY = 'medcare_cart_rx';
const CartContext = createContext(null);

function loadStoredCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredRx() {
  try {
    const raw = localStorage.getItem(CART_RX_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function CartProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const prevUserIdRef = useRef(undefined);
  const [items, setItems] = useState(loadStoredCart);
  const [attachedPrescription, setAttachedPrescription] = useState(loadStoredRx);
  const [pendingRxAction, setPendingRxAction] = useState(null);
  const [toast, setToast] = useState(null);

  // Clear cart when user signs out or switches accounts so items never leak between accounts
  useEffect(() => {
    if (authLoading) return;
    const currentId = user?.id || null;
    if (currentId === null && prevUserIdRef.current !== undefined) {
      setItems([]);
      setAttachedPrescription(null);
      localStorage.removeItem(CART_STORAGE_KEY);
      localStorage.removeItem(CART_RX_STORAGE_KEY);
    } else if (prevUserIdRef.current && currentId && prevUserIdRef.current !== currentId) {
      setItems([]);
      setAttachedPrescription(null);
      localStorage.removeItem(CART_STORAGE_KEY);
      localStorage.removeItem(CART_RX_STORAGE_KEY);
    }
    prevUserIdRef.current = currentId;
  }, [user?.id, authLoading]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    if (attachedPrescription) {
      localStorage.setItem(CART_RX_STORAGE_KEY, JSON.stringify(attachedPrescription));
    } else {
      localStorage.removeItem(CART_RX_STORAGE_KEY);
    }
  }, [attachedPrescription]);

  const showToast = useCallback((message) => {
    setToast({ id: Date.now(), message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const commitAddToCart = useCallback(
    (medicine, quantity = 1) => {
      if (!medicine || !medicine.id) return;
      const maxStock = Number(medicine.total_stock ?? 99);
      if (maxStock <= 0) return;

      setItems((prev) => {
        const existing = prev.find((entry) => entry.id === medicine.id);
        if (existing) {
          const nextQty = Math.min(maxStock, existing.qty + quantity);
          return prev.map((entry) =>
            entry.id === medicine.id ? { ...entry, qty: nextQty } : entry
          );
        }

        return [
          ...prev,
          {
            id: medicine.id,
            name: medicine.name,
            generic_salt: medicine.generic_salt,
            manufacturer: medicine.manufacturer,
            pack_size: medicine.pack_size,
            category: medicine.category,
            dosage_tag: medicine.dosage_tag,
            image_url: medicine.image_url || null,
            rx_required: Boolean(medicine.rx_required),
            mrp: Number(medicine.mrp),
            selling_price: Number(medicine.selling_price),
            total_stock: maxStock,
            qty: Math.min(maxStock, Math.max(1, quantity)),
          },
        ];
      });

      showToast(`Added ${medicine.name} to your cart`);
    },
    [showToast]
  );

  /**
   * Gatekeep Rx-required medicines: require an uploaded/selected prescription
   * before adding to cart (or allow user to attach one right inside the prompt).
   */
  const addToCart = useCallback(
    (medicine, quantity = 1) => {
      if (!medicine || !medicine.id) return;
      const maxStock = Number(medicine.total_stock ?? 99);
      if (maxStock <= 0) return;

      if (Boolean(medicine.rx_required) && !attachedPrescription?.id) {
        setPendingRxAction({ medicine, quantity });
        return;
      }

      commitAddToCart(medicine, quantity);
    },
    [attachedPrescription, commitAddToCart]
  );

  const confirmPendingRx = useCallback(
    (prescription) => {
      if (prescription) {
        setAttachedPrescription(prescription);
      }
      if (pendingRxAction?.medicine) {
        commitAddToCart(pendingRxAction.medicine, pendingRxAction.quantity || 1);
      }
      setPendingRxAction(null);
    },
    [pendingRxAction, commitAddToCart]
  );

  const cancelPendingRx = useCallback(() => {
    setPendingRxAction(null);
  }, []);

  const updateQuantity = useCallback((medicineId, nextQty) => {
    setItems((prev) => {
      if (nextQty <= 0) {
        return prev.filter((entry) => entry.id !== medicineId);
      }
      return prev.map((entry) => {
        if (entry.id !== medicineId) return entry;
        const clamped = Math.min(entry.total_stock || 99, nextQty);
        return { ...entry, qty: clamped };
      });
    });
  }, []);

  const removeFromCart = useCallback((medicineId) => {
    setItems((prev) => prev.filter((entry) => entry.id !== medicineId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setAttachedPrescription(null);
  }, []);

  const summary = useMemo(() => {
    const totalItems = items.reduce((sum, item) => sum + item.qty, 0);
    const subtotal = items.reduce((sum, item) => sum + item.selling_price * item.qty, 0);
    const totalMrp = items.reduce((sum, item) => sum + item.mrp * item.qty, 0);
    const hasRxItems = items.some((item) => item.rx_required);
    return { totalItems, subtotal, totalMrp, hasRxItems };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        ...summary,
        attachedPrescription,
        setAttachedPrescription,
        pendingRxAction,
        confirmPendingRx,
        cancelPendingRx,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        toast,
        dismissToast: () => setToast(null),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside a CartProvider');
  }
  return ctx;
}
