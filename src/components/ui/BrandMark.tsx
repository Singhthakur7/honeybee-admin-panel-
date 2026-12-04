export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18 2.5L31.4 10.25V25.75L18 33.5L4.6 25.75V10.25L18 2.5Z"
        fill="#F59E0B"
        fillOpacity="0.14"
        stroke="#F59E0B"
        strokeWidth="1.75"
      />
      <path
        d="M18 8.5L26.2 13.25V22.75L18 27.5L9.8 22.75V13.25L18 8.5Z"
        fill="#FBBF24"
        fillOpacity="0.24"
        stroke="#FBBF24"
        strokeWidth="1.4"
      />
      <path
        d="M18 13.5L21.9 15.75V20.25L18 22.5L14.1 20.25V15.75L18 13.5Z"
        fill="#F59E0B"
      />
    </svg>
  );
}
