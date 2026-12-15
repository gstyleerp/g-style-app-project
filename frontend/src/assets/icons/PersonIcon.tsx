import type { IconProps } from "./types";

export function PersonIcon(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="6.5" r="3.7" />
      <path d="M4 21v-2a8 8 0 0 1 16 0v2z" />
    </svg>
  );
}
