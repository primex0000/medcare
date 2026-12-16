import { useAuth } from '../context/AuthContext.jsx';

export default function Footer() {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <footer className="mt-8 border-t border-[#C8DDD0] bg-white/85 backdrop-blur-xs print:hidden">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-[#4B5B53] sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-bold text-[#141A17]">
            MedCare Pharmacy
          </p>
          <p className="mt-0.5">
            100 Feet Road, Indiranagar, Bengaluru, Karnataka - 560038 • Open Daily: 8:00 AM – 10:30 PM
          </p>
        </div>

        <div className="space-y-0.5 md:text-right">
          <p>
            Drug License Form 20: <span className="font-mono font-semibold text-[#141A17]">KA-BLR-2026-4419</span> •
            Form 21: <span className="font-mono font-semibold text-[#141A17]">KA-BLR-2026-4420</span>
          </p>
          <p>
            Registered Pharmacist: <span className="font-semibold text-[#141A17]">Dr. Priya Nair</span> (Reg. No.{' '}
            <span className="font-mono font-semibold text-[#141A17]">KSPC-48219</span>) • GSTIN:{' '}
            <span className="font-mono font-semibold text-[#141A17]">29AABCM1234F1Z5</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
