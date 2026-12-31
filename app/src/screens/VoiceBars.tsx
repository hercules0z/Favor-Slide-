const SHAPE = [0.3, 0.65, 1, 0.55, 0.8, 0.25];

/** Shows how loud the microphone is. Without a level, it shows a fixed shape. */
export function VoiceBars({ level }: { level: number | null }) {
  return (
    <div className="voice-bars" aria-hidden="true">
      {SHAPE.map((size, i) => (
        <span
          key={i}
          style={{ height: `${level === null ? size * 100 : Math.max(12, size * level * 100)}%` }}
        />
      ))}
    </div>
  );
}
