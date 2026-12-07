import React, { useMemo, useState } from 'react';
import {
  ChartPoint,
  evaluateScholarship,
  formatSignedWon,
  SEMESTER_TOTAL_WEEKS,
} from '../types';

interface PnLChartProps {
  points: ChartPoint[];
  currentWeek: number;
  currentPnL: number;
  tuition: number;
  initialGpa: number;
}

const VIEW_W = 680;
const VIEW_H = 236;
const PAD_L = 62;
const PAD_R = 16;
const PAD_T = 18;
const PAD_B = 28;
const PLOT_W = VIEW_W - PAD_L - PAD_R;
const PLOT_H = VIEW_H - PAD_T - PAD_B;

function formatCompactWon(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : val > 0 ? '+' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 10_000) {
    return `${sign}${Math.round(abs / 10_000)}만`;
  }
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}`;
}

/**
 * Computes the deterministic "수업 올인 벤치마크" (100% focused study + periodic rest/coffee)
 * trajectory from week 0 to 15 based on the student's tuition and starting GPA.
 */
function buildStudyAllInBenchmark(tuition: number, initialGpa: number): { week: number; value: number }[] {
  const result: { week: number; value: number }[] = [];
  let gpa = initialGpa;
  let expense = 0;

  for (let step = 0; step <= 75; step++) {
    const wk = (step / 75) * SEMESTER_TOTAL_WEEKS;
    if (step > 0) {
      const dw = SEMESTER_TOTAL_WEEKS / 75;
      const inExam = (wk >= 6 && wk < 8) || wk >= 13;
      // Study ~80% of the time with light coffee top-ups, no skipped classes
      gpa = Math.min(4.5, gpa + 0.135 * dw * (inExam ? 2 : 1));
      if (step % 15 === 0) {
        expense += 2_000;
      }
    }
    const sch = evaluateScholarship(gpa, tuition).amount;
    result.push({ week: wk, value: sch - expense });
  }
  return result;
}

export function PnLChart({
  points,
  currentWeek,
  currentPnL,
  tuition,
  initialGpa,
}: PnLChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const benchmarkPoints = useMemo(
    () => buildStudyAllInBenchmark(tuition, initialGpa),
    [tuition, initialGpa]
  );

  const chartData = useMemo(() => {
    const safePoints =
      points.length > 0
        ? points
        : [{ week: 0, netPnL: currentPnL, albaIncome: 0, wastedTotal: 0, scholarship: currentPnL }];

    let minVal = 0;
    let maxVal = 0;
    for (const p of safePoints) {
      if (p.netPnL < minVal) minVal = p.netPnL;
      if (p.netPnL > maxVal) maxVal = p.netPnL;
    }
    for (const b of benchmarkPoints) {
      if (b.value < minVal) minVal = b.value;
      if (b.value > maxVal) maxVal = b.value;
    }

    const rawSpan = Math.max(maxVal - minVal, 500_000);
    const pad = rawSpan * 0.14;
    const yMax = Math.max(maxVal + pad, 400_000);
    const yMin = Math.min(minVal - pad, -250_000);
    const yRange = yMax - yMin || 1;

    const xOf = (week: number) =>
      PAD_L + (Math.min(SEMESTER_TOTAL_WEEKS, Math.max(0, week)) / SEMESTER_TOTAL_WEEKS) * PLOT_W;
    const yOf = (val: number) => PAD_T + ((yMax - val) / yRange) * PLOT_H;

    const zeroY = yOf(0);
    const zeroPct = Math.max(0, Math.min(100, ((zeroY - PAD_T) / PLOT_H) * 100));

    const coords = safePoints.map((p) => ({
      ...p,
      x: xOf(p.week),
      y: yOf(p.netPnL),
    }));

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const benchmarkPath = benchmarkPoints
      .map((b, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(b.week).toFixed(1)} ${yOf(b.value).toFixed(1)}`)
      .join(' ');

    const first = coords[0];
    const last = coords[coords.length - 1];
    const areaPath =
      coords.length >= 2
        ? `${linePath} L ${last.x.toFixed(1)} ${zeroY.toFixed(1)} L ${first.x.toFixed(
            1
          )} ${zeroY.toFixed(1)} Z`
        : '';

    const yTicks = [yMax, yMax - yRange * 0.33, 0, yMin];

    return {
      coords,
      linePath,
      benchmarkPath,
      areaPath,
      zeroY,
      zeroPct,
      yTicks,
      xOf,
      yOf,
      last,
    };
  }, [points, currentPnL, benchmarkPoints]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (chartData.coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < chartData.coords.length; i++) {
      const dist = Math.abs(chartData.coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  const hovered = hoverIdx !== null ? chartData.coords[hoverIdx] : null;
  const hoveredBenchmark = useMemo(() => {
    if (!hovered) return null;
    let best = benchmarkPoints[0];
    let dist = Infinity;
    for (const b of benchmarkPoints) {
      const d = Math.abs(b.week - hovered.week);
      if (d < dist) {
        dist = d;
        best = b;
      }
    }
    return best;
  }, [hovered, benchmarkPoints]);

  const isPositive = currentPnL >= 0;

  const midtermX = chartData.xOf(6);
  const midtermW = chartData.xOf(8) - midtermX;
  const finalX = chartData.xOf(13);
  const finalW = chartData.xOf(15) - finalX;

  return (
    <div className="relative w-full">
      {/* Legend & Live Hover Readout Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <span className="w-3 h-0.5 bg-emerald-400 inline-block" />
            <span>내 실시간 순손익</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-3 h-0 border-t border-dashed border-sky-400 inline-block" />
            <span>수업 올인 벤치마크</span>
          </span>
          <span className="text-red-400/90">붉은 음영: 시험기간 (2배)</span>
        </div>
        <div className="font-numeric text-slate-400">
          {hovered ? (
            <span className="text-slate-200">
              {hovered.week.toFixed(1)}주차 · 내 손익{' '}
              <strong className={hovered.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                {formatSignedWon(hovered.netPnL)}
              </strong>
              {hoveredBenchmark && (
                <>
                  {' '}
                  · 벤치마크{' '}
                  <strong className="text-sky-400">{formatSignedWon(hoveredBenchmark.value)}</strong>
                </>
              )}
            </span>
          ) : (
            <span>현재 {currentWeek.toFixed(1)} / 15.0주차</span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="w-full h-[210px] sm:h-[236px] select-none overflow-visible"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label={`실시간 순손익 및 수업 올인 벤치마크 차트, 현재 순손익 ${formatSignedWon(currentPnL)}`}
      >
        <defs>
          <linearGradient
            id="pnl-line-grad"
            x1="0"
            y1={PAD_T}
            x2="0"
            y2={PAD_T + PLOT_H}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset={`${chartData.zeroPct}%`} stopColor="#10B981" />
            <stop offset={`${chartData.zeroPct}%`} stopColor="#EF4444" />
          </linearGradient>

          <linearGradient
            id="pnl-area-grad"
            x1="0"
            y1={PAD_T}
            x2="0"
            y2={PAD_T + PLOT_H}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.26" />
            <stop offset={`${chartData.zeroPct}%`} stopColor="#10B981" stopOpacity="0.03" />
            <stop offset={`${chartData.zeroPct}%`} stopColor="#EF4444" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#EF4444" stopOpacity="0.28" />
          </linearGradient>
        </defs>

        {/* Exam Period Shaded Bands */}
        <rect x={midtermX} y={PAD_T} width={midtermW} height={PLOT_H} fill="rgba(239,68,68,0.08)" />
        <rect x={finalX} y={PAD_T} width={finalW} height={PLOT_H} fill="rgba(239,68,68,0.10)" />
        <text
          x={midtermX + midtermW / 2}
          y={PAD_T + 11}
          textAnchor="middle"
          fill="rgba(248,113,113,0.78)"
          fontSize="9"
          fontWeight="600"
        >
          중간
        </text>
        <text
          x={finalX + finalW / 2}
          y={PAD_T + 11}
          textAnchor="middle"
          fill="rgba(248,113,113,0.82)"
          fontSize="9"
          fontWeight="600"
        >
          기말
        </text>

        {/* Horizontal Grid Lines & Y Labels */}
        {chartData.yTicks.map((tick, idx) => {
          const y = chartData.yOf(tick);
          const isZero = tick === 0;
          return (
            <g key={`${idx}-${tick}`}>
              <line
                x1={PAD_L}
                y1={y}
                x2={VIEW_W - PAD_R}
                y2={y}
                stroke={isZero ? 'rgba(148,163,184,0.48)' : 'rgba(51,65,85,0.42)'}
                strokeWidth={isZero ? 1.2 : 1}
                strokeDasharray={isZero ? '4 4' : '2 4'}
              />
              <text
                x={PAD_L - 8}
                y={y + 3.5}
                textAnchor="end"
                fill={isZero ? '#CBD5E1' : '#64748B'}
                fontSize="10"
                className="font-numeric"
              >
                {tick === 0 ? '0원' : formatCompactWon(tick)}
              </text>
            </g>
          );
        })}

        {/* Vertical Week Axis Labels */}
        {[1, 3, 6, 9, 12, 15].map((wk) => {
          const x = chartData.xOf(wk === 1 ? 0 : wk);
          return (
            <g key={wk}>
              <line
                x1={x}
                y1={PAD_T}
                x2={x}
                y2={PAD_T + PLOT_H}
                stroke="rgba(51,65,85,0.28)"
                strokeWidth={1}
              />
              <text
                x={x}
                y={VIEW_H - 8}
                textAnchor={wk === 1 ? 'start' : wk === 15 ? 'end' : 'middle'}
                fill="#64748B"
                fontSize="10"
                className="font-numeric"
              >
                {wk}주
              </text>
            </g>
          );
        })}

        {/* Study All-In Benchmark Dashed Curve */}
        <path
          d={chartData.benchmarkPath}
          fill="none"
          stroke="rgba(56, 189, 248, 0.72)"
          strokeWidth="1.6"
          strokeDasharray="5 4"
          strokeLinejoin="round"
        />

        {/* Area Fill */}
        {chartData.areaPath && <path d={chartData.areaPath} fill="url(#pnl-area-grad)" />}

        {/* Main Stock Line */}
        {chartData.linePath && (
          <path
            d={chartData.linePath}
            fill="none"
            stroke="url(#pnl-line-grad)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Inflection Event Markers */}
        {chartData.coords.map((c, idx) => {
          if (!c.marker) return null;
          const color =
            c.marker.type === 'scholarship-up'
              ? '#10B981'
              : c.marker.type === 'scholarship-down' || c.marker.type === 'penalty'
              ? '#EF4444'
              : '#F59E0B';
          return (
            <circle
              key={`m-${idx}`}
              cx={c.x}
              cy={c.y}
              r="3.8"
              fill={color}
              stroke="#0B0F19"
              strokeWidth="1.5"
            />
          );
        })}

        {/* Latest Live Head Point */}
        {chartData.last && (
          <g>
            <circle
              cx={chartData.last.x}
              cy={chartData.last.y}
              r="7"
              fill={isPositive ? 'rgba(16,185,129,0.22)' : 'rgba(239,68,68,0.24)'}
            />
            <circle
              cx={chartData.last.x}
              cy={chartData.last.y}
              r="3.5"
              fill={isPositive ? '#10B981' : '#EF4444'}
              stroke="#FFFFFF"
              strokeWidth="1.2"
            />
          </g>
        )}

        {/* Hover Crosshair & Tooltip */}
        {hovered && (
          <g pointerEvents="none">
            <line
              x1={hovered.x}
              y1={PAD_T}
              x2={hovered.x}
              y2={PAD_T + PLOT_H}
              stroke="rgba(226,232,240,0.35)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={hovered.x}
              cy={hovered.y}
              r="4.5"
              fill="#FFFFFF"
              stroke={hovered.netPnL >= 0 ? '#10B981' : '#EF4444'}
              strokeWidth="2"
            />
            {hoveredBenchmark && (
              <circle
                cx={chartData.xOf(hoveredBenchmark.week)}
                cy={chartData.yOf(hoveredBenchmark.value)}
                r="3.5"
                fill="#38BDF8"
                stroke="#090C12"
                strokeWidth="1.5"
              />
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
