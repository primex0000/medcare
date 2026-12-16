import { useState } from 'react';

export default function RxImageViewer({
  fileUrl,
  prescriptionId,
  prescriptionStatus,
  prescriptionNotes,
  isRxOrder = true,
}) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const isPdf = Boolean(fileUrl && fileUrl.toLowerCase().endsWith('.pdf'));

  function handleZoomIn() {
    setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))));
  }

  function handleZoomOut() {
    setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))));
  }

  function handleRotate() {
    setRotation((r) => (r + 90) % 360);
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#DCE4DE] bg-[#F7F8F5]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E7E2] bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-[#141A17]">Prescription Check</span>
          {prescriptionId && (
            <span className="rounded-full bg-[#E3EDE6] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#1B4332]">
              #RX-{String(prescriptionId).padStart(4, '0')}
            </span>
          )}
          {prescriptionStatus && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                prescriptionStatus === 'approved'
                  ? 'bg-[#E3EDE6] text-[#1B4332]'
                  : prescriptionStatus === 'rejected'
                    ? 'bg-[#FDECEC] text-[#9E2A2B]'
                    : 'bg-amber-100 text-amber-800'
              }`}
            >
              {prescriptionStatus}
            </span>
          )}
        </div>

        {fileUrl && !isPdf && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Zoom in prescription"
              className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-1 text-xs font-bold text-[#141A17] hover:bg-[#E3EDE6]"
            >
              + Zoom
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Zoom out prescription"
              className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-1 text-xs font-bold text-[#141A17] hover:bg-[#E3EDE6]"
            >
              − Zoom
            </button>
            <button
              type="button"
              onClick={handleRotate}
              aria-label="Rotate prescription 90 degrees"
              className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3 py-1 text-xs font-bold text-[#141A17] hover:bg-[#E3EDE6]"
            >
              ↻ Rotate
            </button>
            <span className="ml-1 font-mono text-[11px] font-semibold text-[#5D6B63]">
              {Math.round(zoom * 100)}%
            </span>
          </div>
        )}
      </div>

      <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-auto bg-[#EDF2EE] p-4">
        {!fileUrl ? (
          <div className="max-w-xs rounded-2xl border border-[#C8DDD0] bg-white p-6 text-center shadow-xs">
            <span className="inline-flex items-center rounded-full bg-[#E3EDE6] px-3 py-1 text-xs font-bold text-[#1B4332]">
              No Prescription Required (OTC / Device Order)
            </span>
            <p className="mt-2.5 text-xs text-[#5D6B63]">
              {isRxOrder
                ? 'No prescription file was attached to this order.'
                : 'All items in this order are Over-the-Counter, medical devices, or surgical/care essentials.'}
            </p>
          </div>
        ) : isPdf ? (
          <div className="flex h-full w-full flex-col gap-2">
            <iframe
              src={fileUrl}
              title="Uploaded prescription PDF"
              className="min-h-[340px] w-full flex-1 rounded-xl border border-[#DCE4DE] bg-white"
            />
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="self-end text-xs font-bold text-[#1B4332] hover:underline"
            >
              Open PDF in New Tab
            </a>
          </div>
        ) : (
          <div className="flex items-center justify-center p-3">
            <img
              src={fileUrl}
              alt="Patient uploaded prescription"
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: 'center center',
              }}
              className="max-h-[420px] rounded-xl bg-white shadow-md transition-transform duration-200 ease-out"
            />
          </div>
        )}
      </div>

      {(prescriptionNotes || fileUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E1E7E2] bg-white px-4 py-2.5 text-xs">
          <div className="text-[#48564E]">
            <span className="font-bold text-[#141A17]">Note: </span>
            <span>{prescriptionNotes || 'No special patient instructions.'}</span>
          </div>
          {fileUrl && (
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 font-bold text-[#1B4332] hover:underline"
            >
              Open Original
            </a>
          )}
        </div>
      )}
    </div>
  );
}
