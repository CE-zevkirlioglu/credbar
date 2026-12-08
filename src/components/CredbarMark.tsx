// The Credbar mark: a "C" with a keyhole. Same glyph as the menu bar /
// taskbar icon and the app icon (src-tauri/icons).

export function CredbarGlyph({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M18 7.2A7.6 7.6 0 1 0 18 16.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="12" cy="10.9" r="2.2" fill="currentColor" />
      <rect x="11.2" y="11.2" width="1.6" height="3.6" rx="0.55" fill="currentColor" />
    </svg>
  );
}

/** App-icon tile: white glyph on the indigo gradient. */
export function CredbarAppIcon({ size = 40 }: { size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center bg-gradient-to-b from-[#6E70F7] to-[#4338CA] text-white shadow-[0_2px_8px_-2px_rgba(67,56,202,0.6),inset_0_0.5px_0_rgba(255,255,255,0.3)]"
      style={{ width: size, height: size, borderRadius: size * 0.27 }}
    >
      <CredbarGlyph size={Math.round(size * 0.68)} />
    </div>
  );
}
