export function BrandLogoIcon({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const boxClass =
    size === 'lg' ? 'w-10 h-10' : size === 'sm' ? 'w-9 h-9' : 'w-9 h-9';
  const svgClass = size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  return (
    <div
      className={`${boxClass} rounded-md bg-primary-container flex items-center justify-center text-on-primary-container shrink-0`}
    >
      <svg className={svgClass} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M4 9C8.5 9.5 12.5 12.5 16 17.5C19.5 12.5 23.5 9.5 28 9C26.5 15.5 22.5 20.5 16 24.5C9.5 20.5 5.5 15.5 4 9Z"
          fill="currentColor"
        />
        {size === 'lg' && (
          <>
            <circle cx="13" cy="12" r="1.5" fill="currentColor" opacity="0.85" />
            <circle cx="19" cy="12" r="1.5" fill="currentColor" opacity="0.85" />
          </>
        )}
      </svg>
    </div>
  );
}
