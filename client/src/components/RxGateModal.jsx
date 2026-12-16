import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { fetchPrescriptions, uploadPrescription } from '../services/api.js';

export default function RxGateModal() {
  const { user } = useAuth();
  const { pendingRxAction, confirmPendingRx, cancelPendingRx } = useCart();

  const [prescriptions, setPrescriptions] = useState([]);
  const [loadingRx, setLoadingRx] = useState(false);
  const [selectedRxId, setSelectedRxId] = useState('');
  const [file, setFile] = useState(null);
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!pendingRxAction || !user) return;
    setError('');
    setFile(null);
    setNotes('');
    setLoadingRx(true);

    fetchPrescriptions()
      .then((data) => {
        const eligible = (data.prescriptions || []).filter((rx) => rx.status !== 'rejected');
        setPrescriptions(eligible);
        if (eligible.length > 0) {
          const preferred = eligible.find((rx) => rx.status === 'approved') || eligible[0];
          setSelectedRxId(String(preferred.id));
        } else {
          setSelectedRxId('');
        }
      })
      .catch(() => {})
      .finally(() => setLoadingRx(false));
  }, [pendingRxAction, user]);

  const medicine = pendingRxAction?.medicine;

  function handleAttachExisting() {
    const chosen = prescriptions.find((rx) => String(rx.id) === String(selectedRxId));
    if (!chosen) {
      setError('Please select a prescription or upload a new one.');
      return;
    }
    confirmPendingRx(chosen);
  }

  async function handleUploadAndAdd(e) {
    e.preventDefault();
    if (!file) {
      setError('Please choose an image or PDF prescription file.');
      return;
    }

    setError('');
    setUploading(true);
    try {
      const data = await uploadPrescription(file, notes);
      confirmPendingRx(data.prescription);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return createPortal(
    <AnimatePresence>
      {pendingRxAction && medicine && (
        <motion.div
          key="rx-gate-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#141A17]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rx-gate-title"
          onClick={cancelPendingRx}
        >
          <motion.div
            key="rx-gate-panel"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#DCE4DE] bg-white p-6 text-[#141A17] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="flex items-start justify-between gap-3 border-b border-[#EDF1EE] pb-4">
          <div>
            <span className="inline-flex items-center rounded-full bg-[#FDECEC] px-2.5 py-0.5 text-[11px] font-bold text-[#9E2A2B]">
              Prescription Required
            </span>
            <h2 id="rx-gate-title" className="mt-1.5 text-lg font-extrabold text-[#141A17]">
              Attach Prescription to Add {medicine.name}
            </h2>
            <p className="mt-1 text-xs text-[#5D6B63]">
              MedCare Pharmacy verifies prescriptions before dispensing Rx medicines. Upload or
              select one below to add <strong>{medicine.name}</strong> to your cart.
            </p>
          </div>
          <button
            type="button"
            onClick={cancelPendingRx}
            className="rounded-full border border-[#DDE4DF] px-3 py-1 text-xs font-semibold text-[#48564E] hover:bg-[#F7F8F5]"
          >
            Close
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        {!user ? (
          <div className="mt-5 space-y-4 rounded-2xl border border-[#D4E4D9] bg-[#E3EDE6] p-5 text-sm text-[#141A17]">
            <p className="font-bold">Sign in to attach or upload your prescription.</p>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/login"
                onClick={cancelPendingRx}
                className="rounded-full bg-[#1B4332] px-5 py-2 text-xs font-semibold text-white hover:bg-[#234E3A]"
              >
                Sign In Now
              </Link>
              <button
                type="button"
                onClick={cancelPendingRx}
                className="rounded-full border border-[#C8DDD0] bg-white px-4 py-2 text-xs font-semibold text-[#141A17]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <form
              onSubmit={handleUploadAndAdd}
              className="rounded-2xl border border-[#C8DDD0] bg-[#E3EDE6]/55 p-4"
            >
              <h3 className="text-sm font-bold text-[#141A17]">
                1. Upload New Prescription &amp; Add to Cart
              </h3>
              <p className="mt-0.5 text-xs text-[#536159]">
                Accepts JPG, PNG, WebP, or PDF (Max 10 MB).
              </p>

              <div className="mt-3 space-y-3">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => {
                    setError('');
                    setFile(e.target.files?.[0] || null);
                  }}
                  className="block w-full text-xs text-[#37433D] file:mr-3 file:rounded-full file:border-0 file:bg-[#1B4332] file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#234E3A]"
                />
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note for MedCare Pharmacy pharmacist..."
                  className="w-full rounded-xl border border-[#DDE4DF] bg-white px-3.5 py-2 text-xs focus:border-[#1B4332] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={uploading || !file}
                  className="w-full rounded-full bg-[#1B4332] py-2.5 text-xs font-semibold text-white hover:bg-[#234E3A] disabled:opacity-50"
                >
                  {uploading ? 'Uploading Prescription...' : `Upload Rx & Add ${medicine.name}`}
                </button>
              </div>
            </form>

            <div className="rounded-2xl border border-[#E1E7E2] p-4">
              <h3 className="text-sm font-bold text-[#141A17]">
                2. Or Use an Existing Prescription
              </h3>

              {loadingRx ? (
                <p className="mt-2 text-xs text-[#5D6B63]">Loading your prescriptions...</p>
              ) : prescriptions.length === 0 ? (
                <p className="mt-2 text-xs text-[#5D6B63]">
                  No prescriptions saved in your account yet. Upload one above to continue.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {prescriptions.map((rx) => (
                    <label
                      key={rx.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${
                        String(rx.id) === String(selectedRxId)
                          ? 'border-[#1B4332] bg-[#E3EDE6]/50'
                          : 'border-[#E4E9E5]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="gate_rx"
                        value={rx.id}
                        checked={String(rx.id) === String(selectedRxId)}
                        onChange={(e) => setSelectedRxId(e.target.value)}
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
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {rx.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[#536159]">
                          {rx.notes || 'Uploaded prescription'}
                        </p>
                      </div>
                    </label>
                  ))}

                  <button
                    type="button"
                    onClick={handleAttachExisting}
                    disabled={!selectedRxId}
                    className="mt-2 w-full rounded-full border border-[#1B4332] bg-white py-2 text-xs font-bold text-[#1B4332] hover:bg-[#E3EDE6]/60 disabled:opacity-50"
                  >
                    Attach Selected Rx &amp; Add {medicine.name}
                  </button>
                </div>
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
