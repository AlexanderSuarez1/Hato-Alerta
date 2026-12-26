import type { SVGProps } from 'react'

export function VacaIcon({
  className,
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M8 6.5C7 5.5 6.5 4 7 2.5" />
      <path d="M16 6.5C17 5.5 17.5 4 17 2.5" />
      <path d="M6.5 8L3 7.2c-.5 1.8.4 3.5 2.4 3.8L7 11.2" />
      <path d="M17.5 8L21 7.2c.5 1.8-.4 3.5-2.4 3.8L17 11.2" />
      <path d="M7.5 14L6.8 9.2A3 3 0 0 1 9.8 6h4.4a3 3 0 0 1 3 3.2L16.5 14" />
      <rect x={6.5} y={14} width={11} height={6.5} rx={3.25} />
      <path d="M10 17.2h.01" />
      <path d="M14 17.2h.01" />
    </svg>
  )
}
