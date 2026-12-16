import { useEffect, useState } from 'react';

export function getCategoryFallbackImage(category = '', dosageTag = '') {
  const cat = String(category).toLowerCase();
  const dosage = String(dosageTag).toLowerCase();

  if (cat.includes('equipment') || cat.includes('device') || dosage.includes('device') || dosage.includes('strip')) {
    return '/images/medicines/fallback-device.svg';
  }
  if (cat.includes('first aid') || cat.includes('surgical') || dosage.includes('bandage') || dosage.includes('mask') || dosage.includes('kit') || dosage.includes('surgical') || dosage.includes('antiseptic')) {
    return '/images/medicines/fallback-surgical.svg';
  }
  if (cat.includes('personal') || cat.includes('baby') || dosage.includes('baby') || dosage.includes('ortho') || dosage.includes('sachet')) {
    return '/images/medicines/fallback-personal-care.svg';
  }
  if (dosage.includes('syrup') || dosage.includes('suspension') || dosage.includes('liquid')) {
    return '/images/medicines/fallback-syrup.svg';
  }
  if (dosage.includes('capsule')) {
    return '/images/medicines/fallback-capsule.svg';
  }
  if (cat.includes('vitamin') || cat.includes('supplement')) {
    return '/images/medicines/fallback-supplement.svg';
  }
  if (dosage.includes('tablet') || cat.includes('pain') || cat.includes('cardiac') || cat.includes('diabetes') || cat.includes('antibiotic')) {
    return '/images/medicines/fallback-tablet.svg';
  }
  return '/images/medicines/fallback-default.svg';
}

export default function MedicineImage({
  src,
  name = 'Medicine',
  category = '',
  dosageTag = '',
  className = '',
  imgClassName = 'h-full w-full object-contain',
}) {
  const categoryFallback = getCategoryFallbackImage(category, dosageTag);
  const initialSrc = src || categoryFallback;

  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [stage, setStage] = useState(src ? 0 : 1);

  useEffect(() => {
    setCurrentSrc(src || categoryFallback);
    setStage(src ? 0 : 1);
  }, [src, categoryFallback]);

  function handleError() {
    if (stage === 0) {
      setStage(1);
      setCurrentSrc(categoryFallback);
    } else if (stage === 1 && currentSrc !== '/images/medicines/fallback-default.svg') {
      setStage(2);
      setCurrentSrc('/images/medicines/fallback-default.svg');
    } else {
      setStage(3);
    }
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-[#F2F5F1] ${className}`}
    >
      {stage < 3 ? (
        <img
          src={currentSrc}
          alt={name}
          loading="lazy"
          onError={handleError}
          className={imgClassName}
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-8 w-8 text-[#1B4332]"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M12 8v8M8 12h8" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
