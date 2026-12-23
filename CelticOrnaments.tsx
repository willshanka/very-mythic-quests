import React from "react";

export const CelticDivider: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    className={`celtic-divider ${className}`}
    viewBox="0 0 360 18"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <path
      d="M0 9h128c8 0 12-5 20-5s12 10 20 10c6 0 9-5 12-5s6 5 12 5c8 0 12-10 20-10s12 5 20 5h128"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <circle cx="180" cy="9" r="3" fill="#c4ab7d" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const CornerKnot: React.FC<{ position: "tl" | "tr" | "bl" | "br" }> = ({ position }) => (
  <svg
    className={`corner-knot corner-${position}`}
    viewBox="0 0 42 42"
    aria-hidden="true"
  >
    <path
      d="M3 39V15C3 8.4 8.4 3 15 3h24"
      fill="none"
      stroke="#4f7777"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M9 33V17c0-4.4 3.6-8 8-8h16"
      fill="none"
      stroke="#c4ab7d"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M9 17c0-4 3.5-8 8-8 0 4.5-3.5 8-8 8Z"
      fill="#7fa19a"
      fillOpacity="0.45"
      stroke="#385757"
      strokeWidth="1.1"
    />
  </svg>
);
