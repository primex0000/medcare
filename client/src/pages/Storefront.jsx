import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { fetchProducts } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import MedicineDetailModal from '../components/MedicineDetailModal.jsx';
import MedicineImage from '../components/MedicineImage.jsx';
import { useHorizontalScroll } from '../hooks/useHorizontalScroll.js';

function formatPrice(val) {
  return `₹${Number(val || 0).toFixed(2)}`;
}

export default function Storefront() {
  const { user } = useAuth();
  const { items: cartItems, attachedPrescription, addToCart, updateQuantity } = useCart();
  const {
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    rxFilter,
    setRxFilter,
    sortBy,
    setSortBy,
    resetFilters,
    latestOrderId,
    openUploadRxDrawer,
  } = useStore();

  const [catalog, setCatalog] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedMedicineId, setSelectedMedicineId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchProducts()
      .then((data) => {
        if (!active) return;
        setCatalog(data.products || []);
        setCategories(data.categories || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const featuredHighlights = useMemo(
    () =>
      catalog
        .filter(
          (med) =>
            med.category === 'Medical Equipment & Devices' ||
            med.category === 'First Aid & Surgical' ||
            med.category === 'Vitamins & Supplements'
        )
        .slice(0, 8),
    [catalog]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = catalog.filter((med) => {
      if (selectedCategory !== 'All' && med.category !== selectedCategory) {
        return false;
      }
      if (rxFilter === 'rx' && med.rx_required !== 1) {
        return false;
      }
      if (rxFilter === 'otc' && med.rx_required !== 0) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        med.name.toLowerCase().includes(q) ||
        med.generic_salt.toLowerCase().includes(q) ||
        med.category.toLowerCase().includes(q) ||
        med.manufacturer.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => Number(a.selling_price) - Number(b.selling_price));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.selling_price) - Number(a.selling_price));
    }
    return list;
  }, [catalog, searchQuery, selectedCategory, rxFilter, sortBy]);

  function getCartEntry(medicineId) {
    return cartItems.find((entry) => entry.id === medicineId);
  }

  const isStaff = user && ['pharmacist', 'admin'].includes(user.role);
  const hasActiveFilter =
    Boolean(searchQuery) ||
    selectedCategory !== 'All' ||
    rxFilter !== 'all' ||
    sortBy !== 'featured';

  const categoryScroll = useHorizontalScroll([categories.length]);
  const featuredScroll = useHorizontalScroll([
    featuredHighlights.length,
    hasActiveFilter,
    loading,
  ]);

  return (
    <div className="space-y-6 pb-8">
      {/* Compact Forest-Green Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1B4332] to-[#234E3A] px-6 py-6 text-white shadow-sm sm:px-8 sm:py-7">
        <svg
          viewBox="0 0 240 240"
          fill="none"
          className="pointer-events-none absolute -bottom-10 -right-8 h-52 w-52 text-white/10"
          aria-hidden="true"
        >
          <path d="M145 25v175M57 112h175" stroke="currentColor" strokeWidth="18" strokeLinecap="round" />
          <path
            d="M35 198c24-68 72-112 142-128-18 68-66 116-142 128Z"
            fill="currentColor"
            opacity="0.45"
          />
        </svg>

        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold text-emerald-50 ring-1 ring-white/20">
              MedCare Pharmacy • Licensed Online &amp; Retail Store
            </span>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Your Care, Simplified.
            </h1>
            <p className="mt-1.5 text-sm text-emerald-50/90">
              Browse genuine OTC essentials, medical devices, or upload your prescription for fast
              pharmacist verification. Tap any medicine to compare same-salt alternatives.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {isStaff ? (
              <Link
                to="/pharmacist"
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-[#1B4332] shadow-sm transition-colors hover:bg-[#E3EDE6]"
              >
                Open Staff Counter
              </Link>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={openUploadRxDrawer}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-[#1B4332] shadow-sm transition-colors hover:bg-[#E3EDE6]"
              >
                + Upload Prescription
              </motion.button>
            )}
            {!isStaff && (
              <Link
                to={latestOrderId ? `/orders/${latestOrderId}` : '/account?tab=orders'}
                className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                {latestOrderId ? `Track Order #${latestOrderId}` : 'Order Status'}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Swipeable Category Strip + Gliding Active Pill */}
      <section className="space-y-3 rounded-2xl border border-[#DCE4DE] bg-white p-4 shadow-xs">
        <LayoutGroup id="storefront-filters">
          <div className="flex items-center justify-between gap-2">
            <div
              {...categoryScroll.stripProps}
              className={`no-scrollbar flex flex-1 select-none gap-2 overflow-x-auto pb-1 touch-pan-x ${
                categoryScroll.isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab scroll-smooth snap-x snap-mandatory'
              }`}
            >
              {['All', ...categories].map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`relative shrink-0 snap-start rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-white'
                        : 'bg-[#F7F8F5] text-[#48564E] hover:bg-[#E3EDE6] hover:text-[#1B4332]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activeCategoryPill"
                        transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#1B4332]"
                      />
                    )}
                    <span className="relative z-10">
                      {category === 'All' ? 'All Categories' : category}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF1EE] pt-3">
            {/* Rx / OTC Gliding Segmented Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'otc', label: 'OTC Only' },
                { id: 'rx', label: 'Rx Required' },
              ].map((opt) => {
                const active = rxFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRxFilter(opt.id)}
                    className={`relative rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-[#1B4332]'
                        : 'text-[#5D6B63] hover:bg-[#F7F8F5] hover:text-[#141A17]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activeRxPill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#E3EDE6] ring-1 ring-[#1B4332]/25"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}

              {attachedPrescription && (
                <span className="ml-1 rounded-full bg-[#E3EDE6] px-3 py-1 text-[11px] font-semibold text-[#1B4332]">
                  ✓ Rx #RX-{String(attachedPrescription.id).padStart(4, '0')} attached
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="text-[#5D6B63]">
                <strong className="text-[#141A17]">{filteredProducts.length}</strong> of{' '}
                {catalog.length} items
              </span>

              <select
                aria-label="Sort medicines"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-1.5 text-xs font-semibold text-[#141A17] focus:border-[#1B4332] focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    resetFilters();
                  }}
                  className="font-semibold text-[#1B4332] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </LayoutGroup>
      </section>

      {/* Swipeable Wellness & Medical Equipment Strip (shown on unfiltered view) */}
      {!loading && !hasActiveFilter && featuredHighlights.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold tracking-tight text-[#141A17]">
              Featured Devices &amp; Daily Care
            </h2>
            <div className="flex items-center gap-2">
              <span className="hidden text-[11px] font-medium text-[#5D6B63] sm:inline">
                Swipe or drag
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => featuredScroll.scrollByAmount(-320)}
                  disabled={!featuredScroll.canScrollLeft}
                  aria-label="Scroll featured items left"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE4DE] bg-white text-xs font-bold text-[#141A17] shadow-2xs transition-colors hover:bg-[#E3EDE6] hover:text-[#1B4332] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => featuredScroll.scrollByAmount(320)}
                  disabled={!featuredScroll.canScrollRight}
                  aria-label="Scroll featured items right"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE4DE] bg-white text-xs font-bold text-[#141A17] shadow-2xs transition-colors hover:bg-[#E3EDE6] hover:text-[#1B4332] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  →
                </button>
              </div>
            </div>
          </div>

          <div
            {...featuredScroll.stripProps}
            onDragStart={(e) => e.preventDefault()}
            className={`no-scrollbar flex select-none gap-3 overflow-x-auto pb-1 touch-pan-x ${
              featuredScroll.isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab scroll-smooth snap-x snap-mandatory'
            }`}
          >
            {featuredHighlights.map((item) => (
              <motion.div
                key={`featured-${item.id}`}
                whileHover={featuredScroll.isDragging ? undefined : { y: -3 }}
                whileTap={featuredScroll.isDragging ? undefined : { scale: 0.98 }}
                onClick={() => setSelectedMedicineId(item.id)}
                className="flex w-64 shrink-0 snap-start items-center gap-3 rounded-2xl border border-[#DCE4DE] bg-white p-3 shadow-xs transition-shadow hover:shadow-md"
              >
                <MedicineImage
                  src={item.image_url}
                  name={item.name}
                  category={item.category}
                  dosageTag={item.dosage_tag}
                  className="pointer-events-none h-16 w-16 shrink-0 rounded-xl border border-[#E6ECE8]"
                  imgClassName="h-full w-full object-contain p-1"
                />
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-[#E3EDE6] px-2 py-0.5 text-[9px] font-bold text-[#1B4332]">
                    {item.category === 'Medical Equipment & Devices' ? 'Device' : 'OTC Care'}
                  </span>
                  <p className="mt-1 line-clamp-1 text-xs font-extrabold text-[#141A17]">
                    {item.name}
                  </p>
                  <p className="text-xs font-bold text-[#1B4332]">
                    {formatPrice(item.selling_price)}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F5C6C6] bg-[#FDECEC] px-4 py-3 text-sm text-[#9E2A2B]"
        >
          Failed to load medicines: {error}
        </div>
      )}

      {/* Staggered Clean Product Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div
              key={n}
              className="h-72 animate-pulse rounded-2xl border border-[#DDE5DF] bg-white p-4"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#C7D4CA] bg-white p-12 text-center">
          <p className="text-base font-bold text-[#141A17]">
            No medicines match your current search.
          </p>
          <p className="mt-1 text-sm text-[#5D6B63]">
            Try searching by active salt (e.g. Amoxycillin, Paracetamol) or reset filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              resetFilters();
            }}
            className="mt-4 rounded-full bg-[#1B4332] px-5 py-2 text-xs font-semibold text-white hover:bg-[#234E3A]"
          >
            Show All Medicines
          </button>
        </div>
      ) : (
        <motion.div
          layout
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          <AnimatePresence mode="popLayout">
            {filteredProducts.map((med, idx) => {
              const cartEntry = getCartEntry(med.id);
              const discountPct =
                Number(med.mrp) > Number(med.selling_price)
                  ? Math.round(
                      ((Number(med.mrp) - Number(med.selling_price)) / Number(med.mrp)) * 100
                    )
                  : 0;
              const outOfStock = Number(med.total_stock || 0) <= 0;

              return (
                <motion.article
                  key={med.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{
                    duration: 0.22,
                    delay: Math.min(idx * 0.02, 0.24),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={{ y: -4 }}
                  onClick={() => setSelectedMedicineId(med.id)}
                  className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[#DCE4DE] bg-white p-4 shadow-xs transition-shadow duration-200 hover:border-[#B5CBB9] hover:shadow-md"
                >
                  <div>
                    {/* Clean Product Image Container + Rx/OTC/Device Badge */}
                    <div className="relative overflow-hidden rounded-xl border border-[#E6ECE8] bg-[#F4F7F4]">
                      <MedicineImage
                        src={med.image_url}
                        name={med.name}
                        category={med.category}
                        dosageTag={med.dosage_tag}
                        className="h-44 w-full"
                        imgClassName="h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                      />

                      <span
                        className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-xs ${
                          med.rx_required === 1
                            ? 'bg-[#FDECEC] text-[#9E2A2B] ring-1 ring-[#F5C6C6]'
                            : 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]'
                        }`}
                      >
                        {med.rx_required === 1
                          ? 'Rx Required'
                          : med.category === 'Medical Equipment & Devices' ||
                              med.dosage_tag === 'Medical Device'
                            ? 'Medical Device'
                            : 'OTC'}
                      </span>

                      {outOfStock && (
                        <span className="absolute right-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-[#9E2A2B] ring-1 ring-[#F5C6C6]">
                          Out of stock
                        </span>
                      )}
                    </div>

                    {/* Clean Brand Name, Active Salt, Pack Size */}
                    <div className="mt-3.5">
                      <h2 className="line-clamp-1 text-base font-extrabold text-[#141A17] group-hover:text-[#1B4332]">
                        {med.name}
                      </h2>
                      <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[#48564E]">
                        {med.generic_salt}
                      </p>
                      <p className="mt-1 text-[11px] text-[#6B7A72]">{med.pack_size}</p>
                    </div>
                  </div>

                  {/* Price + Quick Add / Stepper */}
                  <div
                    className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0F3F1] pt-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-lg font-extrabold text-[#141A17]">
                          {formatPrice(med.selling_price)}
                        </span>
                        {discountPct > 0 && (
                          <span className="rounded-full bg-[#E3EDE6] px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                            -{discountPct}%
                          </span>
                        )}
                      </div>
                      {discountPct > 0 && (
                        <span className="block text-[11px] text-[#7D8A82] line-through">
                          MRP {formatPrice(med.mrp)}
                        </span>
                      )}
                    </div>

                    {outOfStock ? (
                      <span className="rounded-full bg-[#F3F5F2] px-3 py-1.5 text-[11px] font-semibold text-[#7D8A82]">
                        Sold Out
                      </span>
                    ) : cartEntry ? (
                      <div className="inline-flex items-center rounded-full border border-[#1B4332] bg-[#E3EDE6]">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.88 }}
                          onClick={() => updateQuantity(med.id, cartEntry.qty - 1)}
                          className="rounded-l-full px-2.5 py-1 text-sm font-bold text-[#1B4332] hover:bg-[#D4E4D9]"
                          aria-label={`Decrease ${med.name} quantity`}
                        >
                          −
                        </motion.button>
                        <span className="min-w-[1.5rem] text-center text-xs font-extrabold text-[#141A17]">
                          {cartEntry.qty}
                        </span>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.88 }}
                          onClick={() => updateQuantity(med.id, cartEntry.qty + 1)}
                          disabled={cartEntry.qty >= med.total_stock}
                          className="rounded-r-full px-2.5 py-1 text-sm font-bold text-[#1B4332] hover:bg-[#D4E4D9] disabled:opacity-40"
                          aria-label={`Increase ${med.name} quantity`}
                        >
                          +
                        </motion.button>
                      </div>
                    ) : (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        onClick={() => addToCart(med, 1)}
                        aria-label={`Add ${med.name} to cart`}
                        title={
                          med.rx_required === 1 && !attachedPrescription?.id
                            ? 'Upload Rx & Add to Cart'
                            : 'Add to Cart'
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1B4332] text-lg font-bold text-white shadow-xs transition-colors hover:bg-[#234E3A]"
                      >
                        +
                      </motion.button>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <MedicineDetailModal
        medicineId={selectedMedicineId}
        onSelectMedicine={(id) => setSelectedMedicineId(id)}
        onClose={() => setSelectedMedicineId(null)}
      />
    </div>
  );
}
