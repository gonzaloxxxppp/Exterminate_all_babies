import type { ReactNode } from "react";

interface ObjectiveBackdropProps {
  children: ReactNode;
}

export default function ObjectiveBackdrop({ children }: ObjectiveBackdropProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#88858b] select-none">
      {/* Curved green ground matching Image 3 */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <rect width="1440" height="900" fill="#88858b" />
        <path
          d="M 0 568 Q 720 538 1440 568 L 1440 900 L 0 900 Z"
          fill="#008000"
          stroke="#000000"
          strokeWidth="2.5"
        />
      </svg>

      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center px-6 py-10">
        {children}
      </div>
    </div>
  );
}
