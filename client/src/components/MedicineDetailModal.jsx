import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { fetchProductDetail } from '../services/api.js';
import { useCart } from '../context/CartContext.jsx';
import MedicineImage from './MedicineImage.jsx';

function formatPrice(val) {
  return `₹${Number(val || 0).toFixed(2)}`;
}

function AddOrStepper({ medicine, compact = false }) {
  const { items, attachedPrescription, addToCart, updateQuantity } = useCart();
  const inCart = items.find((entry) => entry.id === medicine.id);
  const outOfStock = Number(medicine.total_stock || 0) <= 0;
  const needsRxPrompt = Boolean(medicine.rx_required) && !attachedPrescription?.id;

  if (outOfStock) {
    return (
      <span className="inline-block rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-400">
        Out of Stock
      </span>
    );
  }

  if (inCart) {
    return (
      <div className="inline-flex items-center rounded-full border border-[#1B4332] bg-[#E3EDE6]">
        <button
          type="button"
          onClick={() => updateQuantity(medicine.id, inCart.qty - 1)}
          className="rounded-l-full px-3 py-1 text-sm font-bold text-[#1B4332] hover:bg-[#D4E4D9]"
          aria-label={`Decrease ${medicine.name} quantity`}
        >
          −
        </button>
        <span className="min-w-[2rem] text-center text-xs font-extrabold text-[#141A17]">
          {inCart.qty}
        </span>
        <button
          type="button"
          onClick={() => updateQuantity(medicine.id, inCart.qty + 1)}
          disabled={inCart.qty >= Number(medicine.total_stock || 99)}
          className="rounded-r-full px-3 py-1 text-sm font-bold text-[#1B4332] hover:bg-[#D4E4D9] disabled:opacity-40"
          aria-label={`Increase ${medicine.name} quantity`}
        >
          +
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => addToCart(medicine, 1)}
      className={`rounded-full font-semibold transition-all duration-200 ${
        needsRxPrompt
          ? 'border border-[#E5B8B8] bg-[#FDECEC] text-[#9E2A2B] hover:bg-[#FADADA]'
          : 'bg-[#1B4332] text-white hover:bg-[#234E3A]'
      } ${compact ? 'px-3.5 py-1.5 text-xs' : 'w-full px-5 py-2.5 text-sm'}`}
    >
      {needsRxPrompt ? 'Upload Rx & Add' : 'Add to Cart'}
    </button>
  );
}

export default function MedicineDetailModal({ medicineId, onSelectMedicine, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!medicineId) return;
    let active = true;
    setLoading(true);
    setError('');

    fetchProductDetail(medicineId)
      .then((data) => {
        if (active) setDetail(data);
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
  }, [medicineId]);

  const medicine = detail?.medicine;
  const batches = detail?.batches || [];
  const cheaperSubstitutes = detail?.cheaperSubstitutes || [];
  const allSubstitutes = detail?.substitutes || [];

  const discountPct =
    medicine && Number(medicine.mrp) > Number(medicine.selling_price)
      ? Math.round(((Number(medicine.mrp) - Number(medicine.selling_price)) / Number(medicine.mrp)) * 100)
      : 0;

  return createPortal(
    <AnimatePresence>
      {medicineId && (
        <motion.div
          key="med-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#141A17]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="medicine-detail-title"
          onClick={onClose}
        >
          <motion.div
            key="med-detail-card"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-[#DCE4DE] bg-white p-6 text-[#141A17] shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="flex items-start justify-between gap-4 border-b border-[#EDF1EE] pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-[#1B4332]">
              {medicine?.category || 'Medicine Details'}
            </span>
            <h2 id="medicine-detail-title" className="mt-1 text-2xl font-extrabold text-[#141A17]">
              {medicine?.name || 'Loading...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#DDE4DF] px-4 py-1.5 text-xs font-semibold text-[#37433D] hover:bg-[#F7F8F5]"
          >
            Close
          </button>
        </div>

        {loading && (
          <div className="py-12 text-center text-sm text-[#5D6B63]">
            Loading medicine details and same-salt alternatives...
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        {!loading && !error && medicine && (
          <div className="mt-5 space-y-6">
            <div className="grid gap-5 rounded-2xl border border-[#E1E7E2] bg-[#F7F8F5] p-5 md:grid-cols-12">
              <div className="overflow-hidden rounded-2xl border border-[#DCE4DE] bg-white md:col-span-4">
                <MedicineImage
                  src={medicine.image_url}
                  name={medicine.name}
                  category={medicine.category}
                  dosageTag={medicine.dosage_tag}
                  className="h-48 w-full md:h-full md:min-h-[210px]"
                  imgClassName="h-full w-full object-contain p-3"
                />
              </div>
              <div className="space-y-3 md:col-span-5">
                <div className="flex flex-wrap items-center gap-2">
                  {medicine.rx_required ? (
                    <span className="inline-flex items-center rounded-full bg-[#FDECEC] px-3 py-1 text-xs font-bold text-[#9E2A2B] ring-1 ring-[#F5C6C6]">
                      Prescription Required
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-[#E3EDE6] px-3 py-1 text-xs font-bold text-[#1B4332]">
                      {medicine.category === 'Medical Equipment & Devices' ||
                      medicine.dosage_tag === 'Medical Device'
                        ? 'Medical Device (No Prescription Needed)'
                        : 'OTC (No Prescription Needed)'}
                    </span>
                  )}

                  {medicine.dosage_tag && (
                    <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#37433D] ring-1 ring-[#DDE4DF]">
                      Dosage: {medicine.dosage_tag}
                    </span>
                  )}

                  {medicine.storage_tag && (
                    <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#37433D] ring-1 ring-[#DDE4DF]">
                      Storage: {medicine.storage_tag}
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                    Active Salt / Composition
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#141A17]">
                    {medicine.generic_salt}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="block text-[#5D6B63]">Manufacturer</span>
                    <span className="font-semibold text-[#141A17]">{medicine.manufacturer}</span>
                  </div>
                  <div>
                    <span className="block text-[#5D6B63]">Pack Size</span>
                    <span className="font-semibold text-[#141A17]">{medicine.pack_size}</span>
                  </div>
                  <div>
                    <span className="block text-[#5D6B63]">Available Stock</span>
                    <span
                      className={`font-bold ${
                        medicine.total_stock > 0 ? 'text-[#1B4332]' : 'text-[#9E2A2B]'
                      }`}
                    >
                      {medicine.total_stock > 0
                        ? `${medicine.total_stock} units in stock`
                        : 'Out of stock'}
                    </span>
                  </div>
                </div>

                {batches.length > 0 && (
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                      MedCare Pharmacy Active Batches
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {batches.map((b) => (
                        <span
                          key={b.id}
                          className="rounded-xl border border-[#DCE4DE] bg-white px-3 py-1 font-mono text-[11px] text-[#37433D]"
                        >
                          {b.batch_number} • Exp {b.expiry_date} • Qty {b.stock_qty}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#DCE4DE] bg-white p-5 md:col-span-3">
                <div>
                  <p className="text-xs font-medium text-[#5D6B63]">MedCare Price</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-[#141A17]">
                      {formatPrice(medicine.selling_price)}
                    </span>
                    {discountPct > 0 && (
                      <span className="text-xs text-[#7D8A82] line-through">
                        {formatPrice(medicine.mrp)}
                      </span>
                    )}
                  </div>
                  {discountPct > 0 && (
                    <span className="mt-1.5 inline-block rounded-full bg-[#E3EDE6] px-2.5 py-0.5 text-xs font-bold text-[#1B4332]">
                      Save {discountPct}% on MRP
                    </span>
                  )}
                  <p className="mt-2 text-[11px] text-[#66756C]">Inclusive of all taxes (GST)</p>
                </div>

                <div className="mt-5">
                  <AddOrStepper medicine={medicine} />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E1E7E2] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1EE] pb-3">
                <div>
                  <h3 className="text-lg font-extrabold text-[#141A17]">Same-Salt Substitutes</h3>
                  <p className="text-xs text-[#5D6B63]">
                    Clinically equivalent alternatives with the exact same composition:{' '}
                    <span className="font-bold text-[#141A17]">{medicine.generic_salt}</span>
                  </p>
                </div>
                {cheaperSubstitutes.length > 0 && (
                  <span className="rounded-full bg-[#E3EDE6] px-3 py-1 text-xs font-bold text-[#1B4332]">
                    {cheaperSubstitutes.length} cheaper alternative
                    {cheaperSubstitutes.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {cheaperSubstitutes.length > 0 ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E6ECE8] bg-[#F7F8F5] text-xs text-[#536159]">
                        <th className="px-3 py-2.5 font-semibold">Alternative Brand</th>
                        <th className="px-3 py-2.5 font-semibold">Pack Size</th>
                        <th className="px-3 py-2.5 font-semibold">Stock</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Savings</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF1EE]">
                      {cheaperSubstitutes.map((sub) => (
                        <tr key={sub.id} className="hover:bg-[#E3EDE6]/35">
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-3">
                              <MedicineImage
                                src={sub.image_url}
                                name={sub.name}
                                category={sub.category}
                                dosageTag={sub.dosage_tag}
                                className="h-11 w-11 shrink-0 rounded-xl border border-[#DDE4DF]"
                                imgClassName="h-full w-full object-contain p-1"
                              />
                              <div>
                                <button
                                  type="button"
                                  onClick={() => onSelectMedicine(sub.id)}
                                  className="text-left font-bold text-[#1B4332] hover:underline"
                                >
                                  {sub.name}
                                </button>
                                <p className="text-xs text-[#5D6B63]">{sub.manufacturer}</p>
                                {sub.rx_required === 1 && (
                                  <span className="mt-1 inline-block rounded-full bg-[#FDECEC] px-2 py-0.5 text-[10px] font-bold text-[#9E2A2B]">
                                    Prescription Required
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs text-[#48564E]">{sub.pack_size}</td>
                          <td className="px-3 py-3 text-xs">
                            <span
                              className={`font-semibold ${
                                sub.total_stock > 0 ? 'text-[#1B4332]' : 'text-[#9E2A2B]'
                              }`}
                            >
                              {sub.total_stock > 0 ? `${sub.total_stock} units` : 'Out of stock'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="font-extrabold text-[#141A17]">
                              {formatPrice(sub.selling_price)}
                            </span>
                            <span className="block text-[11px] text-[#7D8A82] line-through">
                              {formatPrice(sub.mrp)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="inline-block rounded-full bg-[#E3EDE6] px-2.5 py-0.5 text-xs font-bold text-[#1B4332]">
                              Save {formatPrice(sub.savings_amount)} ({sub.savings_percent}%)
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <AddOrStepper medicine={sub} compact />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : allSubstitutes.length > 0 ? (
                <div className="mt-4 rounded-2xl border border-[#C8DDD0] bg-[#E3EDE6]/60 p-4 text-sm text-[#1B4332]">
                  <p className="font-bold">
                    {medicine.name} is already the lowest-priced option for this exact active salt.
                  </p>
                  <p className="mt-1 text-xs text-[#344F40]">
                    Other brands with the same composition:{' '}
                    {allSubstitutes
                      .map((sub) => `${sub.name} (${formatPrice(sub.selling_price)})`)
                      .join(', ')}
                    .
                  </p>
                </div>
              ) : (
                <p className="mt-4 text-sm text-[#5D6B63]">
                  No other same-salt generic alternatives are currently stocked for this formulation.
                </p>
              )}
            </div>
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
