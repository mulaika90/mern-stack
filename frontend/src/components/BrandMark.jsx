export default function BrandMark() {
  return (
    <a className="brand-mark" href="/" aria-label="Sahulat home">
      <span className="brand-icon" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <circle cx="11" cy="16" r="8" fill="#22d3ee" opacity=".95" />
          <circle cx="21" cy="16" r="8" fill="#0ea5a4" opacity=".95" />
          <circle cx="16" cy="16" r="8" fill="#087e91" opacity=".65" />
        </svg>
      </span>
      <span>Sahulat</span>
    </a>
  );
}
