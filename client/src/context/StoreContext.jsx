import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { fetchAccountOverview } from '../services/api.js';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const { user } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [rxFilter, setRxFilter] = useState('all'); // 'all' | 'otc' | 'rx'
  const [sortBy, setSortBy] = useState('featured'); // 'featured' | 'price_asc' | 'price_desc' | 'stock_desc'
  const [inStockOnly, setInStockOnly] = useState(false);

  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [latestOrderId, setLatestOrderId] = useState(null);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [activeDrawer, setActiveDrawer] = useState(null); // null | 'cart' | 'upload-rx'

  useEffect(() => {
    if (!user || user.role !== 'patient') {
      setSavedAddresses([]);
      setSelectedAddress(null);
      setLatestOrderId(null);
      return;
    }

    let active = true;
    fetchAccountOverview()
      .then((data) => {
        if (!active) return;
        const addrs = data.addresses || [];
        setSavedAddresses(addrs);
        const def = addrs.find((a) => a.is_default === 1) || addrs[0] || null;
        setSelectedAddress(def);
        const orders = data.orders || [];
        setLatestOrderId(orders.length > 0 ? orders[0].id : null);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user]);

  function toggleWishlist(medicineId) {
    setWishlistIds((prev) =>
      prev.includes(medicineId)
        ? prev.filter((id) => id !== medicineId)
        : [...prev, medicineId]
    );
  }

  function resetFilters() {
    setSearchQuery('');
    setSelectedCategory('All');
    setRxFilter('all');
    setSortBy('featured');
    setInStockOnly(false);
  }

  function openCartDrawer() {
    setActiveDrawer('cart');
  }

  function openUploadRxDrawer() {
    setActiveDrawer('upload-rx');
  }

  function closeDrawer() {
    setActiveDrawer(null);
  }

  return (
    <StoreContext.Provider
      value={{
        searchQuery,
        setSearchQuery,
        selectedCategory,
        setSelectedCategory,
        rxFilter,
        setRxFilter,
        sortBy,
        setSortBy,
        inStockOnly,
        setInStockOnly,
        resetFilters,
        savedAddresses,
        setSavedAddresses,
        selectedAddress,
        setSelectedAddress,
        latestOrderId,
        setLatestOrderId,
        wishlistIds,
        toggleWishlist,
        activeDrawer,
        openCartDrawer,
        openUploadRxDrawer,
        closeDrawer,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside a StoreProvider');
  }
  return ctx;
}
