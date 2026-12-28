type Props = {
  values: Array<number | null>;
  labels: string[];
};

const WIDTH = 96;
const HEIGHT = 24;
const PADDING = 2;

export function MonthlyCtrSparkline({ values, labels }: Props) {
  const defined = values.filter((value): value is number => value !== null);
  if (defined.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  const max = Math.max(...defined, 1);
  const step = values.length > 1 ? (WIDTH - PADDING * 2) / (values.length - 1) : 0;
  const points = values.flatMap((value, index) => {
    if (value === null) return [];
    const x = PADDING + index * step;
    const y = HEIGHT - PADDING - (value / max) * (HEIGHT - PADDING * 2);
    return [{ x, y, value, label: labels[index] }];
  });

  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="CTR mensual">
      <polyline
        points={points.map((point) => `${point.x},${point.y}`).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="text-primary"
      />
      {points.map((point) => (
        <circle key={point.label} cx={point.x} cy={point.y} r={1.5} className="fill-primary">
          <title>{`${point.label}: ${point.value.toFixed(1)}%`}</title>
        </circle>
      ))}
    </svg>
  );
}
