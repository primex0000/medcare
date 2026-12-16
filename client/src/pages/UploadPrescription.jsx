import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchPrescriptions, uploadPrescription } from '../services/api.js';
import { useCart } from '../context/CartContext.jsx';
import { useStore } from '../context/StoreContext.jsx';

export default function UploadPrescription({ inDrawer = false }) {
  const { totalItems, setAttachedPrescription } = useCart();
  const { openCartDrawer, closeDrawer } = useStore();

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [uploadedRx, setUploadedRx] = useState(null);
  const [prescriptions, setPrescriptions] = useState([]);

  useEffect(() => {
    fetchPrescriptions()
      .then((data) => setPrescriptions(data.prescriptions || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleFileChange(e) {
    const selected = e.target.files?.[0] || null;
    setError('');
    setUploadedRx(null);

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
    }

    if (!selected) {
      setFile(null);
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(selected.type)) {
      setError('Please upload a JPG, PNG, WebP image or a PDF document.');
      setFile(null);
      return;
    }

    if (selected.size > 10 * 1024 * 1024) {
      setError('File size must be 10 MB or less.');
      setFile(null);
      return;
    }

    setFile(selected);
    if (selected.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(selected));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setError('Please choose a prescription image or PDF file.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const data = await uploadPrescription(file, notes);
      setUploadedRx(data.prescription);
      setAttachedPrescription(data.prescription);
      setPrescriptions((prev) => [data.prescription, ...prev]);
      setFile(null);
      setNotes('');
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl('');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={inDrawer ? 'space-y-5' : 'mx-auto max-w-3xl space-y-6'}>
      <section
        className={
          inDrawer
            ? 'rounded-2xl border border-[#DDE5DF] bg-white p-5 text-[#141A17] shadow-xs'
            : 'rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8'
        }
      >
        {!inDrawer && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEFEA] pb-5">
            <div>
              <span className="inline-flex items-center rounded-full bg-[#E3EDE6] px-3 py-0.5 text-xs font-bold text-[#1B4332] ring-1 ring-[#C8DDD0]">
                MedCare Pharmacy • 5-Min Rx Verification
              </span>
              <h1 className="mt-2 text-2xl font-extrabold text-[#141A17]">Upload Prescription</h1>
              <p className="mt-1 text-sm text-[#5D6B63]">
                Upload a valid doctor&apos;s prescription (JPG, PNG, WebP, or PDF up to 10 MB) for
                pharmacist verification.
              </p>
            </div>
            {totalItems > 0 && (
              <Link
                to="/cart"
                className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-2 text-xs font-bold text-[#1B4332] hover:bg-[#E5ECE6]"
              >
                Return to Cart ({totalItems})
              </Link>
            )}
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

        {uploadedRx && (
          <div className="mt-5 rounded-2xl border border-[#C8DDD0] bg-[#E5ECE6] p-5 text-sm text-[#141A17]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-extrabold text-[#1B4332]">
                Prescription #RX-{String(uploadedRx.id).padStart(4, '0')} uploaded &amp; attached!
              </p>
              <span className="rounded-full bg-[#FCF3E3] px-2.5 py-0.5 text-xs font-bold text-[#9A5B13] ring-1 ring-[#ECC98F]">
                Pending Pharmacist Review
              </span>
            </div>
            <p className="mt-1 text-xs text-[#4B5B53]">
              Stored securely and ready to use for Rx medicines in your cart.
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              {inDrawer ? (
                <button
                  type="button"
                  onClick={openCartDrawer}
                  className="rounded-full bg-[#1B4332] px-4 py-2 text-xs font-bold text-white hover:bg-[#234E3A]"
                >
                  Proceed to Cart &amp; Checkout
                </button>
              ) : (
                <Link
                  to="/cart"
                  className="rounded-full bg-[#1B4332] px-4 py-2 text-xs font-bold text-white hover:bg-[#234E3A]"
                >
                  Proceed to Cart &amp; Checkout
                </Link>
              )}
              <Link
                to="/account?tab=prescriptions"
                onClick={() => {
                  if (inDrawer) closeDrawer();
                }}
                className="rounded-full border border-[#DDE4DF] bg-white px-4 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5]"
              >
                View My Prescriptions
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="rx-file-input" className="block text-sm font-bold text-[#141A17]">
              Prescription Image or PDF
            </label>
            <label
              htmlFor="rx-file-input"
              className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#C8DDD0] bg-[#F7F8F5] px-6 py-9 text-center transition-colors hover:border-[#1B4332] hover:bg-[#E5ECE6]/60"
            >
              <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#E3EDE6] text-[#1B4332]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                  <path d="M12 16V4m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="text-sm font-bold text-[#141A17]">
                {file ? file.name : 'Click to choose an image or PDF file'}
              </span>
              <span className="mt-1 text-xs text-[#5D6B63]">
                {file
                  ? `${(file.size / 1024).toFixed(1)} KB • ${file.type}`
                  : 'Accepted formats: JPG, PNG, WebP, PDF (Max 10 MB)'}
              </span>
              <input
                id="rx-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {previewUrl && (
              <div className="mt-3 overflow-hidden rounded-2xl border border-[#DDE4DF] bg-[#F7F8F5] p-3">
                <p className="mb-2 text-xs font-semibold text-[#5D6B63]">Image Preview</p>
                <img
                  src={previewUrl}
                  alt="Prescription preview"
                  className="max-h-64 rounded-xl object-contain"
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="rx-notes" className="block text-sm font-bold text-[#141A17]">
              Pharmacist Instructions Note
            </label>
            <textarea
              id="rx-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="E.g., Doctor name, specific strip count, allergy notes, or generic substitution preferences..."
              className="mt-1.5 w-full rounded-2xl border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-3 text-sm text-[#141A17] placeholder:text-[#7F8C84] focus:border-[#1B4332] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !file}
            className="w-full rounded-full bg-[#1B4332] px-6 py-3 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#234E3A] disabled:opacity-50"
          >
            {submitting ? 'Uploading Prescription...' : 'Upload Prescription'}
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8">
        <h2 className="text-lg font-extrabold text-[#141A17]">Your Uploaded Prescriptions</h2>
        {prescriptions.length === 0 ? (
          <p className="mt-3 text-sm text-[#5D6B63]">No prescriptions uploaded yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {prescriptions.map((rx) => (
              <div
                key={rx.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#141A17]">
                      #RX-{String(rx.id).padStart(4, '0')}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                        rx.status === 'approved'
                          ? 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]'
                          : rx.status === 'rejected'
                            ? 'bg-[#FDECEC] text-[#9E2A2B] ring-1 ring-[#F5C6C6]'
                            : 'bg-[#FCF3E3] text-[#9A5B13] ring-1 ring-[#ECC98F]'
                      }`}
                    >
                      {rx.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#4B5B53]">
                    {rx.notes || 'No pharmacist note added.'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B7A72]">
                    {new Date(rx.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
                <a
                  href={rx.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-[#DDE4DF] bg-white px-4 py-1.5 text-xs font-bold text-[#1B4332] hover:bg-[#E5ECE6]"
                >
                  View File
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
