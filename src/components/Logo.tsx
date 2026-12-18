export default function Logo({
  compact = false,
  siteName = "MovieFox",
  logoUrl = "",
}: {
  compact?: boolean;
  siteName?: string;
  logoUrl?: string;
}) {
  const isDefaultName = !siteName || siteName === "MovieFox";
  return (
    <span className="inline-flex items-center gap-2">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={siteName || "Logo"} className="h-9 w-9 rounded-xl object-cover" />
      ) : (
        <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-fox-400 via-fox-500 to-cyan-400 shadow-[0_6px_24px_-6px_rgba(0,224,122,0.8)]">
          <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
            <path d="M5 4l6 5h10l6-5-1.5 9.5c1.2 2 1.5 4.4 1.5 6.5 0 5-4.5 8-10 8s-10-3-10-8c0-2.1.3-4.5 1.5-6.5L5 4z" fill="#05140d" />
            <path d="M11 15l4 2.6L11 20l-1-3.2L11 15zM21 15l-4 2.6 4 2.4 1-3.2L21 15z" fill="#7dffc4" />
            <path d="M13.5 20.5c1.5 1.2 3.5 1.2 5 0l-2.5 4.2-2.5-4.2z" fill="#00e07a" />
          </svg>
        </span>
      )}
      {!compact && (
        <span className="font-display text-[21px] font-bold leading-none tracking-tight">
          {isDefaultName ? (
            <>
              Movie<span className="fox-text">Fox</span>
            </>
          ) : (
            siteName
          )}
        </span>
      )}
    </span>
  );
}
