/** The same geometry is used for the wordmark, social preview and app icons. */
export function RadarMark({ size = 36 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#13132b" />
      <path d="M39 10A23 23 0 0 0 10 39M25 54A23 23 0 0 0 54 25"
        stroke="#a79bff" strokeWidth="5" strokeLinecap="round" />
      <path d="M14 50 30 17Q32 13 34 17L48 45 37 40 32 29 24 46Z" fill="#70f6c4" />
      <path d="m14 50 17-7 6-10Z" fill="#31caa7" />
      <circle cx="49" cy="15" r="6" fill="#70f6c4" />
    </svg>
  )
}
