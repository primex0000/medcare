import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchOrderById } from '../services/api.js';
import GstBillModal from '../components/GstBillModal.jsx';
import MedicineImage from '../components/MedicineImage.jsx';

function getOrderSteps(order) {
  const isRx = Boolean(order.prescription_id) || (order.items || []).some((i) => i.rx_required);
  const isPickup = order.delivery_type === 'pickup';

  return [
    {
      key: 'placed',
      title: 'Order Placed',
      subtitle: 'Received by MedCare Pharmacy',
    },
    {
      key: 'review',
      title: isRx ? 'Pharmacist Rx Verification' : 'Order Confirmed',
      subtitle: isRx
        ? 'Licensed pharmacist reviews your prescription'
        : 'OTC items verified and queued',
    },
    {
      key: 'packed',
      title: 'Packed with Batch & Expiry Check',
      subtitle: 'Medicines picked from verified FEFO batches',
    },
    {
      key: 'dispatched',
      title: isPickup ? 'Ready for Store Pickup' : 'Out for Delivery',
      subtitle: isPickup
        ? 'Ready at MedCare Pharmacy store counter'
        : 'Courier en route to your delivery address',
    },
    {
      key: 'delivered',
      title: isPickup ? 'Collected' : 'Delivered',
      subtitle: 'Order completed',
    },
  ];
}

function getActiveStepIndex(status) {
  switch (status) {
    case 'pending':
    case 'awaiting_rx_review':
    case 'clarification_needed':
      return 1;
    case 'approved':
      return 2;
    case 'packed':
      return 3;
    case 'dispatched':
      return 4;
    case 'delivered':
      return 5;
    default:
      return 0;
  }
}

export default function OrderTracking() {
  const { id } = useParams();
  const { user } = useAuth();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [showBillModal, setShowBillModal] = useState(false);

  const loadOrder = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError('');

      try {
        const data = await fetchOrderById(id);
        setOrder(data.order);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    loadOrder(false);
    const interval = setInterval(() => loadOrder(true), 8000);
    return () => clearInterval(interval);
  }, [loadOrder]);

  if (loading) {
    return (
      <div className="rounded-3xl border border-[#DDE5DF] bg-white p-10 text-center text-sm text-[#5D6B63] shadow-xs">
        Loading live order tracking...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="rounded-3xl border border-[#F5C6C6] bg-[#FDECEC] p-6 text-sm font-medium text-[#9E2A2B]">
        {error || 'Order not found.'}
      </div>
    );
  }

  const steps = getOrderSteps(order);
  const isTerminated = order.status === 'rejected' || order.status === 'cancelled';
  const completedCount = getActiveStepIndex(order.status);
  const progressPercent = Math.min(
    100,
    Math.max(12, Math.round(((completedCount + 0.5) / steps.length) * 100))
  );

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAEFEA] pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3EDE6] px-3 py-0.5 text-xs font-bold text-[#1B4332] ring-1 ring-[#C8DDD0]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#1B4332]" />
                Live Order Tracking
              </span>
              <span className="font-mono text-xs text-[#6B7A72]">
                Placed {new Date(order.created_at).toLocaleString('en-IN')}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-[#141A17]">Order #{order.id}</h1>
            <p className="mt-1 text-sm text-[#4B5B53]">
              Fulfillment:{' '}
              <strong className="capitalize text-[#141A17]">
                {order.delivery_type === 'pickup' ? 'Store Pickup' : 'Home Delivery'}
              </strong>{' '}
              • {order.address}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadOrder(true)}
              disabled={refreshing}
              className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-2 text-xs font-semibold text-[#141A17] hover:bg-[#E5ECE6]"
            >
              {refreshing ? 'Refreshing...' : '↻ Refresh Status'}
            </button>
            <button
              type="button"
              onClick={() => setShowBillModal(true)}
              className="rounded-full bg-[#1B4332] px-5 py-2 text-xs font-bold text-white hover:bg-[#234E3A]"
            >
              View / Print GST Bill
            </button>
          </div>
        </div>

        {order.status === 'clarification_needed' && order.clarification_note && (
          <div className="mt-5 rounded-2xl border border-[#ECC98F] bg-[#FCF3E3] p-5 text-sm text-[#9A5B13]">
            <p className="font-bold">Pharmacist Clarification Needed</p>
            <p className="mt-1 text-xs leading-relaxed text-[#7F4A0E]">
              {order.clarification_note}
            </p>
          </div>
        )}

        {isTerminated ? (
          <div className="mt-6 rounded-2xl border border-[#F5C6C6] bg-[#FDECEC] p-5 text-sm text-[#9E2A2B]">
            <p className="font-bold capitalize">Order {order.status}</p>
            <p className="mt-1 text-xs">
              {order.status === 'rejected'
                ? 'The linked prescription could not be verified by the pharmacist. Please upload a clear prescription and place a new order.'
                : 'This order has been cancelled.'}
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {/* Animated Order Stepper Progress Bar */}
            <div className="rounded-2xl border border-[#C8DDD0] bg-[#F4F7F4] p-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#141A17]">
                <span>Order Fulfillment Progress</span>
                <span className="text-[#1B4332]">
                  {completedCount >= steps.length
                    ? '100% Completed'
                    : `Step ${Math.min(steps.length, completedCount + 1)} of ${steps.length}`}
                </span>
              </div>
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#DCE6DE]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${completedCount >= steps.length ? 100 : progressPercent}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  className="h-full rounded-full bg-gradient-to-r from-[#1B4332] to-[#357A58]"
                />
              </div>
            </div>

            <ol className="space-y-3.5">
              {steps.map((step, index) => {
                const isCompleted = index < completedCount;
                const isCurrent = index === completedCount;

                return (
                  <motion.li
                    key={step.key}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: isCompleted || isCurrent ? 1 : 0.65, x: 0 }}
                    transition={{ duration: 0.22, delay: index * 0.05 }}
                    className={`flex items-start gap-4 rounded-2xl border p-4 transition-colors ${
                      isCurrent
                        ? 'border-[#1B4332] bg-[#E5ECE6]'
                        : isCompleted
                          ? 'border-[#C8DDD0] bg-[#F7F8F5]'
                          : 'border-[#E4E9E5] bg-[#FAFBF9]'
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                        isCompleted
                          ? 'bg-[#1B4332] text-white'
                          : isCurrent
                            ? 'bg-[#9A5B13] text-white'
                            : 'bg-[#DDE4DF] text-[#5D6B63]'
                      }`}
                    >
                      {isCompleted ? '✓' : index + 1}
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#141A17]">{step.title}</p>
                        <span
                          className={`text-[11px] font-bold uppercase tracking-wide ${
                            isCompleted
                              ? 'text-[#1B4332]'
                              : isCurrent
                                ? 'text-[#9A5B13]'
                                : 'text-[#6B7A72]'
                          }`}
                        >
                          {isCompleted ? 'Completed' : isCurrent ? 'In Progress' : 'Upcoming'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#4B5B53]">{step.subtitle}</p>
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs">
          <h2 className="text-base font-extrabold text-[#141A17]">Medicines in This Order</h2>
          <ul className="mt-4 divide-y divide-[#EAEFEA] text-sm">
            {(order.items || []).map((item, idx) => (
              <li key={`${item.medicine_id}-${idx}`} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3">
                  <MedicineImage
                    src={item.image_url}
                    name={item.name}
                    category={item.category}
                    dosageTag={item.dosage_tag}
                    className="h-11 w-11 shrink-0 rounded-xl border border-[#DDE4DF]"
                    imgClassName="h-full w-full object-contain p-1"
                  />
                  <div>
                    <p className="font-bold text-[#141A17]">
                      {item.name} <span className="text-xs text-[#6B7A72]">× {item.qty}</span>
                    </p>
                    <p className="text-xs text-[#5D6B63]">
                      Batch: {item.batch_number} • Exp: {item.expiry_date || 'N/A'}
                    </p>
                  </div>
                </div>
                <span className="font-bold text-[#141A17]">
                  ₹{(Number(item.unit_price) * Number(item.qty)).toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-[#EAEFEA] pt-3 text-base font-extrabold text-[#141A17]">
            <span>Total Paid (Incl. GST)</span>
            <span className="text-[#1B4332]">₹{Number(order.total_amount).toFixed(2)}</span>
          </div>
        </section>

        <section className="rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs">
          <h2 className="text-base font-extrabold text-[#141A17]">Prescription &amp; Actions</h2>
          {order.prescription_id ? (
            <div className="mt-4 rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-[#141A17]">
                  #RX-{String(order.prescription_id).padStart(4, '0')}
                </span>
                <span className="rounded-full bg-[#E3EDE6] px-2.5 py-0.5 font-bold capitalize text-[#1B4332] ring-1 ring-[#C8DDD0]">
                  {order.prescription_status || 'pending'}
                </span>
              </div>
              <p className="mt-2 text-[#4B5B53]">
                {order.prescription_notes || 'No pharmacist notes attached.'}
              </p>
              {order.prescription_file_url && (
                <a
                  href={order.prescription_file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block font-bold text-[#1B4332] hover:underline"
                >
                  Open Uploaded Prescription →
                </a>
              )}
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#5D6B63]">
              OTC order — no prescription required.
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/"
              className="rounded-full bg-[#1B4332] px-5 py-2 text-xs font-bold text-white hover:bg-[#234E3A]"
            >
              Back to Storefront
            </Link>
            {user?.role === 'patient' && (
              <Link
                to="/account?tab=orders"
                className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-5 py-2 text-xs font-semibold text-[#141A17] hover:bg-[#E5ECE6]"
              >
                View My Health Account
              </Link>
            )}
          </div>
        </section>
      </div>

      {showBillModal && (
        <GstBillModal
          order={order}
          user={
            order.patient_name
              ? {
                  name: order.patient_name,
                  phone: order.patient_phone,
                  email: order.patient_email,
                }
              : user
          }
          onClose={() => setShowBillModal(false)}
        />
      )}
    </div>
  );
}
