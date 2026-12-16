import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  approvePharmacistOrder,
  fetchPharmacistQueue,
  sendPharmacistClarification,
  updateOrderFulfillmentStatus,
  updatePharmacistOrderItems,
} from '../services/api.js';
import RxImageViewer from '../components/RxImageViewer.jsx';
import GstBillModal from '../components/GstBillModal.jsx';
import MedicineImage from '../components/MedicineImage.jsx';
import PharmacistInventoryPanel from '../components/PharmacistInventoryPanel.jsx';

const PRESET_REASONS = [
  'Prescription blurry',
  'Medicine out of stock',
  'Doctor signature missing',
];

const STATUS_BADGE = {
  awaiting_rx_review: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  pending: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  clarification_needed: 'bg-[#FCF3E3] text-[#9A5B13] ring-1 ring-[#ECC98F]',
  approved: 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]',
  packed: 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]',
  dispatched: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  delivered: 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]',
  rejected: 'bg-[#FDECEC] text-[#9E2A2B] ring-1 ring-[#F5C6C6]',
  cancelled: 'bg-[#F3F5F2] text-[#5D6B63] ring-1 ring-[#DDE4DF]',
};

function StatusBadge({ status }) {
  const cls = STATUS_BADGE[status] || 'bg-[#F3F5F2] text-[#5D6B63] ring-1 ring-[#DDE4DF]';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${cls}`}
    >
      {String(status || 'unknown').replace(/_/g, ' ')}
    </span>
  );
}

export default function PharmacistQueue() {
  const [queueData, setQueueData] = useState({
    orders: [],
    prescriptions: [],
    inventory: [],
    catalog: [],
    stats: {
      pendingReviewCount: 0,
      clarificationNeededCount: 0,
      readyToPackCount: 0,
      pendingRxCount: 0,
      lowStockBatchesCount: 0,
      expiringSoonBatchesCount: 0,
      alertBatchesCount: 0,
      expiringCutoffIso: '',
    },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Top 2-Mode Switch: 'orders' | 'inventory'
  const [staffMode, setStaffMode] = useState('orders');

  // Orders Queue 4 status pills: 'needs_review' | 'waiting_customer' | 'ready_to_pack' | 'completed'
  const [statusFilter, setStatusFilter] = useState('needs_review');
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  // Right workspace item drafts & popups
  const [draftItems, setDraftItems] = useState([]);
  const [itemsDirty, setItemsDirty] = useState(false);
  const [swapItemTarget, setSwapItemTarget] = useState(null);
  const [askRejectOpen, setAskRejectOpen] = useState(false);
  const [reasonNote, setReasonNote] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [actionError, setActionError] = useState('');
  const [billTarget, setBillTarget] = useState(null);

  const loadQueue = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await fetchPharmacistQueue();
      setQueueData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue(false);
  }, [loadQueue]);

  const orderBuckets = useMemo(() => {
    const orders = queueData.orders || [];
    return {
      needs_review: orders.filter((o) => ['awaiting_rx_review', 'pending'].includes(o.status)),
      waiting_customer: orders.filter((o) => o.status === 'clarification_needed'),
      ready_to_pack: orders.filter((o) => ['approved', 'packed'].includes(o.status)),
      completed: orders.filter((o) =>
        ['dispatched', 'delivered', 'rejected', 'cancelled'].includes(o.status)
      ),
    };
  }, [queueData.orders]);

  const displayedOrders = orderBuckets[statusFilter] || [];

  const selectedOrder = useMemo(() => {
    if (displayedOrders.length === 0) return null;
    return displayedOrders.find((o) => o.id === selectedOrderId) || displayedOrders[0];
  }, [displayedOrders, selectedOrderId]);

  useEffect(() => {
    if (!selectedOrder) {
      setDraftItems([]);
      setItemsDirty(false);
      setSwapItemTarget(null);
      setAskRejectOpen(false);
      setReasonNote('');
      setActionError('');
      return;
    }
    setDraftItems(selectedOrder.items ? selectedOrder.items.map((item) => ({ ...item })) : []);
    setItemsDirty(false);
    setSwapItemTarget(null);
    setAskRejectOpen(false);
    setReasonNote(selectedOrder.clarification_note || '');
    setActionError('');
  }, [selectedOrder?.id, selectedOrder?.status, selectedOrder?.total_amount]);

  function handleSelectOrder(order) {
    setSelectedOrderId(order.id);
    setActionError('');
  }

  function handleDraftQtyChange(medicineId, nextQty) {
    if (nextQty <= 0) return;
    setDraftItems((prev) =>
      prev.map((item) => (item.medicine_id === medicineId ? { ...item, qty: nextQty } : item))
    );
    setItemsDirty(true);
  }

  function handleSwapSubstitute(originalMedId, substitute) {
    setActionError('');
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.medicine_id !== originalMedId) return item;
        return {
          ...item,
          medicine_id: substitute.id,
          name: substitute.name,
          generic_salt: substitute.generic_salt,
          pack_size: substitute.pack_size,
          category: substitute.category || item.category,
          dosage_tag: substitute.dosage_tag || item.dosage_tag,
          image_url: substitute.image_url || item.image_url,
          unit_price: Number(substitute.selling_price),
          mrp: Number(substitute.mrp),
          rx_required: substitute.rx_required,
          live_stock: substitute.live_stock,
          substitutes: [
            {
              id: item.medicine_id,
              name: item.name,
              generic_salt: item.generic_salt,
              pack_size: item.pack_size,
              category: item.category,
              dosage_tag: item.dosage_tag,
              image_url: item.image_url,
              selling_price: item.unit_price,
              mrp: item.mrp,
              rx_required: item.rx_required,
              live_stock: item.live_stock,
            },
            ...(item.substitutes || []).filter((s) => s.id !== substitute.id),
          ],
        };
      })
    );
    setSwapItemTarget(null);
    setItemsDirty(true);
  }

  async function handleApproveAndDeduct() {
    if (!selectedOrder) return;
    setActionError('');
    setBusyAction('approve');
    try {
      await approvePharmacistOrder(
        selectedOrder.id,
        draftItems.map((i) => ({ medicine_id: i.medicine_id, qty: i.qty }))
      );
      setFeedback(`Order #${selectedOrder.id} approved & stock deducted. Moved to Ready to Pack.`);
      await loadQueue(true);
      setStatusFilter('ready_to_pack');
      setSelectedOrderId(selectedOrder.id);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleSendToCustomer() {
    if (!selectedOrder) return;
    const msg = reasonNote.trim();
    if (!msg) {
      setActionError('Select a quick preset reason or type a note for the customer.');
      return;
    }

    setActionError('');
    setBusyAction('clarify');
    try {
      if (itemsDirty) {
        await updatePharmacistOrderItems(
          selectedOrder.id,
          draftItems.map((i) => ({ medicine_id: i.medicine_id, qty: i.qty }))
        );
      }
      await sendPharmacistClarification(selectedOrder.id, msg);
      setFeedback(`Sent note to customer for Order #${selectedOrder.id}.`);
      setAskRejectOpen(false);
      await loadQueue(true);
      setStatusFilter('waiting_customer');
      setSelectedOrderId(selectedOrder.id);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleRejectOrder() {
    if (!selectedOrder) return;
    setActionError('');
    setBusyAction('reject');
    try {
      const note = reasonNote.trim() || 'Prescription could not be verified';
      await updateOrderFulfillmentStatus(selectedOrder.id, 'rejected', note);
      setFeedback(`Order #${selectedOrder.id} marked as rejected.`);
      setAskRejectOpen(false);
      await loadQueue(true);
      setStatusFilter('completed');
      setSelectedOrderId(selectedOrder.id);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handlePackAndDispatch(nextStatus = 'dispatched') {
    if (!selectedOrder) return;
    setActionError('');
    setBusyAction('dispatch');
    try {
      await updateOrderFulfillmentStatus(selectedOrder.id, nextStatus);
      setFeedback(
        nextStatus === 'dispatched'
          ? `Order #${selectedOrder.id} packed & dispatched.`
          : `Order #${selectedOrder.id} marked delivered.`
      );
      await loadQueue(true);
      setStatusFilter('completed');
      setSelectedOrderId(selectedOrder.id);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  const pendingOrdersCount =
    orderBuckets.needs_review.length + orderBuckets.waiting_customer.length;
  const inventoryAlertCount = queueData.stats.alertBatchesCount ?? queueData.stats.lowStockBatchesCount ?? 0;

  const draftTotal = draftItems.reduce(
    (sum, item) => sum + Number(item.unit_price || 0) * Number(item.qty || 1),
    0
  );
  const anyInsufficientStock = draftItems.some(
    (item) => Number(item.live_stock || 0) < Number(item.qty || 1)
  );
  const isOrderInReview =
    selectedOrder &&
    ['awaiting_rx_review', 'pending', 'clarification_needed'].includes(selectedOrder.status);
  const isOrderReadyToPack =
    selectedOrder && ['approved', 'packed'].includes(selectedOrder.status);
  const isRxOrder =
    Boolean(selectedOrder?.prescription_id) ||
    draftItems.some((item) => Boolean(item.rx_required));

  if (loading) {
    return (
      <div className="rounded-3xl border border-[#DCE4DE] bg-white p-10 text-center text-sm text-[#5D6B63] shadow-xs">
        Loading MedCare Pharmacy Staff Counter...
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-6">
      {/* Clean 2-Mode Top Bar */}
      <section className="rounded-2xl border border-[#DCE4DE] bg-white p-4 shadow-xs sm:px-6 sm:py-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-1.5 text-xs font-bold text-[#141A17] transition-colors hover:bg-[#E3EDE6] hover:text-[#1B4332]"
            >
              ← Back to Storefront
            </Link>
            <div>
              <h1 className="text-lg font-extrabold text-[#141A17] sm:text-xl">
                MedCare Pharmacy • Staff Counter
              </h1>
            </div>
          </div>

          {/* Two Large Gliding Mode Switches */}
          <LayoutGroup id="staff-mode-switch">
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
              <button
                type="button"
                onClick={() => setStaffMode('orders')}
                className={`relative inline-flex items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-xs font-extrabold transition-colors sm:text-sm ${
                  staffMode === 'orders'
                    ? 'text-white'
                    : 'border border-[#DDE4DF] bg-[#F7F8F5] text-[#48564E] hover:bg-[#E3EDE6] hover:text-[#1B4332]'
                }`}
              >
                {staffMode === 'orders' && (
                  <motion.span
                    layoutId="staffModePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#1B4332] shadow-sm"
                  />
                )}
                <span className="relative z-10">Orders Queue</span>
                <span
                  className={`relative z-10 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    staffMode === 'orders' ? 'bg-white text-[#1B4332]' : 'bg-[#E3EDE6] text-[#1B4332]'
                  }`}
                >
                  {pendingOrdersCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStaffMode('inventory')}
                className={`relative inline-flex items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-xs font-extrabold transition-colors sm:text-sm ${
                  staffMode === 'inventory'
                    ? 'text-white'
                    : 'border border-[#DDE4DF] bg-[#F7F8F5] text-[#48564E] hover:bg-[#E3EDE6] hover:text-[#1B4332]'
                }`}
              >
                {staffMode === 'inventory' && (
                  <motion.span
                    layoutId="staffModePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#1B4332] shadow-sm"
                  />
                )}
                <span className="relative z-10">Stock &amp; Inventory</span>
                <span
                  className={`relative z-10 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    staffMode === 'inventory'
                      ? 'bg-white text-[#1B4332]'
                      : inventoryAlertCount > 0
                        ? 'bg-[#FCF3E3] text-[#9A5B13]'
                        : 'bg-[#E3EDE6] text-[#1B4332]'
                  }`}
                >
                  {inventoryAlertCount}
                </span>
              </button>
            </div>
          </LayoutGroup>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F5C6C6] bg-[#FDECEC] px-4 py-3 text-xs font-semibold text-[#9E2A2B]"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C8DDD0] bg-[#E3EDE6] px-4 py-3 text-xs font-bold text-[#1B4332]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs font-bold text-[#1B4332]/70 hover:text-[#1B4332]"
          >
            ✕
          </button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {staffMode === 'orders' ? (
          <motion.div
            key="staff-orders-mode"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {/* 4 Clear Gliding Status Filter Pills */}
            <LayoutGroup id="staff-order-filters">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'needs_review', label: 'Needs Review', count: orderBuckets.needs_review.length },
                  {
                    id: 'waiting_customer',
                    label: 'Waiting on Customer',
                    count: orderBuckets.waiting_customer.length,
                  },
                  { id: 'ready_to_pack', label: 'Ready to Pack', count: orderBuckets.ready_to_pack.length },
                  { id: 'completed', label: 'Completed', count: orderBuckets.completed.length },
                ].map((pill) => {
                  const active = statusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                        active
                          ? 'text-white'
                          : 'border border-[#DCE4DE] bg-white text-[#48564E] hover:bg-[#E3EDE6] hover:text-[#1B4332]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="orderStatusFilterPill"
                          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-[#1B4332] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{pill.label}</span>
                      <span
                        className={`relative z-10 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                          active ? 'bg-white text-[#1B4332]' : 'bg-[#F7F8F5] text-[#141A17]'
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>

          {displayedOrders.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#C8DDD0] bg-white p-12 text-center text-sm text-[#5D6B63]">
              No orders in this queue right now.
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
              {/* Compact Left Order List */}
              <aside className="space-y-2.5 lg:col-span-4">
                {displayedOrders.map((order) => {
                  const isSelected = selectedOrder?.id === order.id;
                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => handleSelectOrder(order)}
                      className={`w-full rounded-2xl border p-4 text-left transition-all ${
                        isSelected
                          ? 'border-[#1B4332] bg-[#E3EDE6]/70 shadow-sm ring-1 ring-[#1B4332]/20'
                          : 'border-[#DCE4DE] bg-white hover:border-[#B5CBB9] hover:bg-[#F7F8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-extrabold text-[#141A17]">
                          Order #{order.id}
                        </span>
                        <span className="text-sm font-extrabold text-[#1B4332]">
                          ₹{Number(order.total_amount).toFixed(2)}
                        </span>
                      </div>

                      <p className="mt-1.5 text-xs font-bold text-[#141A17]">
                        {order.patient_name}{' '}
                        <span className="font-normal text-[#5D6B63]">
                          • {order.patient_phone || order.patient_email}
                        </span>
                      </p>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#48564E] ring-1 ring-[#DDE4DF]">
                          {order.delivery_type === 'pickup' ? 'Store Pickup' : 'Home Delivery'}
                        </span>
                        <StatusBadge status={order.status} />
                      </div>
                    </button>
                  );
                })}
              </aside>

              {/* Wide Right 2-Column Workspace with Smooth Order Transition */}
              <div className="lg:col-span-8">
                <AnimatePresence mode="wait" initial={false}>
                  {selectedOrder && (
                    <motion.section
                      key={selectedOrder.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="rounded-3xl border border-[#DCE4DE] bg-white p-5 text-[#141A17] shadow-xs"
                    >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEFEA] pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-mono text-base font-extrabold text-[#141A17]">
                          Order #{selectedOrder.id}
                        </h2>
                        <StatusBadge status={selectedOrder.status} />
                        <span className="rounded-full bg-[#F7F8F5] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#48564E]">
                          {selectedOrder.delivery_type === 'pickup'
                            ? 'Store Pickup'
                            : 'Home Delivery'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#5D6B63]">
                        {selectedOrder.patient_name} • {selectedOrder.address}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/orders/${selectedOrder.id}`}
                        className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-1.5 text-[11px] font-semibold text-[#141A17] hover:bg-[#E3EDE6]"
                      >
                        Patient View
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          setBillTarget({
                            order: selectedOrder,
                            customer: {
                              name: selectedOrder.patient_name,
                              phone: selectedOrder.patient_phone,
                              email: selectedOrder.patient_email,
                            },
                          })
                        }
                        className="rounded-full bg-[#E3EDE6] px-3.5 py-1.5 text-[11px] font-bold text-[#1B4332] hover:bg-[#D2E3D8]"
                      >
                        GST Bill
                      </button>
                    </div>
                  </div>

                  {actionError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-2xl border border-[#F5C6C6] bg-[#FDECEC] px-4 py-2.5 text-xs font-semibold text-[#9E2A2B]"
                    >
                      {actionError}
                    </div>
                  )}

                  {/* Clean 2-Column Workspace: Left Prescription Check + Right Items & Actions */}
                  <div className="mt-4 grid gap-5 xl:grid-cols-12">
                    {/* Left Column: Prescription Check */}
                    <div className="xl:col-span-6">
                      <RxImageViewer
                        fileUrl={selectedOrder.prescription_file_url}
                        prescriptionId={selectedOrder.prescription_id}
                        prescriptionStatus={selectedOrder.prescription_status}
                        prescriptionNotes={selectedOrder.prescription_notes}
                        isRxOrder={isRxOrder}
                      />
                    </div>

                    {/* Right Column: Ordered Items & 1-Click Actions */}
                    <div className="flex flex-col justify-between gap-4 xl:col-span-6">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-extrabold text-[#141A17]">
                            Ordered Items ({draftItems.length})
                          </h3>
                          <span className="text-sm font-extrabold text-[#1B4332]">
                            Total ₹{draftTotal.toFixed(2)}
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {draftItems.map((item) => {
                            const liveStock = Number(item.live_stock || 0);
                            const insufficient = liveStock < Number(item.qty || 1);
                            const hasSubstitutes = (item.substitutes || []).length > 0;

                            return (
                              <div
                                key={item.medicine_id}
                                className={`rounded-2xl border p-3.5 ${
                                  insufficient
                                    ? 'border-[#F5C6C6] bg-[#FDECEC]/60'
                                    : 'border-[#E4E9E5] bg-[#F7F8F5]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex min-w-0 items-start gap-2.5">
                                    <MedicineImage
                                      src={item.image_url}
                                      name={item.name}
                                      category={item.category}
                                      dosageTag={item.dosage_tag}
                                      className="h-11 w-11 shrink-0 rounded-xl border border-[#DDE4DF] bg-white"
                                      imgClassName="h-full w-full object-contain p-1"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-sm font-bold text-[#141A17]">
                                        {item.name}
                                      </p>
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                                        <span
                                          className={`rounded-full px-2 py-0.5 font-bold ${
                                            insufficient
                                              ? 'bg-[#9E2A2B] text-white'
                                              : 'bg-[#E3EDE6] text-[#1B4332]'
                                          }`}
                                        >
                                          {insufficient
                                            ? `Only ${liveStock} in stock`
                                            : `${liveStock} in stock`}
                                        </span>
                                        {hasSubstitutes && isOrderInReview && (
                                          <button
                                            type="button"
                                            onClick={() => setSwapItemTarget(item)}
                                            className="font-bold text-[#1B4332] hover:underline"
                                          >
                                            ⇄ Swap Alternative
                                          </button>
                                        )}
                                      </div>
                                      <p className="mt-1 font-mono text-[10px] text-[#6B7A72]">
                                        Batch {item.batch_number || 'FEFO'} • Exp{' '}
                                        {item.expiry_date || 'N/A'}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                                    <span className="text-sm font-extrabold text-[#141A17]">
                                      ₹{(Number(item.unit_price) * Number(item.qty)).toFixed(2)}
                                    </span>

                                    {isOrderInReview ? (
                                      <div className="inline-flex items-center rounded-full border border-[#DDE4DF] bg-white">
                                        <button
                                          type="button"
                                          disabled={item.qty <= 1}
                                          onClick={() =>
                                            handleDraftQtyChange(item.medicine_id, item.qty - 1)
                                          }
                                          className="px-2 py-0.5 text-xs font-bold text-[#1B4332] disabled:opacity-40"
                                        >
                                          −
                                        </button>
                                        <span className="min-w-[1.5rem] text-center text-xs font-bold text-[#141A17]">
                                          {item.qty}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDraftQtyChange(item.medicine_id, item.qty + 1)
                                          }
                                          className="px-2 py-0.5 text-xs font-bold text-[#1B4332]"
                                        >
                                          +
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="text-xs font-semibold text-[#5D6B63]">
                                        Qty: {item.qty}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Primary Action Area */}
                      {isOrderInReview ? (
                        <div className="space-y-3 border-t border-[#EAEFEA] pt-4">
                          {askRejectOpen && (
                            <div className="rounded-2xl border border-[#ECC98F] bg-[#FCF3E3] p-4">
                              <p className="text-xs font-bold text-[#9A5B13]">
                                Quick Reason / Clarification Note
                              </p>
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {PRESET_REASONS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setReasonNote(preset)}
                                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                                      reasonNote === preset
                                        ? 'bg-[#9A5B13] text-white'
                                        : 'bg-white text-[#9A5B13] ring-1 ring-[#ECC98F] hover:bg-[#FFF9ED]'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                              <textarea
                                rows={2}
                                value={reasonNote}
                                onChange={(e) => setReasonNote(e.target.value)}
                                placeholder="Add custom note for the patient..."
                                className="mt-2.5 w-full rounded-xl border border-[#ECC98F] bg-white px-3 py-2 text-xs text-[#141A17] focus:border-[#1B4332] focus:outline-none"
                              />
                              <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={busyAction === 'reject'}
                                  onClick={handleRejectOrder}
                                  className="rounded-full border border-[#F5C6C6] bg-[#FDECEC] px-3.5 py-1.5 text-xs font-bold text-[#9E2A2B] hover:bg-[#FAD7D7] disabled:opacity-50"
                                >
                                  {busyAction === 'reject' ? 'Rejecting...' : 'Reject Order'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction === 'clarify'}
                                  onClick={handleSendToCustomer}
                                  className="rounded-full bg-[#9A5B13] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#7D490E] disabled:opacity-50"
                                >
                                  {busyAction === 'clarify' ? 'Sending...' : 'Send to Customer'}
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <button
                              type="button"
                              onClick={() => setAskRejectOpen((v) => !v)}
                              className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-3 text-xs font-bold text-[#141A17] hover:bg-[#E3EDE6]"
                            >
                              {askRejectOpen ? 'Close Note Box' : 'Ask Customer / Reject'}
                            </button>

                            <button
                              type="button"
                              disabled={busyAction === 'approve' || anyInsufficientStock}
                              onClick={handleApproveAndDeduct}
                              className="rounded-full bg-[#1B4332] px-4 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#234E3A] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {busyAction === 'approve'
                                ? 'Approving...'
                                : anyInsufficientStock
                                  ? 'Swap Low-Stock Item First'
                                  : 'Approve & Deduct Stock'}
                            </button>
                          </div>
                        </div>
                      ) : isOrderReadyToPack ? (
                        <div className="border-t border-[#EAEFEA] pt-4">
                          <button
                            type="button"
                            disabled={busyAction === 'dispatch'}
                            onClick={() => handlePackAndDispatch('dispatched')}
                            className="w-full rounded-full bg-[#1B4332] py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#234E3A] disabled:opacity-50"
                          >
                            {busyAction === 'dispatch'
                              ? 'Updating...'
                              : 'Mark as Packed & Dispatched'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 border-t border-[#EAEFEA] pt-4 text-xs text-[#5D6B63]">
                          <span>
                            Status: <strong className="capitalize">{selectedOrder.status}</strong>
                          </span>
                          {selectedOrder.status === 'dispatched' && (
                            <button
                              type="button"
                              disabled={busyAction === 'dispatch'}
                              onClick={() => handlePackAndDispatch('delivered')}
                              className="rounded-full bg-[#E3EDE6] px-4 py-2 text-xs font-bold text-[#1B4332] hover:bg-[#D2E3D8]"
                            >
                              Mark Delivered
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.section>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
          </motion.div>
        ) : (
          <motion.div
            key="staff-inventory-mode"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
          >
            <PharmacistInventoryPanel
              inventory={queueData.inventory}
              catalog={queueData.catalog || []}
              expiringCutoffIso={queueData.stats.expiringCutoffIso || ''}
              onRefresh={() => loadQueue(true)}
              onFeedback={(msg) => setFeedback(msg)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Pop-up of In-Stock Same-Salt Alternatives (Only When Needed) */}
      {createPortal(
        <AnimatePresence>
          {swapItemTarget && (
            <motion.div
              key="swap-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              onClick={() => setSwapItemTarget(null)}
            >
              <motion.div
                key="swap-card"
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-3xl border border-[#DCE4DE] bg-white p-6 text-[#141A17] shadow-2xl"
              >
              <div className="flex items-start justify-between gap-2 border-b border-[#EAEFEA] pb-3">
                <div>
                  <h3 className="text-base font-extrabold">Swap Same-Salt Alternative</h3>
                  <p className="mt-0.5 text-xs text-[#5D6B63]">
                    Replacing <strong>{swapItemTarget.name}</strong> ({swapItemTarget.generic_salt})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSwapItemTarget(null)}
                  className="rounded-full border border-[#DDE4DF] px-3 py-1 text-xs font-semibold text-[#4B5B53]"
                >
                  Close
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {(swapItemTarget.substitutes || []).map((sub) => {
                  const canFulfill = Number(sub.live_stock || 0) >= Number(swapItemTarget.qty || 1);
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <MedicineImage
                          src={sub.image_url}
                          name={sub.name}
                          category={sub.category}
                          dosageTag={sub.dosage_tag}
                          className="h-10 w-10 shrink-0 rounded-xl border border-[#DDE4DF] bg-white"
                          imgClassName="h-full w-full object-contain p-0.5"
                        />
                        <div>
                          <p className="font-bold text-[#141A17]">{sub.name}</p>
                          <p className="text-[11px] text-[#5D6B63]">
                            ₹{Number(sub.selling_price).toFixed(2)} • {sub.live_stock} in stock
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canFulfill}
                        onClick={() => handleSwapSubstitute(swapItemTarget.medicine_id, sub)}
                        className="rounded-full bg-[#1B4332] px-4 py-1.5 text-[11px] font-bold text-white hover:bg-[#234E3A] disabled:opacity-40"
                      >
                        {canFulfill ? 'Use This' : 'Out of Stock'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {billTarget && (
        <GstBillModal
          order={billTarget.order}
          user={billTarget.customer}
          onClose={() => setBillTarget(null)}
        />
      )}
    </div>
  );
}
