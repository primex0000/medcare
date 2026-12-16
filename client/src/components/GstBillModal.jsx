import { createPortal } from 'react-dom';

function formatCurrency(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

export default function GstBillModal({ order, user, onClose }) {
  if (!order) return null;

  const invoiceNumber = `INV-MC-${String(order.id).padStart(5, '0')}`;
  const orderDate = new Date(order.created_at).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const items = Array.isArray(order.items) ? order.items : [];
  const totalMrp = items.reduce(
    (sum, item) => sum + Number(item.mrp || item.unit_price || 0) * Number(item.qty || 1),
    0
  );
  const grandTotal = Number(order.total_amount || 0);
  // Indian retail pharmacy prices are GST-inclusive (12% = 6% CGST + 6% SGST)
  const taxableValue = grandTotal / 1.12;
  const totalGst = grandTotal - taxableValue;
  const cgst = totalGst / 2;
  const sgst = totalGst / 2;
  const savings = Math.max(0, totalMrp - grandTotal);

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gst-bill-title"
    >
      <div
        id="gst-bill-printable"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-[#141A17] shadow-2xl sm:p-8 print:max-h-none print:overflow-visible"
      >
        {/* Top Actions */}
        <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-4 print:hidden">
          <div>
            <h2 id="gst-bill-title" className="text-lg font-bold text-slate-900">
              Tax Invoice (GST Bill)
            </h2>
            <p className="text-xs text-slate-500">Order #{order.id} • Ready to print or save as PDF</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#234E3A]"
            >
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#DDE4DF] px-4 py-2 text-xs font-semibold text-[#37433D] hover:bg-[#F7F8F5]"
            >
              Close
            </button>
          </div>
        </div>

        {/* Pharmacy Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1B4332] text-sm font-bold text-white">
                +
              </span>
              <span className="text-lg font-bold text-[#141A17]">MedCare Pharmacy</span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              100 Feet Road, Indiranagar, Bengaluru, Karnataka - 560038 • Hours: 8:00 AM – 10:30 PM
            </p>
            <p className="text-xs text-slate-600">
              GSTIN: <span className="font-mono font-semibold">29AABCM1234F1Z5</span> | Drug
              License Form 20: <span className="font-mono font-semibold">KA-BLR-2026-4419</span> &amp;
              Form 21: <span className="font-mono font-semibold">KA-BLR-2026-4420</span>
            </p>
            <p className="text-xs text-slate-600">
              Registered Pharmacist: <span className="font-semibold">Dr. Priya Nair</span> (Reg. No.{' '}
              <span className="font-mono font-semibold">KSPC-48219</span>)
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              Tax Invoice
            </p>
            <p className="font-mono text-sm font-bold text-slate-900">{invoiceNumber}</p>
            <p className="text-xs text-slate-600">Date: {orderDate}</p>
            <p className="text-xs text-slate-600">
              Status: <span className="font-semibold capitalize">{order.status.replace(/_/g, ' ')}</span>
            </p>
          </div>
        </div>

        {/* Patient & Delivery Metadata */}
        <div className="mt-4 grid gap-4 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
          <div>
            <p className="font-semibold uppercase tracking-wide text-slate-500">Billed To</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{user?.name}</p>
            <p className="text-slate-600">Phone: {user?.phone || 'N/A'}</p>
            <p className="text-slate-600">Email: {user?.email}</p>
          </div>
          <div>
            <p className="font-semibold uppercase tracking-wide text-slate-500">
              {order.delivery_type === 'pickup' ? 'Store Pickup' : 'Delivery Address'}
            </p>
            <p className="mt-1 text-slate-700">{order.address || 'Registered patient address'}</p>
            {order.prescription_id && (
              <p className="mt-1 font-medium text-emerald-700">
                Linked Prescription: #RX-{String(order.prescription_id).padStart(4, '0')}
              </p>
            )}
          </div>
        </div>

        {/* Itemized GST Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-slate-700">
                <th className="px-2.5 py-2 font-semibold">#</th>
                <th className="px-2.5 py-2 font-semibold">Medicine / Salt</th>
                <th className="px-2.5 py-2 font-semibold">Batch & Exp</th>
                <th className="px-2.5 py-2 font-semibold">HSN</th>
                <th className="px-2.5 py-2 text-right font-semibold">Qty</th>
                <th className="px-2.5 py-2 text-right font-semibold">MRP</th>
                <th className="px-2.5 py-2 text-right font-semibold">Rate</th>
                <th className="px-2.5 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item, idx) => {
                const lineTotal = Number(item.unit_price || 0) * Number(item.qty || 1);
                return (
                  <tr key={`${item.medicine_id}-${idx}`}>
                    <td className="px-2.5 py-2.5 text-slate-500">{idx + 1}</td>
                    <td className="px-2.5 py-2.5">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      {item.generic_salt && (
                        <p className="text-[11px] text-slate-500">{item.generic_salt}</p>
                      )}
                      {item.pack_size && (
                        <p className="text-[11px] text-slate-400">{item.pack_size}</p>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono text-[11px] text-slate-600">
                      <div>{item.batch_number || 'STD-01'}</div>
                      <div className="text-slate-400">{item.expiry_date || '—'}</div>
                    </td>
                    <td className="px-2.5 py-2.5 font-mono text-[11px] text-slate-600">
                      {item.hsn_code || '300490'}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-medium">{item.qty}</td>
                    <td className="px-2.5 py-2.5 text-right text-slate-500">
                      {formatCurrency(item.mrp || item.unit_price)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatCurrency(item.unit_price)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold text-slate-900">
                      {formatCurrency(lineTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* GST Summary */}
        <div className="mt-5 flex flex-col items-end border-t border-slate-200 pt-4">
          <div className="w-full max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Total MRP</span>
              <span>{formatCurrency(totalMrp)}</span>
            </div>
            {savings > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Pharmacy Discount Saved</span>
                <span>-{formatCurrency(savings)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Taxable Value (Excl. GST)</span>
              <span>{formatCurrency(taxableValue)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>CGST (6%)</span>
              <span>{formatCurrency(cgst)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>SGST (6%)</span>
              <span>{formatCurrency(sgst)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
              <span>Grand Total (Incl. GST)</span>
              <span>{formatCurrency(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-dashed border-slate-300 pt-4 text-[11px] text-slate-500">
          <div>
            <p className="font-semibold text-slate-700">Terms & Clinical Notice</p>
            <p>Medicines dispensed against valid prescription where applicable. Keep out of reach of children.</p>
          </div>
          <div className="text-right">
            <p className="font-semibold text-slate-700">For MedCare Pharmacy</p>
            <p className="mt-3 text-slate-600">Authorized Registered Pharmacist</p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
