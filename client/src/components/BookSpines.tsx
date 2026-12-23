const SPINES = [
  { width: 34, height: 128, color: '#7b2d26', band: '#e8c9a0' },
  { width: 26, height: 112, color: '#2f4f3e', band: '#d9c28a' },
  { width: 42, height: 140, color: '#20396b', band: '#e9e4d6' },
  { width: 22, height: 120, color: '#e2a63d', band: '#3b2a1a' },
  { width: 36, height: 104, color: '#173d34', band: '#6fa287' },
  { width: 30, height: 134, color: '#5b4a3a', band: '#d9c28a' },
  { width: 40, height: 118, color: '#a9a79d', band: '#33271d' },
  { width: 24, height: 126, color: '#97301f', band: '#f6e6cf' },
];

/** Estante decorativo con lomos de libros. */
export function BookSpines() {
  return (
    <div className="book-spines" aria-hidden="true">
      {SPINES.map(({ width, height, color, band }) => (
        <span key={color} style={{ width, height, backgroundColor: color, color: band }} />
      ))}
    </div>
  );
}
