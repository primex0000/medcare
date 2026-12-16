import { AnimatePresence, motion } from 'framer-motion';
import { useCart } from '../context/CartContext.jsx';
import { useStore } from '../context/StoreContext.jsx';

export default function CartToast() {
  const { toast, dismissToast, totalItems } = useCart();
  const { openCartDrawer } = useStore();

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 20, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-5 z-50 flex items-center gap-3 rounded-full border border-[#2D5944] bg-[#1B4332] px-4 py-2.5 text-sm text-white shadow-xl print:hidden"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-bold text-[#1B4332]">
            ✓
          </span>
          <span className="text-xs font-semibold sm:text-sm">{toast.message}</span>
          <button
            type="button"
            onClick={() => {
              dismissToast();
              openCartDrawer();
            }}
            className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#1B4332] hover:bg-[#E3EDE6]"
          >
            Cart ({totalItems}) →
          </button>
          <button
            type="button"
            onClick={dismissToast}
            className="px-1 text-xs text-emerald-100/80 hover:text-white"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
