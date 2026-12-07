export const HONEYBEE_LOGO_URL = '/assets/aistudio/IMG_20261207_152611_25322fea.png';

export function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <img
      src={HONEYBEE_LOGO_URL}
      alt="HoneyBee Logo"
      className={`${className} object-contain select-none drop-shadow-[0_2px_8px_rgba(245,158,11,0.28)]`}
      draggable={false}
    />
  );
}

