import {
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  usePlotArea,
  useYAxisScale,
  XAxis,
  type XAxisTickContentProps,
  YAxis,
} from "recharts";

import type { Asset, Lot, LotStatus, Price } from "../api/queries";
import { formatDate } from "../format/date";
import { formatMoney } from "../format/money";
import { spreadLabels } from "../spreadLabels";

const HEIGHT = 180;
const EDGE = 10; // room above and below the plot, so the outermost lines and labels fit
const LABEL_HEIGHT = 14;
const LABEL_CHAR_WIDTH = 6.5; // a digit at 11px, rounded up
const INK = "var(--text-primary)";

const STATUS_COLORS: Record<LotStatus, { line: string; text: string }> = {
  green: { line: "var(--fill-success)", text: "var(--text-success)" },
  amber: { line: "var(--fill-warning)", text: "var(--text-warning)" },
  red: { line: "var(--fill-danger)", text: "var(--text-danger)" },
};
const NO_STATUS = { line: "var(--text-secondary)", text: "var(--text-secondary)" };

interface PricePoint {
  time: number;
  y: number;
  price: Price;
}

interface PurchaseLine {
  y: number;
  label: string;
  colors: { line: string; text: string };
}

/**
 * Where an amount goes on the Y axis. Recharts can only place numbers, so this is the one
 * spot where money becomes one. Use it for positions only: text comes from the API's string.
 */
const toPosition = (amount: string) => Number(amount);

/** A stock's price over time against what each lot still held was bought at. */
export function PriceChart({
  asset,
  lots,
  prices,
}: {
  asset: Asset;
  lots: Lot[];
  prices: Price[];
}) {
  if (prices.length === 0) return null; // the price history says so

  // The API sends the newest price first; the chart runs from oldest to newest.
  const points = prices
    .map((price) => ({
      time: Date.parse(price.recorded_on),
      y: toPosition(price.price),
      price,
    }))
    .reverse();
  const first = points[0]!;
  const latest = points.at(-1)!;

  // Lots bought at the same price share their status too, so one line stands for all of them.
  const lines = [...new Map(lots.map((lot) => [lot.price, lot])).values()].map((lot) => ({
    y: toPosition(lot.price),
    label: formatMoney(lot.price, asset.currency),
    colors: lot.status ? STATUS_COLORS[lot.status] : NO_STATUS,
  }));

  const ys = [...points, ...lines].map(({ y }) => y);
  const labelWidth = Math.max(0, ...lines.map(({ label }) => label.length)) * LABEL_CHAR_WIDTH;

  return (
    <figure className="price-chart" aria-label={`${asset.symbol} price chart`}>
      {/* The initial size only matters until the container is measured (never, in jsdom). */}
      <ResponsiveContainer
        width="100%"
        height={HEIGHT}
        initialDimension={{ width: 640, height: HEIGHT }}
      >
        <LineChart data={points} margin={{ top: 0, right: 8, bottom: 0, left: labelWidth + 8 }}>
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={[first.time, latest.time]}
            ticks={points.length > 1 ? [first.time, latest.time] : [first.time]}
            interval={0}
            height={24}
            axisLine={false}
            tickLine={false}
            tick={(tick: XAxisTickContentProps) => (
              <DateTick tick={tick} points={points.length > 1 ? [first, latest] : [first]} />
            )}
          />
          <YAxis
            hide
            domain={[Math.min(...ys), Math.max(...ys)]}
            padding={{ top: EDGE, bottom: EDGE }}
          />
          {lines.map(({ y, label, colors }) => (
            <ReferenceLine key={`${y} ${label}`} y={y} stroke={colors.line} strokeDasharray="4 4" />
          ))}
          <PurchaseLabels lines={lines} />
          <Line
            dataKey="y"
            type="linear"
            stroke={INK}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, fill: INK }}
            isAnimationActive={false}
          />
          <ReferenceDot x={latest.time} y={latest.y} r={4} fill={INK} stroke="none" />
          <Tooltip
            isAnimationActive={false}
            content={(props: TooltipContentProps) => {
              const point = props.payload[0]?.payload as PricePoint | undefined;
              if (!props.active || !point) return null;
              return (
                <div className="chart-tooltip">
                  <b>{formatMoney(point.price.price, asset.currency)}</b>
                  <span className="muted">{formatDate(point.price.recorded_on)}</span>
                </div>
              );
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** The first date starts at the left edge and the last one ends at the right edge, so
 * neither is cut off. A single date sits under its dot. */
function DateTick({ tick, points }: { tick: XAxisTickContentProps; points: PricePoint[] }) {
  const point = points[tick.index];
  if (!point) return null;
  const anchor = points.length === 1 ? "middle" : tick.index === 0 ? "start" : "end";
  return (
    <text x={tick.x} y={tick.y} dy={8} textAnchor={anchor} fill="var(--text-secondary)">
      {formatDate(point.price.recorded_on)}
    </text>
  );
}

/** Each purchase price on the Y axis, next to its line or as close as the others allow. */
function PurchaseLabels({ lines }: { lines: PurchaseLine[] }) {
  const scale = useYAxisScale();
  const plot = usePlotArea();
  if (!scale || !plot) return null;

  const positions = spreadLabels(
    lines.map(({ y }) => scale(y) ?? plot.y),
    LABEL_HEIGHT,
    plot.y + EDGE,
    plot.y + plot.height - EDGE,
  );
  return lines.map(({ y, label, colors }, index) => (
    <text
      key={`${y} ${label}`}
      x={plot.x - 6}
      y={positions[index]}
      dy="0.35em"
      textAnchor="end"
      fill={colors.text}
    >
      {label}
    </text>
  ));
}
