import { useId } from 'react';
import { overlap, paddedDomain, placeTag, smoothPath, type Box, type Point } from '../lib/chart';

const W = 390;
const H = 230;
const PAD_X = 20;
const TOP = 40;
const BOTTOM = 30;

export interface ChartLabel {
  x: number;
  text: string;
}

/** Erste Beschriftung bündig links, letzte bündig rechts, eine einzelne mittig. */
function xLabelAnchor(index: number, count: number): 'start' | 'middle' | 'end' {
  if (count > 1 && index === 0) return 'start';
  if (count > 1 && index === count - 1) return 'end';
  return 'middle';
}

/**
 * Liniendiagramm nach DESIGN.md: geschwungene gelbe Linie mit Verlauf darunter, Einzelwerte als
 * kleine graue Punkte, der letzte Punkt der Linie hervorgehoben mit Schildchen. Ohne eigene Karte.
 * x ist eine fortlaufende Zahl (z. B. Tage), y der Wert.
 */
export default function LineChart({
  line,
  marks = [],
  xDomain,
  xLabels = [],
  yFormat,
  tag,
  label,
}: {
  line: Point[];
  marks?: Point[];
  xDomain: [number, number];
  xLabels?: ChartLabel[];
  yFormat: (value: number) => string;
  /** Text im Schildchen am hervorgehobenen Punkt */
  tag: string;
  /** Beschreibung für Bildschirmleser */
  label: string;
}) {
  const gradientId = useId();
  const [yMin, yMax] = paddedDomain([...line, ...marks].map((p) => p.y));
  const [x0, x1] = xDomain;

  const sx = (x: number) => (x1 === x0 ? W / 2 : PAD_X + ((x - x0) / (x1 - x0)) * (W - 2 * PAD_X));
  const sy = (y: number) => TOP + (1 - (y - yMin) / (yMax - yMin)) * (H - TOP - BOTTOM);

  const scaled = line.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
  const path = smoothPath(scaled);
  const first = scaled[0];
  const last = scaled[scaled.length - 1];
  const baseline = H - BOTTOM;
  const area = scaled.length > 1 ? `${path}L${last.x},${baseline}L${first.x},${baseline}Z` : '';

  // Zwei Hilfslinien mit Wert, kaum sichtbar
  const gridValues = [yMin + (yMax - yMin) * 0.25, yMin + (yMax - yMin) * 0.75];

  const tagWidth = tag.length * 7.6 + 22;
  const tagHeight = 28;
  // Achsentext (12 px) als Hindernis fürs Schildchen, mit etwas Luft rundherum
  const textWidth = (text: string) => text.length * 7 + 8;
  // Hilfslinien-Werte stehen rechts, außer der hervorgehobene Punkt sitzt genau dort: dann links.
  const dot: Box | undefined = last && { x: last.x - 12, y: last.y - 12, width: 24, height: 24 };
  const gridLabels = gridValues.map((value) => {
    const text = yFormat(value);
    const w = textWidth(text);
    const right: Box = { x: W - PAD_X - w + 4, y: sy(value) - 20, width: w, height: 18 };
    const left = dot !== undefined && overlap(right, dot) > 0;
    return { value, text, left, box: left ? { ...right, x: PAD_X - 4 } : right };
  });
  const axisLabels: Box[] = [
    ...gridLabels.map((item) => item.box),
    ...xLabels.map((item, index) => {
      const w = textWidth(item.text);
      const anchor = xLabelAnchor(index, xLabels.length);
      const left = anchor === 'start' ? sx(item.x) - 4 : anchor === 'end' ? sx(item.x) - w + 4 : sx(item.x) - w / 2;
      return { x: left, y: H - 24, width: w, height: 20 };
    }),
  ];
  const { x: tagX, y: tagY } = last
    ? placeTag(last, { width: tagWidth, height: tagHeight }, axisLabels, { width: W, height: H })
    : { x: 0, y: 0 };

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="chart__area-top" />
          <stop offset="100%" className="chart__area-bottom" />
        </linearGradient>
      </defs>

      {gridLabels.map(({ value, text, left }) => (
        <g key={value}>
          <line className="chart__grid" x1={0} x2={W} y1={sy(value)} y2={sy(value)} />
          <text className="chart__axis" x={left ? PAD_X : W - PAD_X} y={sy(value) - 6} textAnchor={left ? 'start' : 'end'}>
            {text}
          </text>
        </g>
      ))}

      {area && <path d={area} fill={`url(#${gradientId})`} />}

      {marks.map((p) => (
        <circle key={`${p.x}-${p.y}`} className="chart__mark" cx={sx(p.x)} cy={sy(p.y)} r={3} />
      ))}

      {scaled.length > 1 && <path className="chart__line" d={path} />}

      {last && (
        <>
          <rect className="chart__tag" x={tagX} y={tagY} width={tagWidth} height={tagHeight} rx={14} />
          <text
            className="chart__tag-text"
            x={tagX + tagWidth / 2}
            y={tagY + tagHeight / 2}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {tag}
          </text>
          <circle className="chart__highlight" cx={last.x} cy={last.y} r={7} />
        </>
      )}

      {xLabels.map((item, index) => (
        <text
          key={item.x}
          className="chart__axis"
          x={sx(item.x)}
          y={H - 8}
          textAnchor={xLabelAnchor(index, xLabels.length)}
        >
          {item.text}
        </text>
      ))}
    </svg>
  );
}
