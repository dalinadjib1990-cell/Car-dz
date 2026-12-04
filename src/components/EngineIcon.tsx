import React from 'react';

interface EngineIconProps {
  className?: string;
  size?: number;
}

export function EngineIcon({ className = '', size = 20 }: EngineIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Top valve cover / oil cap */}
      <path d="M7 6h8" />
      <path d="M11 6V3.5" />
      <path d="M9 3.5h4" />
      {/* Main engine block */}
      <path d="M5 10V8.5A1.5 1.5 0 0 1 6.5 7h8.2a1.5 1.5 0 0 1 1.2.6l1.7 2.4h2a1.4 1.4 0 0 1 1.4 1.4v4.2a1.4 1.4 0 0 1-1.4 1.4h-1.8l-1.3 1.9a1.5 1.5 0 0 1-1.2.6H7.8a1.5 1.5 0 0 1-1.3-.7L5 16.5V10Z" />
      {/* Air intake / left pulley */}
      <path d="M2 10v6" />
      <path d="M2 13h3" />
      {/* Diagnostic spark / pulse inside block */}
      <path d="M9.5 13h1.3l1.1-2 1.4 4 1.1-2h1.3" />
    </svg>
  );
}
