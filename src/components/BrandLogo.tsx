"use client";

import { useId } from "react";

export function BrandLogo({ size = 34 }: { size?: number }) {
  const rawId = useId();
  const gradId = `vp_grad_${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="12" fill="#0B63F6" />
      <rect width="40" height="40" rx="12" fill={`url(#${gradId})`} />
      <path
        d="M14.5 29V11.5H21.2C24.9 11.5 27.3 13.7 27.3 17.1C27.3 20.5 24.9 22.7 21.2 22.7H18.1V29H14.5ZM18.1 19.6H20.8C22.6 19.6 23.7 18.6 23.7 17.1C23.7 15.6 22.6 14.6 20.8 14.6H18.1V19.6Z"
        fill="white"
      />
      <circle cx="29.5" cy="10.5" r="3" fill="#34D399" />
      <circle
        cx="29.5"
        cy="10.5"
        r="5.2"
        stroke="#34D399"
        strokeOpacity="0.45"
        strokeWidth="1.4"
      />
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="0"
          x2="40"
          y2="40"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#0B63F6" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
      </defs>
    </svg>
  );
}
