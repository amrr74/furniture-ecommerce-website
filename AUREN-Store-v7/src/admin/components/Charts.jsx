/**
 * =========================================================
 * src/admin/components/Charts.jsx - small SVG charts (no chart library needed)
 *   LineChart   revenue per day, with hover tooltip
 *   DonutChart  share of each order status
 *   BarList     ranked horizontal bars (top products)
 * Charts always run left-to-right (time flows to the right), also in Arabic.
 * =========================================================
 */
import React, { useId, useState } from "react";

const W = 720;
const H = 250;
const PAD = { top: 16, right: 16, bottom: 30, left: 52 };

/** Rounds the top of the scale to a "nice" number so the grid lines look clean. */
function niceMax(value) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const n = value / power;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * power;
}

export function LineChart({ data, formatValue, ariaLabel, valueHeader = "Value" }) {
  const gradientId = useId().replace(/:/g, "");
  const [active, setActive] = useState(null);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v) => PAD.top + innerH - (v / max) * innerH;
  const line = data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = data.length
    ? `${line} L${x(data.length - 1).toFixed(1)},${PAD.top + innerH} L${x(0).toFixed(1)},${PAD.top + innerH} Z`
    : "";
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = Math.max(1, Math.ceil(data.length / 6));

  const onMove = (event) => {
    if (data.length === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    const index = data.length <= 1 ? 0 : Math.round(((px - PAD.left) / innerW) * (data.length - 1));
    setActive(Math.min(data.length - 1, Math.max(0, index)));
  };

  const point = active !== null ? data[active] : null;
  return (
    <div className="adm-chart" dir="ltr">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={ariaLabel}
        onMouseMove={onMove}
        onMouseLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--brass)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--brass)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(max * tick)} y2={y(max * tick)} className="adm-chart-grid" />
            <text x={PAD.left - 10} y={y(max * tick) + 4} textAnchor="end" className="adm-chart-axis">
              {formatValue(max * tick, true)}
            </text>
          </g>
        ))}
        {data.map(
          (d, i) =>
            i % labelEvery === 0 && (
              <text key={d.label} x={x(i)} y={H - 8} textAnchor="middle" className="adm-chart-axis">
                {d.label}
              </text>
            )
        )}
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} className="adm-chart-line" />
        {point && (
          <g>
            <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + innerH} className="adm-chart-cursor" />
            <circle cx={x(active)} cy={y(point.value)} r="5" className="adm-chart-dot" />
          </g>
        )}
      </svg>
      {point && (
        <div className="adm-chart-tip" style={{ left: `${(x(active) / W) * 100}%` }}>
          <strong>{formatValue(point.value)}</strong>
          <span>{point.label}</span>
        </div>
      )}
      <table className="visually-hidden">
        <thead>
          <tr>
            <th>{ariaLabel}</th>
            <th>{valueHeader}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{formatValue(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DonutChart({ segments, centerLabel, ariaLabel }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="adm-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={ariaLabel} dir="ltr">
        <circle cx="70" cy="70" r={R} className="adm-donut-track" />
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s) => {
              const length = (s.value / total) * C;
              const circle = (
                <circle
                  key={s.key}
                  cx="70"
                  cy="70"
                  r={R}
                  className="adm-donut-seg"
                  stroke={s.color}
                  strokeDasharray={`${length} ${C - length}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 70 70)"
                />
              );
              offset += length;
              return circle;
            })}
        <text x="70" y="68" textAnchor="middle" className="adm-donut-total">
          {total}
        </text>
        <text x="70" y="86" textAnchor="middle" className="adm-donut-label">
          {centerLabel}
        </text>
      </svg>
      <ul className="adm-legend">
        {segments.map((s) => (
          <li key={s.key}>
            <span className="adm-legend-dot" style={{ background: s.color }} />
            <span className="adm-legend-name">{s.label}</span>
            <strong>{s.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarList({ items }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="adm-bars">
      {items.map((item) => (
        <li key={item.key}>
          <div className="adm-bars-head">
            <span className="adm-bars-name">{item.label}</span>
            <span className="adm-bars-value">{item.valueLabel}</span>
          </div>
          <div className="adm-bars-track">
            <div className="adm-bars-fill" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
          {item.sub && <span className="adm-bars-sub">{item.sub}</span>}
        </li>
      ))}
    </ul>
  );
}