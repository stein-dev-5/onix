// Minimal line icons (24×24, stroke = currentColor).
const P: Record<string, string> = {
  psychology: 'M12 21s-7-4.35-9.5-8.5C.6 9.3 2.4 5 6.3 5c2.1 0 3.4 1.2 4.2 2.4h1C12.3 6.2 13.6 5 15.7 5c3.9 0 5.7 4.3 3.8 7.5C19 16.65 12 21 12 21z',
  coaching: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.2 5.8-2.6 5.8-5.8 2.6 2.6-5.8 5.8-2.6z',
  law: 'M12 3v18M5 21h14M7 7h10M7 7 4 13a3 3 0 0 0 6 0L7 7zm10 0-3 6a3 3 0 0 0 6 0l-3-6z',
  plumbing: 'M12 3s6 6.4 6 10.5A6 6 0 0 1 6 13.5C6 9.4 12 3 12 3z',
  electrics: 'M13 2 4 14h7l-1 8 9-12h-7l1-8z',
  repair: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6z',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.9 2.1z',
  video: 'M23 7l-7 5 7 5V7zM1 5h15v14H1z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm10 17-5-5',
  wallet: 'M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2',
  shield: 'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3zm-3 10 2 2 4-4',
  star: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5v5l3 3',
  refund: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  download: 'M12 3v12m0 0-5-5m5 5 5-5M4 21h16',
  chevron: 'M6 9l6 6 6-6',
  android: 'M7 9h10v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9zm0 0a5 5 0 0 1 10 0M9 6 7.5 4M15 6l1.5-2M4.5 10v5M19.5 10v5M10 18v3M14 18v3',
};

export function Icon({ name, size = 22, fill = false }: { name: string; size?: number; fill?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={P[name] ?? P.user} />
    </svg>
  );
}
