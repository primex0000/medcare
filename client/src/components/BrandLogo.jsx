export function BrandLogo({ variant = 'dark', showStoreName = true }) {
  const isLight = variant === 'light';

  return (
    <div className="flex items-center gap-2.5">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 ${
          isLight
            ? 'bg-white/15 text-white ring-1 ring-white/25'
            : 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]'
        }`}
      >
        <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6" aria-hidden="true">
          <path
            d="M14 4v20M4 14h20"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M11 5.5h6v5.5h5.5v6H17v5.5h-6V17H5.5v-6H11V5.5Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 21.5c1-4.5 4.2-7.5 9-8.5-1 4.8-4 7.8-9 8.5Z"
            fill="currentColor"
            opacity="0.9"
          />
        </svg>
      </span>
      <div className="leading-tight">
        <span
          className={`block text-lg font-extrabold tracking-tight ${
            isLight ? 'text-white' : 'text-[#141A17]'
          }`}
        >
          MedCare
        </span>
        {showStoreName && (
          <span
            className={`block text-[11px] font-semibold ${
              isLight ? 'text-emerald-100/85' : 'text-[#486655]'
            }`}
          >
            Pharmacy Store
          </span>
        )}
      </div>
    </div>
  );
}
