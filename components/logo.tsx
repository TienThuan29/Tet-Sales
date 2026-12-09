import { cn } from "@/lib/utils";

/** T&N monogram: a gift box whose ribbon forms the ampersand. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-label="T&N" role="img" className={cn("size-8", className)}>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="currentColor" />
      <path d="M16 1v30M1 12h30" stroke="var(--background, #fff)" strokeWidth="1.5" opacity=".35" />
      <path
        d="M16 12c-2.5-4.5-7-4.5-7-1.8 0 1.8 3.5 1.8 7 1.8Zm0 0c2.5-4.5 7-4.5 7-1.8 0 1.8-3.5 1.8-7 1.8Z"
        fill="none"
        stroke="var(--background, #fff)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <text
        x="16"
        y="25"
        textAnchor="middle"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="9.5"
        fontWeight="800"
        fill="var(--background, #fff)"
      >
        T&amp;N
      </text>
    </svg>
  );
}
