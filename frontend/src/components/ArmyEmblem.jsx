// An original, generic defence/military-style badge (shield + star +
// laurel hairlines) drawn from scratch for the header brand mark - NOT a
// reproduction of any real service's official emblem or insignia, since
// that would be copyrighted/trademarked government material. This is
// purely a stylised "this is a defence application" visual cue in the
// app's own brand colours.
function ArmyEmblem({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M24 4 L40 10 V22 C40 32 33 40 24 44 C15 40 8 32 8 22 V10 Z"
        fill="var(--accent, #14568c)"
      />
      <path
        d="M24 4 L40 10 V22 C40 32 33 40 24 44 C15 40 8 32 8 22 V10 Z"
        stroke="var(--saffron, #a85711)"
        strokeWidth="1.4"
      />
      <path
        d="M24 9 L35.2 13.2V22C35.2 29.6 30.4 35.8 24 39 C17.6 35.8 12.8 29.6 12.8 22V13.2Z"
        fill="var(--accent-hi, #1d74b8)"
        opacity="0.55"
      />
      <path
        d="M24 14 L27.05 20.2 L33.8 21.1 L28.9 25.75 L30.1 32.5 L24 29.25 L17.9 32.5 L19.1 25.75 L14.2 21.1 L20.95 20.2 Z"
        fill="#ffffff"
      />
    </svg>
  );
}

export default ArmyEmblem;
