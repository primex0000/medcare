import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';

export default function SlideOverDrawer({
  isOpen,
  onClose,
  title,
  subtitle = 'MedCare Pharmacy',
  children,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[75] flex justify-end print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Animated Backdrop */}
          <motion.div
            key="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#141A17]/45 backdrop-blur-xs"
          />

          {/* Swipe-Right-to-Dismiss Panel */}
          <motion.div
            key="drawer-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
            drag="x"
            dragConstraints={{ left: 0, right: 360 }}
            dragElastic={{ left: 0.04, right: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.x > 110 || info.velocity.x > 450) {
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#DCE4DE] bg-[#F7F8F5] text-[#141A17] shadow-2xl"
          >
            {/* Subtle Swipe Handle Indicator on Left Edge */}
            <div
              className="pointer-events-none absolute left-1.5 top-1/2 hidden h-12 w-1 -translate-y-1/2 rounded-full bg-[#C8DDD0] sm:block"
              aria-hidden="true"
            />

            {/* Sticky Drawer Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#DCE4DE] bg-white px-5 py-4 sm:px-6">
              <div>
                <span className="inline-flex items-center rounded-full bg-[#E3EDE6] px-2.5 py-0.5 text-[10px] font-bold text-[#1B4332]">
                  {subtitle}
                </span>
                <h2 className="mt-1 text-lg font-extrabold text-[#141A17]">{title}</h2>
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] font-medium text-[#6B7A72] sm:inline">
                  Swipe right to close
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={`Close ${title}`}
                  className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-1.5 text-xs font-bold text-[#141A17] transition-colors hover:bg-[#E3EDE6]"
                >
                  Close ✕
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
