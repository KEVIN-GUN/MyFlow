interface BrandLogoProps {
  size?: number;
  className?: string;
  monochrome?: boolean;
}

/**
 * Geometric Twin-Ribbon Ledger "M" Flow Mark for MyFlow.
 * Built on a 256x256 integer grid with exact 0/45/90 deg angles,
 * consistent 32-unit ribbon weights, and a 15.6-unit negative-space
 * flow channel so the mark holds at 16px, 36px, and single-color use.
 */
export function BrandLogo({
  size = 36,
  className,
  monochrome = false,
}: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {!monochrome && (
        <rect
          x="0"
          y="0"
          width="256"
          height="256"
          rx="56"
          fill="var(--brand-tile)"
        />
      )}
      <path
        d="M48 194V62H80L117 99L95 121L80 106V194H48Z"
        fill={monochrome ? "currentColor" : "var(--brand-stroke-primary)"}
      />
      <path
        d="M106 132L176 62H208V194H176V106L128 154L106 132Z"
        fill={monochrome ? "currentColor" : "var(--brand-stroke-accent)"}
      />
    </svg>
  );
}
