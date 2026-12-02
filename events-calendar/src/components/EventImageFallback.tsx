import { useId } from "react";

/** Teal stand-in when an event has no cover, or the cover fails to load. */
export function EventImageFallback({ category }: { category: string }) {
  const gid = `event-sun-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div aria-hidden className="absolute inset-0 bg-[#0F5C6E]">
      <svg
        viewBox="0 0 120 72"
        className="absolute top-[38%] left-1/2 w-[42%] max-w-36 -translate-x-1/2 -translate-y-1/2 sm:top-[36%] sm:w-[74%] sm:max-w-none"
        aria-hidden
      >
        <title>Sun over waves</title>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FECD6E" />
            <stop offset="100%" stopColor="#FFB547" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="31" r="13" fill={`url(#${gid})`} />
        <path
          d="M0 44 Q15 36 30 44 T60 44 T90 44 T120 44"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M0 54 Q15 46 30 54 T60 54 T90 54 T120 54"
          fill="none"
          stroke="#FFF6EA"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M0 64 Q15 56 30 64 T60 64 T90 64 T120 64"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.25"
          strokeLinecap="round"
          opacity="0.65"
        />
      </svg>
      {category ? (
        <span
          title={category}
          className="absolute inset-x-2 bottom-2 truncate text-center text-[0.7rem] font-bold tracking-[0.14em] text-[#FFF6EA] uppercase sm:inset-x-1 sm:bottom-1 sm:text-[0.5rem] sm:tracking-[0.08em]"
        >
          {category}
        </span>
      ) : null}
    </div>
  );
}
