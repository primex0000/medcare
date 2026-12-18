import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  addInventoryStock,
  importInventoryCsv,
  restockInventoryBatch,
} from '../services/api.js';
import { uploadToCloudinary } from '../services/cloudinary.js';
import MedicineImage from './MedicineImage.jsx';

const SAMPLE_CSV = `name,generic_salt,manufacturer,pack_size,category,rx_required,dosage_tag,storage_tag,mrp,selling_price,batch_number,expiry_date,stock_qty
Dolo 650,Paracetamol (650mg),Micro Labs Ltd,Strip of 15 Tablets,Pain & Fever,0,Tablet,Room temperature,33.6,29,DOL-2612C,2028-11-30,100
Digital Pulse Oximeter Pro,SpO2 & Pulse Rate Monitor,Dr. Trust Healthcare,1 Unit + Batteries,Medical Equipment & Devices,0,Medical Device,Keep dry,1890,1399,POX-2612A,2030-12-31,25`;

const CATEGORY_OPTIONS = [
  'Antibiotics',
  'Pain & Fever',
  'Gastrointestinal',
  'Cardiac & Cholesterol',
  'Diabetes Care',
  'Allergy & Respiratory',
  'Vitamins & Supplements',
  'Medical Equipment & Devices',
  'First Aid & Surgical',
  'Personal & Baby Care',
];

export default function PharmacistInventoryPanel({
  inventory = [],
  catalog = [],
  expiringCutoffIso = '',
  onRefresh,
  onFeedback,
}) {
  const [statFilter, setStatFilter] = useState('all'); // all | low_stock | expiring_soon
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState('');

  // Quick 2-click Restock modal state
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockQty, setRestockQty] = useState('50');
  const [restockBusy, setRestockBusy] = useState(false);

  // Add Stock modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addMode, setAddMode] = useState('existing'); // existing | new
  const [addBusy, setAddBusy] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [addForm, setAddForm] = useState({
    medicine_id: '',
    name: '',
    generic_salt: '',
    manufacturer: 'MedCare Pharmacy',
    pack_size: 'Strip of 10 Tablets',
    category: 'Medical Equipment & Devices',
    rx_required: false,
    dosage_tag: 'Medical Device',
    mrp: '',
    selling_price: '',
    image_url: '',
    batch_number: '',
    expiry_date: '2028-12-31',
    stock_qty: '50',
  });

  // CSV Import modal state
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvBusy, setCsvBusy] = useState(false);

  const isExpiringSoon = (expiryDate) =>
    Boolean(expiryDate && expiringCutoffIso && expiryDate <= expiringCutoffIso);

  const counts = useMemo(() => {
    const lowStock = inventory.filter((r) => Number(r.stock_qty) < 50).length;
    const expiringSoon = inventory.filter((r) => isExpiringSoon(r.expiry_date)).length;
    return {
      all: inventory.length,
      lowStock,
      expiringSoon,
    };
  }, [inventory, expiringCutoffIso]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return inventory.filter((row) => {
      if (statFilter === 'low_stock' && Number(row.stock_qty) >= 50) {
        return false;
      }
      if (statFilter === 'expiring_soon' && !isExpiringSoon(row.expiry_date)) {
        return false;
      }
      if (!q) return true;
      return (
        row.medicine_name.toLowerCase().includes(q) ||
        row.generic_salt.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.batch_number.toLowerCase().includes(q)
      );
    });
  }, [inventory, statFilter, searchTerm, expiringCutoffIso]);

  async function handleQuickRestock(e) {
    e.preventDefault();
    if (!restockTarget) return;
    setError('');
    setRestockBusy(true);
    try {
      await restockInventoryBatch(restockTarget.batch_id, Number(restockQty));
      onFeedback(
        `Added +${restockQty} units to ${restockTarget.medicine_name} (Batch ${restockTarget.batch_number}).`
      );
      setRestockTarget(null);
      setRestockQty('50');
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setRestockBusy(false);
    }
  }

  async function handleAddStockSubmit(e) {
    e.preventDefault();
    setError('');
    setAddBusy(true);
    try {
      const payload =
        addMode === 'existing'
          ? {
              medicine_id: Number(addForm.medicine_id),
              batch_number: addForm.batch_number,
              expiry_date: addForm.expiry_date,
              stock_qty: Number(addForm.stock_qty),
            }
          : {
              name: addForm.name,
              generic_salt: addForm.generic_salt,
              manufacturer: addForm.manufacturer,
              pack_size: addForm.pack_size,
              category: addForm.category,
              rx_required: addForm.rx_required ? 1 : 0,
              dosage_tag: addForm.dosage_tag,
              mrp: Number(addForm.mrp),
              selling_price: Number(addForm.selling_price),
              batch_number: addForm.batch_number,
              expiry_date: addForm.expiry_date,
              stock_qty: Number(addForm.stock_qty),
            };

      await addInventoryStock(payload);
      onFeedback(`Batch ${addForm.batch_number.toUpperCase()} added to inventory.`);
      setShowAddModal(false);
      setAddForm((prev) => ({
        ...prev,
        name: '',
        generic_salt: '',
        mrp: '',
        selling_price: '',
        batch_number: '',
      }));
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setAddBusy(false);
    }
  }

  function handleCsvFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.readAsText(file);
  }

  function handleDownloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'medcare-inventory-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvImport(e) {
    e.preventDefault();
    setError('');
    setCsvBusy(true);
    try {
      const data = await importInventoryCsv(csvText);
      onFeedback(`Imported ${data.importedCount} inventory row(s) cleanly.`);
      setShowCsvModal(false);
      setCsvText('');
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setCsvBusy(false);
    }
  }

  function getStockBadgeClass(qty) {
    const num = Number(qty || 0);
    if (num < 15) return 'bg-[#FDECEC] text-[#9E2A2B] ring-1 ring-[#F5C6C6]';
    if (num < 50) return 'bg-[#FCF3E3] text-[#9A5B13] ring-1 ring-[#ECC98F]';
    return 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]';
  }

  return (
    <section className="space-y-4">
      {/* Top Summary Strip + Search + Action Buttons */}
      <div className="rounded-2xl border border-[#DCE4DE] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* 3 Clickable Stat Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Items', count: counts.all },
              { id: 'low_stock', label: 'Low Stock', count: counts.lowStock },
              { id: 'expiring_soon', label: 'Expiring Soon', count: counts.expiringSoon },
            ].map((pill) => {
              const active = statFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatFilter(pill.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#1B4332] text-white'
                      : 'bg-[#F7F8F5] text-[#4B5B53] hover:bg-[#E3EDE6] hover:text-[#1B4332]'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                      active ? 'bg-white text-[#1B4332]' : 'bg-[#E3EDE6] text-[#1B4332]'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + + Add Stock + Import CSV */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1 sm:w-64 sm:flex-none">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D6B63]"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search medicine, salt, or equipment..."
                aria-label="Search inventory"
                className="w-full rounded-full border border-[#DDE4DF] bg-[#F7F8F5] py-2 pl-9 pr-3 text-xs text-[#141A17] placeholder:text-[#718077] focus:border-[#1B4332] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setError('');
                if (!addForm.medicine_id && catalog.length > 0) {
                  setAddForm((prev) => ({ ...prev, medicine_id: String(catalog[0].id) }));
                }
                setShowAddModal(true);
              }}
              className="rounded-full bg-[#1B4332] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#234E3A]"
            >
              + Add Stock
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setShowCsvModal(true);
              }}
              className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-2 text-xs font-bold text-[#141A17] hover:bg-[#E3EDE6]"
            >
              Import CSV
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F5C6C6] bg-[#FDECEC] px-4 py-3 text-xs font-semibold text-[#9E2A2B]"
        >
          {error}
        </div>
      )}

      {/* Clean, Readable Inventory Table */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE4DE] bg-white shadow-xs">
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5D6B63]">
            No batches match the selected filter.
          </div>
        ) : (
          <>
            {/* Mobile / Narrow Tablet Card List */}
            <div className="divide-y divide-[#EAEFEA] sm:hidden">
              {filteredRows.map((row) => {
                const expiring = isExpiringSoon(row.expiry_date);
                return (
                  <div key={`mob-${row.batch_id}`} className="space-y-2.5 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <MedicineImage
                          src={row.image_url}
                          name={row.medicine_name}
                          category={row.category}
                          dosageTag={row.dosage_tag}
                          className="h-10 w-10 shrink-0 rounded-xl border border-[#E4E9E5]"
                          imgClassName="h-full w-full object-contain p-0.5"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#141A17]">{row.medicine_name}</p>
                          <p className="truncate text-[11px] text-[#5D6B63]">{row.generic_salt}</p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 font-bold ${getStockBadgeClass(
                          row.stock_qty
                        )}`}
                      >
                        {row.stock_qty} units
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-[11px] text-[#5D6B63]">
                        {row.batch_number} •{' '}
                        <span className={expiring ? 'font-bold text-[#9A5B13]' : ''}>
                          Exp {row.expiry_date}
                        </span>
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="font-extrabold text-[#141A17]">
                          ₹{Number(row.selling_price).toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setRestockTarget(row);
                            setRestockQty('50');
                          }}
                          className="rounded-full border border-[#C8DDD0] bg-[#E3EDE6] px-3 py-1 text-[11px] font-bold text-[#1B4332]"
                        >
                          + Restock
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tablet & Windows Desktop Table */}
            <div className="hidden overflow-x-auto sm:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAEFEA] bg-[#F7F8F5] text-[#5D6B63]">
                  <th className="px-4 py-3 font-semibold">Product / Medicine Name</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 text-right font-semibold">Price (₹)</th>
                  <th className="px-4 py-3 font-semibold">Batch &amp; Expiry</th>
                  <th className="px-4 py-3 text-right font-semibold">Available Stock</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFEA]">
                {filteredRows.map((row) => {
                  const expiring = isExpiringSoon(row.expiry_date);
                  return (
                    <tr key={row.batch_id} className="hover:bg-[#F7F8F5]/75">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <MedicineImage
                            src={row.image_url}
                            name={row.medicine_name}
                            category={row.category}
                            dosageTag={row.dosage_tag}
                            className="h-10 w-10 shrink-0 rounded-xl border border-[#E4E9E5]"
                            imgClassName="h-full w-full object-contain p-0.5"
                          />
                          <div>
                            <p className="font-bold text-[#141A17]">{row.medicine_name}</p>
                            <p className="text-[11px] text-[#5D6B63]">{row.generic_salt}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#4B5B53]">{row.category}</td>
                      <td className="px-4 py-3 text-right font-bold text-[#141A17]">
                        ₹{Number(row.selling_price).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#4B5B53]">
                        <div>{row.batch_number}</div>
                        <div className={expiring ? 'font-bold text-[#9A5B13]' : 'text-[#6B7A72]'}>
                          Exp {row.expiry_date}
                          {expiring ? ' • Soon' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 font-bold ${getStockBadgeClass(
                            row.stock_qty
                          )}`}
                        >
                          {row.stock_qty} units
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setRestockTarget(row);
                            setRestockQty('50');
                          }}
                          className="rounded-full border border-[#C8DDD0] bg-[#E3EDE6] px-3 py-1.5 text-[11px] font-bold text-[#1B4332] hover:bg-[#D2E3D8]"
                        >
                          + Restock
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>

      {/* 2-Click Restock Modal */}
      {restockTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={() => setRestockTarget(null)}
          >
            <form
              onSubmit={handleQuickRestock}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-[#DCE4DE] bg-white p-6 text-[#141A17] shadow-2xl"
            >
              <h3 className="text-base font-extrabold">Quick Restock</h3>
              <p className="mt-1 text-xs text-[#5D6B63]">
                {restockTarget.medicine_name} • Batch{' '}
                <span className="font-mono font-bold">{restockTarget.batch_number}</span> (Current:{' '}
                {restockTarget.stock_qty})
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {['20', '50', '100'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRestockQty(preset)}
                    className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                      restockQty === preset
                        ? 'bg-[#1B4332] text-white'
                        : 'bg-[#F7F8F5] text-[#4B5B53] hover:bg-[#E3EDE6]'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>

              <label className="mt-4 block text-xs font-bold text-[#141A17]">
                Units Received
                <input
                  type="number"
                  min="1"
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
              </label>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="rounded-full border border-[#DDE4DF] px-4 py-2 text-xs font-semibold text-[#4B5B53]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={restockBusy}
                  className="rounded-full bg-[#1B4332] px-5 py-2 text-xs font-bold text-white hover:bg-[#234E3A] disabled:opacity-50"
                >
                  {restockBusy ? 'Adding...' : 'Confirm Restock'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* + Add Stock Modal (New Batch or New Item) */}
      {showAddModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowAddModal(false)}
          >
            <form
              onSubmit={handleAddStockSubmit}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#DCE4DE] bg-white p-6 text-[#141A17] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#EAEFEA] pb-3">
                <h3 className="text-lg font-extrabold">Add Stock / New Batch</h3>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-full border border-[#DDE4DF] px-3 py-1 text-xs font-semibold text-[#4B5B53]"
                >
                  Close
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 rounded-full bg-[#F7F8F5] p-1">
                <button
                  type="button"
                  onClick={() => setAddMode('existing')}
                  className={`rounded-full py-2 text-xs font-bold transition-colors ${
                    addMode === 'existing' ? 'bg-[#1B4332] text-white' : 'text-[#4B5B53]'
                  }`}
                >
                  Existing Product Batch
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('new')}
                  className={`rounded-full py-2 text-xs font-bold transition-colors ${
                    addMode === 'new' ? 'bg-[#1B4332] text-white' : 'text-[#4B5B53]'
                  }`}
                >
                  New Item &amp; Batch
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {addMode === 'existing' ? (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#141A17]">
                      Select Medicine / Device
                      <select
                        required
                        value={addForm.medicine_id}
                        onChange={(e) => setAddForm({ ...addForm, medicine_id: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                      >
                        {catalog.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.category})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : (
                  <>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#141A17]">
                        Product / Medicine Name
                        <input
                          type="text"
                          required
                          value={addForm.name}
                          onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                          placeholder="e.g., Omron Nebulizer Mask Kit"
                          className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#141A17]">
                        Active Salt / Description
                        <input
                          type="text"
                          required
                          value={addForm.generic_salt}
                          onChange={(e) => setAddForm({ ...addForm, generic_salt: e.target.value })}
                          placeholder="e.g., Replacement Aerosol Mask + Tubing"
                          className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        />
                      </label>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#141A17]">
                        Category
                        <select
                          value={addForm.category}
                          onChange={(e) => setAddForm({ ...addForm, category: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        >
                          {CATEGORY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#141A17]">
                        Pack Size
                        <input
                          type="text"
                          required
                          value={addForm.pack_size}
                          onChange={(e) => setAddForm({ ...addForm, pack_size: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        />
                      </label>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#141A17]">
                        MRP (₹)
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          required
                          value={addForm.mrp}
                          onChange={(e) => setAddForm({ ...addForm, mrp: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        />
                      </label>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#141A17]">
                        Selling Price (₹)
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          required
                          value={addForm.selling_price}
                          onChange={(e) =>
                            setAddForm({ ...addForm, selling_price: e.target.value })
                          }
                          className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="block text-xs font-bold text-[#141A17]">
                        Product Image (Cloudinary)
                      </span>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <label className="cursor-pointer rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#E3EDE6]">
                          {imageUploading ? 'Uploading...' : 'Upload Image'}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={imageUploading}
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setError('');
                              setImageUploading(true);
                              try {
                                const res = await uploadToCloudinary(file, 'medcare/products');
                                setAddForm((prev) => ({ ...prev, image_url: res.url }));
                              } catch (err) {
                                setError(err.message);
                              } finally {
                                setImageUploading(false);
                              }
                            }}
                          />
                        </label>
                        <input
                          type="url"
                          value={addForm.image_url}
                          onChange={(e) => setAddForm({ ...addForm, image_url: e.target.value })}
                          placeholder="or paste Cloudinary / image URL"
                          className="min-w-0 flex-1 rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-1.5 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        />
                        {addForm.image_url && (
                          <img
                            src={addForm.image_url}
                            alt="Preview"
                            className="h-9 w-9 rounded-lg border border-[#DDE4DF] object-contain p-0.5"
                          />
                        )}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#141A17]">
                        <input
                          type="checkbox"
                          checked={addForm.rx_required}
                          onChange={(e) =>
                            setAddForm({ ...addForm, rx_required: e.target.checked })
                          }
                          className="h-4 w-4 rounded accent-[#1B4332]"
                        />
                        Requires Doctor Prescription (Rx)
                      </label>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#141A17]">
                    Batch Number
                    <input
                      type="text"
                      required
                      value={addForm.batch_number}
                      onChange={(e) => setAddForm({ ...addForm, batch_number: e.target.value })}
                      placeholder="e.g., MED-2612A"
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs uppercase focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#141A17]">
                    Expiry Date
                    <input
                      type="date"
                      required
                      value={addForm.expiry_date}
                      onChange={(e) => setAddForm({ ...addForm, expiry_date: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#141A17]">
                    Quantity
                    <input
                      type="number"
                      min="1"
                      required
                      value={addForm.stock_qty}
                      onChange={(e) => setAddForm({ ...addForm, stock_qty: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-2 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-full border border-[#DDE4DF] px-4 py-2 text-xs font-semibold text-[#4B5B53]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addBusy}
                  className="rounded-full bg-[#1B4332] px-5 py-2 text-xs font-bold text-white hover:bg-[#234E3A] disabled:opacity-50"
                >
                  {addBusy ? 'Saving...' : 'Save Stock'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* CSV Bulk Import Modal */}
      {showCsvModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowCsvModal(false)}
          >
            <form
              onSubmit={handleCsvImport}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl rounded-3xl border border-[#DCE4DE] bg-white p-6 text-[#141A17] shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEFEA] pb-3">
                <div>
                  <h3 className="text-lg font-extrabold">Import Stock via CSV</h3>
                  <p className="text-xs text-[#5D6B63]">
                    Upload a CSV file or paste rows to add/restock batches in bulk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="rounded-full border border-[#C8DDD0] bg-[#E3EDE6] px-3.5 py-1.5 text-xs font-bold text-[#1B4332] hover:bg-[#D2E3D8]"
                >
                  ↓ Download CSV Template
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileSelect}
                  className="text-xs text-[#4B5B53] file:mr-2.5 file:rounded-full file:border-0 file:bg-[#1B4332] file:px-3.5 file:py-1.5 file:text-xs file:font-bold file:text-white"
                />

                <textarea
                  rows={6}
                  required
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={SAMPLE_CSV}
                  className="w-full rounded-2xl border border-[#DDE4DF] bg-[#F7F8F5] p-3 font-mono text-[11px] text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="rounded-full border border-[#DDE4DF] px-4 py-2 text-xs font-semibold text-[#4B5B53]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={csvBusy || !csvText.trim()}
                  className="rounded-full bg-[#1B4332] px-5 py-2 text-xs font-bold text-white hover:bg-[#234E3A] disabled:opacity-50"
                >
                  {csvBusy ? 'Importing...' : 'Import CSV Rows'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </section>
  );
}
