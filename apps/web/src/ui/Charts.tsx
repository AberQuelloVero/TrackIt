export type Tone = 'expense' | 'income' | 'net';

export interface BarItem {
  key: string;
  label: string;
  /** Tooltip / accessible text for the column. */
  title: string;
  bars: { value: number; tone: Tone }[];
  /** Optional whisker (e.g. forecast range), same unit as `value`. */
  band?: { low: number; high: number };
  highlight?: boolean;
  onSelect?(): void;
}

export interface BarChartProps {
  items: readonly BarItem[];
  label: string;
}

/** Hand-written bar chart made of plain HTML boxes: no chart library, resizes with the layout. */
export function BarChart({ items, label }: BarChartProps) {
  const max = Math.max(1, ...items.flatMap((item) => [...item.bars.map((bar) => bar.value), item.band?.high ?? 0]));
  const pct = (value: number) => `${Math.min(100, (Math.max(0, value) / max) * 100).toFixed(2)}%`;

  return (
    <div className={items.length > 14 ? 'chart dense' : 'chart'} role="group" aria-label={label}>
      {items.map((item) => {
        const body = (
          <>
            <span className="chart-track">
              {item.bars.map((bar, index) => (
                <span key={index} className={`chart-bar tone-${bar.tone}`} style={{ height: pct(bar.value) }} />
              ))}
              {item.band ? (
                <span className="chart-band" style={{ bottom: pct(item.band.low), height: `calc(${pct(item.band.high)} - ${pct(item.band.low)})` }} />
              ) : null}
            </span>
            <span className="chart-label">{item.label}</span>
          </>
        );
        const className = item.highlight ? 'chart-col highlight' : 'chart-col';
        return item.onSelect ? (
          <button key={item.key} type="button" className={className} title={item.title} aria-label={item.title} onClick={item.onSelect}>
            {body}
          </button>
        ) : (
          <div key={item.key} className={className} title={item.title} role="img" aria-label={item.title}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export interface ShareBarProps {
  parts: readonly { label: string; value: number; tone: 'recurring' | 'oneoff' }[];
}

/** Two-segment horizontal bar (e.g. recurring vs one-off). */
export function ShareBar({ parts }: ShareBarProps) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div className="share-bar" role="img" aria-label={parts.map((part) => `${part.label}: ${Math.round(total ? (part.value / total) * 100 : 0)}%`).join(', ')}>
      {parts.map((part) => (
        <span key={part.label} className={`share-part tone-${part.tone}`} style={{ flexGrow: total ? part.value : 1 }} />
      ))}
    </div>
  );
}
