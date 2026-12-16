import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import {
  createOrder,
  fetchAccountOverview,
  uploadPrescription,
} from '../services/api.js';
import MedicineImage from '../components/MedicineImage.jsx';

const STORE_PICKUP_ADDRESS =
  'MedCare Pharmacy Store — 100 Feet Road, Indiranagar, Bengaluru 560038';

export default function Cart({ inDrawer = false }) {
  const { user } = useAuth();
  const {
    items,
    subtotal,
    totalMrp,
    hasRxItems,
    attachedPrescription,
    setAttachedPrescription,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();
  const { selectedAddress, setLatestOrderId, closeDrawer, openUploadRxDrawer } = useStore();
  const navigate = useNavigate();

  const [deliveryType, setDeliveryType] = useState('delivery');
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressMode, setSelectedAddressMode] = useState('saved');
  const [selectedAddressId, setSelectedAddressId] = useState(selectedAddress?.id || null);
  const [customAddress, setCustomAddress] = useState('');

  const [prescriptions, setPrescriptions] = useState([]);
  const [selectedPrescriptionId, setSelectedPrescriptionId] = useState(
    attachedPrescription?.id ? String(attachedPrescription.id) : ''
  );
  const [inlineFile, setInlineFile] = useState(null);
  const [inlineNotes, setInlineNotes] = useState('');
  const [uploadingRx, setUploadingRx] = useState(false);

  const [loadingAccountData, setLoadingAccountData] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setSavedAddresses([]);
      setPrescriptions([]);
      return;
    }

    let active = true;
    setLoadingAccountData(true);
    fetchAccountOverview()
      .then((data) => {
        if (!active) return;
        const addrs = data.addresses || [];
        const rxs = (data.prescriptions || []).filter((rx) => rx.status !== 'rejected');
        setSavedAddresses(addrs);
        setPrescriptions(rxs);

        if (addrs.length > 0) {
          const preferredAddr =
            (selectedAddress && addrs.find((a) => a.id === selectedAddress.id)) ||
            addrs.find((a) => a.is_default === 1) ||
            addrs[0];
          setSelectedAddressId(preferredAddr.id);
          setSelectedAddressMode('saved');
        } else {
          setSelectedAddressMode('custom');
        }

        if (attachedPrescription?.id) {
          setSelectedPrescriptionId(String(attachedPrescription.id));
        } else if (rxs.length > 0) {
          const preferred = rxs.find((rx) => rx.status === 'approved') || rxs[0];
          setSelectedPrescriptionId(String(preferred.id));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAccountData(false);
      });

    return () => {
      active = false;
    };
  }, [user, attachedPrescription, selectedAddress]);

  const savings = Math.max(0, totalMrp - subtotal);
  const rxItems = items.filter((item) => item.rx_required);

  function getResolvedAddress() {
    if (deliveryType === 'pickup') {
      return STORE_PICKUP_ADDRESS;
    }
    if (selectedAddressMode === 'saved') {
      const addr = savedAddresses.find((a) => a.id === Number(selectedAddressId));
      if (!addr) return '';
      return `${addr.recipient_name}, ${addr.address_line}, ${addr.city} - ${addr.pincode} (${addr.phone})`;
    }
    return customAddress.trim();
  }

  function handleSelectPrescription(rx) {
    setSelectedPrescriptionId(String(rx.id));
    setAttachedPrescription(rx);
  }

  async function handleInlineRxUpload(e) {
    e.preventDefault();
    if (!inlineFile) {
      setError('Please select a prescription image or PDF to upload.');
      return;
    }

    setError('');
    setUploadingRx(true);
    try {
      const data = await uploadPrescription(inlineFile, inlineNotes);
      const created = data.prescription;
      setPrescriptions((prev) => [created, ...prev]);
      setSelectedPrescriptionId(String(created.id));
      setAttachedPrescription(created);
      setInlineFile(null);
      setInlineNotes('');
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingRx(false);
    }
  }

  async function handlePlaceOrder() {
    setError('');

    if (!user) {
      navigate('/login', { state: { from: '/cart' } });
      return;
    }

    if (hasRxItems && !selectedPrescriptionId) {
      setError(
        'Prescription Required: Upload a prescription or pick an existing one from your account before placing this order.'
      );
      return;
    }

    const resolvedAddress = getResolvedAddress();
    if (deliveryType === 'delivery' && !resolvedAddress) {
      setError('Please choose a saved address or enter a delivery address.');
      return;
    }

    setPlacingOrder(true);
    try {
      const data = await createOrder({
        items: items.map((item) => ({ medicine_id: item.id, qty: item.qty })),
        delivery_type: deliveryType,
        address: resolvedAddress,
        prescription_id: selectedPrescriptionId ? Number(selectedPrescriptionId) : null,
      });

      setLatestOrderId(data.order.id);
      clearCart();
      if (inDrawer) {
        closeDrawer();
      }
      navigate(`/orders/${data.order.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setPlacingOrder(false);
    }
  }

  const rxStepDone = !hasRxItems || Boolean(selectedPrescriptionId);
  const deliveryStepDone = deliveryType === 'pickup' || Boolean(getResolvedAddress());
  const canPlaceOrder = items.length > 0 && Boolean(user) && rxStepDone && deliveryStepDone;

  let blockerHint = '';
  if (!user) {
    blockerHint = 'Sign in to complete checkout.';
  } else if (!rxStepDone) {
    blockerHint = 'Upload or choose a prescription in Step 2 to continue.';
  } else if (!deliveryStepDone) {
    blockerHint = 'Select or enter a delivery address in Step 3 to continue.';
  }

  return (
    <section
      className={
        inDrawer
          ? 'text-[#141A17]'
          : 'rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8'
      }
    >
      {!inDrawer ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAEFEA] pb-5">
          <div>
            <span className="inline-flex items-center rounded-full bg-[#E3EDE6] px-3 py-0.5 text-xs font-bold text-[#1B4332] ring-1 ring-[#C8DDD0]">
              MedCare Pharmacy • Checkout
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-[#141A17]">Your Cart &amp; Checkout</h1>
            <p className="mt-1 text-sm text-[#5D6B63]">
              Review your items, verify any required prescription, and pick Home Delivery or Store
              Pickup.
            </p>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-2 text-xs font-semibold text-[#4B5B53] hover:bg-[#E5ECE6] hover:text-[#141A17]"
            >
              Clear Cart
            </button>
          )}
        </div>
      ) : (
        items.length > 0 && (
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5D6B63]">
              {items.length} item(s) in cart
            </span>
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-[#9E2A2B] hover:underline"
            >
              Clear Cart
            </button>
          </div>
        )
      )}

      {items.length > 0 && (
        <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-2xl border border-[#C8DDD0] bg-[#E5ECE6] px-4 py-3 text-xs">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B4332] font-bold text-white">
              ✓
            </span>
            <div>
              <p className="font-bold text-[#141A17]">1. Review Items</p>
              <p className="text-[#4B5B53]">{items.length} medicine(s) selected</p>
            </div>
          </div>

          <div
            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs ${
              rxStepDone
                ? 'border-[#C8DDD0] bg-[#E5ECE6]'
                : 'border-[#ECC98F] bg-[#FCF3E3]'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full font-bold ${
                rxStepDone ? 'bg-[#1B4332] text-white' : 'bg-[#9A5B13] text-white'
              }`}
            >
              {rxStepDone ? '✓' : '2'}
            </span>
            <div>
              <p className="font-bold text-[#141A17]">2. Prescription Check</p>
              <p className="text-[#4B5B53]">
                {!hasRxItems
                  ? 'OTC items only (No Rx needed)'
                  : selectedPrescriptionId
                    ? `#RX-${String(selectedPrescriptionId).padStart(4, '0')} attached`
                    : 'Upload or select Rx'}
              </p>
            </div>
          </div>

          <div
            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs ${
              deliveryStepDone
                ? 'border-[#C8DDD0] bg-[#E5ECE6]'
                : 'border-[#E4E9E5] bg-[#F7F8F5]'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full font-bold ${
                deliveryStepDone ? 'bg-[#1B4332] text-white' : 'bg-[#6B7A72] text-white'
              }`}
            >
              {deliveryStepDone ? '✓' : '3'}
            </span>
            <div>
              <p className="font-bold text-[#141A17]">3. Delivery / Pickup</p>
              <p className="capitalize text-[#4B5B53]">
                {deliveryType === 'pickup' ? 'MedCare Store Pickup' : 'Home Delivery'}
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-[#F5C6C6] bg-[#FDECEC] px-4 py-3 text-sm font-medium text-[#9E2A2B]"
        >
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-[#C8DDD0] bg-[#F7F8F5] p-12 text-center">
          <p className="text-base font-bold text-[#141A17]">Your cart is currently empty.</p>
          <p className="mt-1 text-sm text-[#5D6B63]">
            Browse MedCare Pharmacy on the storefront to add OTC essentials or prescription
            medicines.
          </p>
          <Link
            to="/"
            onClick={() => {
              if (inDrawer) closeDrawer();
            }}
            className="mt-5 inline-block rounded-full bg-[#1B4332] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#234E3A]"
          >
            Browse Storefront
          </Link>
        </div>
      ) : (
        <div className={inDrawer ? 'mt-4 space-y-5' : 'mt-6 grid gap-6 lg:grid-cols-3'}>
          <div className={inDrawer ? 'space-y-5' : 'space-y-6 lg:col-span-2'}>
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4"
                >
                  <div className="flex items-center gap-3.5">
                    <MedicineImage
                      src={item.image_url}
                      name={item.name}
                      category={item.category}
                      dosageTag={item.dosage_tag}
                      className="h-16 w-16 shrink-0 rounded-xl border border-[#DDE4DF] bg-white"
                      imgClassName="h-full w-full object-contain p-1"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-bold text-[#141A17]">{item.name}</h2>
                        {item.rx_required ? (
                          <span className="rounded-full bg-[#FCF3E3] px-2.5 py-0.5 text-[10px] font-bold text-[#9A5B13] ring-1 ring-[#ECC98F]">
                            Prescription Required
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#E3EDE6] px-2.5 py-0.5 text-[10px] font-bold text-[#1B4332] ring-1 ring-[#C8DDD0]">
                            {item.category === 'Medical Equipment & Devices' ||
                            item.dosage_tag === 'Medical Device'
                              ? 'Medical Device'
                              : 'OTC'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#4B5B53]">{item.generic_salt}</p>
                      <p className="text-xs text-[#6B7A72]">{item.pack_size}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="inline-flex items-center rounded-full border border-[#1B4332] bg-white">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.qty - 1)}
                        className="rounded-l-full px-3 py-1 text-sm font-bold text-[#1B4332] hover:bg-[#E5ECE6]"
                      >
                        −
                      </button>
                      <span className="min-w-[2rem] text-center text-xs font-extrabold text-[#141A17]">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.qty + 1)}
                        disabled={item.qty >= item.total_stock}
                        className="rounded-r-full px-3 py-1 text-sm font-bold text-[#1B4332] hover:bg-[#E5ECE6] disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <div className="min-w-[5rem] text-right">
                      <p className="text-sm font-extrabold text-[#141A17]">
                        ₹{(item.selling_price * item.qty).toFixed(2)}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="text-[11px] font-semibold text-[#9E2A2B] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {hasRxItems ? (
              <div className="rounded-2xl border border-[#ECC98F] bg-[#FCF3E3]/55 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center rounded-full bg-[#FCF3E3] px-2.5 py-0.5 text-[11px] font-bold text-[#9A5B13] ring-1 ring-[#ECC98F]">
                      Rx Gatekeeping Active
                    </span>
                    <h2 className="mt-1.5 text-base font-bold text-[#141A17]">
                      Prescription Required for {rxItems.map((i) => i.name).join(', ')}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#4B5B53]">
                      Choose a saved prescription or upload a new one below before placing your
                      order.
                    </p>
                  </div>
                  {inDrawer ? (
                    <button
                      type="button"
                      onClick={openUploadRxDrawer}
                      className="rounded-full border border-[#DDE4DF] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1B4332] hover:bg-[#E5ECE6]"
                    >
                      Open Upload Drawer →
                    </button>
                  ) : (
                    <Link
                      to="/upload-prescription"
                      className="rounded-full border border-[#DDE4DF] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1B4332] hover:bg-[#E5ECE6]"
                    >
                      Full Upload Page →
                    </Link>
                  )}
                </div>

                <div className="mt-4 space-y-4">
                  {loadingAccountData ? (
                    <p className="text-xs text-[#5D6B63]">Loading your prescriptions...</p>
                  ) : prescriptions.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                        Choose from Your Account Prescriptions
                      </p>
                      {prescriptions.map((rx) => (
                        <label
                          key={rx.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-xs transition-colors ${
                            String(rx.id) === String(selectedPrescriptionId)
                              ? 'border-[#1B4332] bg-[#E5ECE6]'
                              : 'border-[#DDE4DF] bg-white'
                          }`}
                        >
                          <input
                            type="radio"
                            name="selected_rx"
                            value={rx.id}
                            checked={String(rx.id) === String(selectedPrescriptionId)}
                            onChange={() => handleSelectPrescription(rx)}
                            className="mt-0.5 accent-[#1B4332]"
                          />
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[#141A17]">
                                #RX-{String(rx.id).padStart(4, '0')}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                                  rx.status === 'approved'
                                    ? 'bg-[#E3EDE6] text-[#1B4332]'
                                    : 'bg-[#FCF3E3] text-[#9A5B13]'
                                }`}
                              >
                                {rx.status}
                              </span>
                            </div>
                            <p className="mt-1 text-[#4B5B53]">
                              {rx.notes || 'Uploaded prescription'}
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-[#9A5B13]">
                      No prescriptions found in your account yet. Upload one below:
                    </p>
                  )}

                  <form
                    onSubmit={handleInlineRxUpload}
                    className="rounded-2xl border border-[#DDE4DF] bg-white p-4"
                  >
                    <p className="text-xs font-bold text-[#141A17]">
                      Or Upload a New Prescription Now
                    </p>
                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) => setInlineFile(e.target.files?.[0] || null)}
                        className="text-xs text-[#4B5B53] file:mr-2 file:rounded-full file:border-0 file:bg-[#1B4332] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
                      />
                      <input
                        type="text"
                        value={inlineNotes}
                        onChange={(e) => setInlineNotes(e.target.value)}
                        placeholder="Pharmacist instructions note (optional)"
                        className="rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-1.5 text-xs text-[#141A17] placeholder:text-[#7F8C84] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={uploadingRx || !inlineFile}
                      className="mt-3 rounded-full bg-[#1B4332] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#234E3A] disabled:opacity-50"
                    >
                      {uploadingRx ? 'Uploading...' : 'Upload & Attach Prescription'}
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#C8DDD0] bg-[#E5ECE6] p-4 text-xs text-[#141A17]">
                <strong className="text-[#1B4332]">OTC Fast Checkout:</strong> All items in your
                cart are Over-the-Counter and do not require a prescription.
              </div>
            )}

            <div className="rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-5">
              <h2 className="text-base font-extrabold text-[#141A17]">Fulfillment Method</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeliveryType('delivery')}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    deliveryType === 'delivery'
                      ? 'border-[#1B4332] bg-[#E5ECE6]'
                      : 'border-[#DDE4DF] bg-white hover:border-[#1B4332]/40'
                  }`}
                >
                  <p className="text-sm font-bold text-[#141A17]">Home Delivery</p>
                  <p className="mt-0.5 text-xs text-[#5D6B63]">Delivered from MedCare Pharmacy</p>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryType('pickup')}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    deliveryType === 'pickup'
                      ? 'border-[#1B4332] bg-[#E5ECE6]'
                      : 'border-[#DDE4DF] bg-white hover:border-[#1B4332]/40'
                  }`}
                >
                  <p className="text-sm font-bold text-[#141A17]">Store Pickup</p>
                  <p className="mt-0.5 text-xs text-[#5D6B63]">Collect at MedCare Pharmacy</p>
                </button>
              </div>

              {deliveryType === 'delivery' ? (
                <div className="mt-4 space-y-3">
                  {savedAddresses.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                        Saved Addresses
                      </p>
                      {savedAddresses.map((addr) => (
                        <label
                          key={addr.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-xs ${
                            selectedAddressMode === 'saved' &&
                            Number(selectedAddressId) === addr.id
                              ? 'border-[#1B4332] bg-[#E5ECE6]'
                              : 'border-[#DDE4DF] bg-white'
                          }`}
                        >
                          <input
                            type="radio"
                            name="delivery_address"
                            checked={
                              selectedAddressMode === 'saved' &&
                              Number(selectedAddressId) === addr.id
                            }
                            onChange={() => {
                              setSelectedAddressMode('saved');
                              setSelectedAddressId(addr.id);
                            }}
                            className="mt-0.5 accent-[#1B4332]"
                          />
                          <div>
                            <span className="font-bold text-[#141A17]">{addr.label}</span>
                            <span className="ml-2 text-[#4B5B53]">{addr.recipient_name}</span>
                            <p className="mt-0.5 text-[#5D6B63]">
                              {addr.address_line}, {addr.city} - {addr.pincode}
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#141A17]">
                    <input
                      type="radio"
                      name="delivery_address"
                      checked={selectedAddressMode === 'custom'}
                      onChange={() => setSelectedAddressMode('custom')}
                      className="accent-[#1B4332]"
                    />
                    Use a different delivery address
                  </label>

                  {selectedAddressMode === 'custom' && (
                    <textarea
                      rows={2}
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      placeholder="Full name, flat/house no., street, city, and pincode"
                      className="w-full rounded-xl border border-[#DDE4DF] bg-white px-3.5 py-2.5 text-sm text-[#141A17] placeholder:text-[#7F8C84] focus:border-[#1B4332] focus:outline-none"
                    />
                  )}
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-[#DDE4DF] bg-white p-4 text-xs text-[#4B5B53]">
                  <p className="font-bold text-[#141A17]">MedCare Pharmacy Pickup Counter</p>
                  <p className="mt-1">{STORE_PICKUP_ADDRESS}</p>
                  <p className="mt-1 text-[#6B7A72]">
                    Open daily 8:00 AM – 10:30 PM. Bring your Order ID at the pickup desk.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="h-fit rounded-3xl border border-[#C8DDD0] bg-[#E5ECE6] p-6 text-[#141A17]">
            <h2 className="text-base font-extrabold text-[#141A17]">Order Summary</h2>
            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-[#4B5B53]">
                <span>Total MRP</span>
                <span>₹{totalMrp.toFixed(2)}</span>
              </div>
              {savings > 0 && (
                <div className="flex justify-between font-semibold text-[#1B4332]">
                  <span>Generic &amp; Store Savings</span>
                  <span>-₹{savings.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#4B5B53]">
                <span>Fulfillment</span>
                <span className="font-semibold capitalize text-[#141A17]">{deliveryType}</span>
              </div>
              <div className="flex justify-between border-t border-[#C8DDD0] pt-3 text-base font-extrabold text-[#141A17]">
                <span>Payable Total</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
            </div>

            {hasRxItems && (
              <div
                className={`mt-4 rounded-2xl border p-3 text-xs font-semibold ${
                  selectedPrescriptionId
                    ? 'border-[#C8DDD0] bg-white text-[#1B4332]'
                    : 'border-[#F5C6C6] bg-[#FDECEC] text-[#9E2A2B]'
                }`}
              >
                {selectedPrescriptionId
                  ? `✓ Prescription #RX-${String(selectedPrescriptionId).padStart(4, '0')} attached`
                  : '⚠ Prescription required before placing order'}
              </div>
            )}

            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={placingOrder || !canPlaceOrder}
              className="mt-5 w-full rounded-full bg-[#1B4332] py-3 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#234E3A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {placingOrder ? 'Placing Order...' : 'Place Order'}
            </button>
            {blockerHint && (
              <p className="mt-2 text-center text-xs font-semibold text-[#9A5B13]">
                {blockerHint}
              </p>
            )}

            <Link
              to="/"
              onClick={() => {
                if (inDrawer) closeDrawer();
              }}
              className="mt-3 block w-full rounded-full border border-[#DDE4DF] bg-white py-2.5 text-center text-xs font-bold text-[#1B4332] hover:bg-[#F7F8F5]"
            >
              + Add More Medicines
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
