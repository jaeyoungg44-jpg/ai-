import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  History,
  Play,
  Scale,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import {
  ChartPoint,
  formatSignedWon,
  formatWon,
  getHourlyTuition,
  getPresetTuitionAmount,
  HallOfFameRecord,
  JOB_DEFINITIONS,
  SEMESTER_TOTAL_WEEKS,
  SimulationConfig,
  SimulationSummary,
  TUITION_PRESETS,
} from '../types';
import { PastRecordsAnalytics } from './PastRecordsAnalytics';

export type AnalyticsLabMode = 'live' | 'history';

interface StatisticsLabProps {
  config: SimulationConfig;
  liveTrajectory: ChartPoint[];
  hasLiveRun: boolean;
  hallOfFame: HallOfFameRecord[];
  labMode: AnalyticsLabMode;
  selectedRecordId: string | null;
  onLabModeChange: (mode: AnalyticsLabMode) => void;
  onSelectRecord: (id: string) => void;
  onOpenPastReceipt: (summary: SimulationSummary) => void;
  onApplyRecordConfig: (cfg: SimulationConfig) => void;
  onConfigChange: (next: SimulationConfig) => void;
  onGoToSimulator: () => void;
}

function formatMan(won: number): string {
  const man = won / 10_000;
  if (Math.abs(man) < 0.05) return '0만';
  const sign = man > 0 ? '+' : '';
  return `${sign}${Math.round(man).toLocaleString('ko-KR')}만`;
}

export function StatisticsLab({
  config,
  liveTrajectory,
  hasLiveRun,
  hallOfFame,
  labMode,
  selectedRecordId,
  onLabModeChange,
  onSelectRecord,
  onOpenPastReceipt,
  onApplyRecordConfig,
  onConfigChange,
  onGoToSimulator,
}: StatisticsLabProps) {
  const totalHours = config.weeklyHours * config.semesterWeeks;
  const hourlyTuition = useMemo(() => getHourlyTuition(config), [config]);
  const perMinute = hourlyTuition / 60;
  const perSecond = hourlyTuition / 3600;

  // Interactive sliders inside Charts 1 & 4
  const [sliderWage, setSliderWage] = useState<number>(config.customWages.convenience);
  const [cutCatchProb, setCutCatchProb] = useState<number>(25); // 10% ~ 50%

  // Hover states for tooltips across all 4 charts
  const [hoverJobId, setHoverJobId] = useState<string | null>(null);
  const [hoverHourIdx, setHoverHourIdx] = useState<number | null>(null);
  const [hoverScenarioWeek, setHoverScenarioWeek] = useState<number | null>(null);
  const [hoverRoiIdx, setHoverRoiIdx] = useState<number | null>(null);

  // ---------------------------------------------------------------------------
  // CHART 1: Diverging Horizontal Bar Chart (Hourly Net Opportunity Cost)
  // ---------------------------------------------------------------------------
  const chart1Rows = useMemo(() => {
    const base: {
      id: string;
      label: string;
      wage: number;
      netPerHour: number;
      isCustom: boolean;
    }[] = JOB_DEFINITIONS.map((j) => {
      const wage = config.customWages[j.id];
      return {
        id: j.id,
        label: j.name,
        wage,
        netPerHour: wage - hourlyTuition,
        isCustom: false,
      };
    });
    base.push({
      id: 'slider-custom',
      label: '내 시급 시뮬레이션',
      wage: sliderWage,
      netPerHour: sliderWage - hourlyTuition,
      isCustom: true,
    });
    return base;
  }, [config.customWages, hourlyTuition, sliderWage]);

  const chart1MaxAbs = useMemo(() => {
    const maxVal = Math.max(...chart1Rows.map((r) => Math.abs(r.netPerHour)), 5_000);
    return Math.ceil(maxVal / 2_000) * 2_000;
  }, [chart1Rows]);

  const hoveredJob = chart1Rows.find((r) => r.id === hoverJobId) ?? null;

  // ---------------------------------------------------------------------------
  // CHART 2: Linear Alba vs Step Scholarship Cumulative Profit Curve (0~totalHours)
  // ---------------------------------------------------------------------------
  const convWage = config.customWages.convenience;
  const nationalSch = Math.min(1_000_000, config.tuition);
  const halfSch = Math.round(config.tuition * 0.5);
  const fullSch = config.tuition;

  const chart2Series = useMemo(() => {
    const steps = 54;
    const pts: {
      hour: number;
      stepScholarship: number;
      linearAlbaCash: number;
      skipAlbaNet: number;
    }[] = [];

    // Approximate hours where skipping class exceeds 4 absences (~55% of total hours)
    const penaltyHour = totalHours * 0.52;

    for (let i = 0; i <= steps; i++) {
      const h = (i / steps) * totalHours;
      const ratio = h / Math.max(1, totalHours);

      // Step Scholarship milestones along 0~270h dedicated study
      let sch = 0;
      if (ratio >= 0.84) sch = fullSch;
      else if (ratio >= 0.56) sch = halfSch;
      else if (ratio >= 0.14) sch = nationalSch;

      const linearCash = h * convWage;
      const retakePen = h >= penaltyHour ? 300_000 : 0;
      const skipNet = h * (convWage - hourlyTuition) - retakePen;

      pts.push({
        hour: h,
        stepScholarship: sch,
        linearAlbaCash: linearCash,
        skipAlbaNet: skipNet,
      });
    }
    return pts;
  }, [totalHours, fullSch, halfSch, nationalSch, convWage, hourlyTuition]);

  const chart2Bounds = useMemo(() => {
    let minV = 0;
    let maxV = Math.max(fullSch, totalHours * convWage);
    for (const p of chart2Series) {
      if (p.skipAlbaNet < minV) minV = p.skipAlbaNet;
      if (p.stepScholarship > maxV) maxV = p.stepScholarship;
      if (p.linearAlbaCash > maxV) maxV = p.linearAlbaCash;
    }
    const yMax = Math.ceil((maxV * 1.12) / 500_000) * 500_000;
    const yMin = Math.floor((minV * 1.15) / 250_000) * 250_000;
    return { yMin: Math.min(yMin, -500_000), yMax: Math.max(yMax, 1_500_000) };
  }, [chart2Series, fullSch, totalHours, convWage]);

  const laborEqTable = useMemo(() => {
    const safeWage = Math.max(1_000, convWage);
    return [
      {
        tier: '국가장학금 (2.50+)',
        amount: nationalSch,
        hours: Math.round(nationalSch / safeWage),
      },
      {
        tier: '성적 반액 (3.80+)',
        amount: halfSch,
        hours: Math.round(halfSch / safeWage),
      },
      {
        tier: '수석 전액 (4.25+)',
        amount: fullSch,
        hours: Math.round(fullSch / safeWage),
      },
    ];
  }, [convWage, nationalSch, halfSch, fullSch]);

  // ---------------------------------------------------------------------------
  // CHART 3: 15-Week 3 Strategy Scenarios + User's Live Trajectory Overlay
  // ---------------------------------------------------------------------------
  const tuitionScale = config.tuition / 3_500_000;

  const scenarioSeries = useMemo(() => {
    // 16 weekly points (0..15) scaled cleanly to user's tuition
    // Default 3.5M endpoints: A = +385만, B = +152만, C = -84만
    const aRaw = [100, 100, 100, 100, 100, 100, 125, 195, 218, 240, 265, 290, 315, 345, 370, 385];
    const bRaw = [100, 92, 82, 68, 56, 44, 38, 128, 118, 102, 88, 72, 60, 115, 138, 152];
    const cRaw = [100, 88, 74, 58, 42, 26, 8, -12, -32, -55, -72, -88, -108, -96, -90, -84];

    return Array.from({ length: 16 }, (_, wk) => ({
      week: wk,
      stratA: Math.round(aRaw[wk] * 10_000 * tuitionScale),
      stratB: Math.round(bRaw[wk] * 10_000 * tuitionScale),
      stratC: Math.round(cRaw[wk] * 10_000 * tuitionScale),
    }));
  }, [tuitionScale]);

  const chart3Bounds = useMemo(() => {
    let minV = -1_200_000 * tuitionScale;
    let maxV = 4_200_000 * tuitionScale;
    for (const p of liveTrajectory) {
      if (p.netPnL < minV) minV = p.netPnL * 1.15;
      if (p.netPnL > maxV) maxV = p.netPnL * 1.12;
    }
    return {
      yMin: Math.floor(minV / 250_000) * 250_000,
      yMax: Math.ceil(maxV / 500_000) * 500_000,
    };
  }, [tuitionScale, liveTrajectory]);

  // ---------------------------------------------------------------------------
  // CHART 4: Behavioral Economics Expected Loss & ROI Stacked Bar Chart
  // ---------------------------------------------------------------------------
  const chart4Items = useMemo(() => {
    const fixedCutEvap = 25_000;
    // At 25% prob -> 18,750원 expected penalty (75,000원 severity base = 0.25 * 75,000 = 18,750원)
    const expectedRollCallPenalty = Math.round((cutCatchProb / 100) * 75_000);
    const totalCutLoss = fixedCutEvap + expectedRollCallPenalty;

    return [
      {
        id: 'coffee',
        label: '아아 수혈',
        sublabel: '체력+25 · 열공 1.5x',
        fixedCost: 2_000,
        riskCost: 0,
        totalCost: 2_000,
        roiNote: '최고 가성비 방어 투자',
      },
      {
        id: 'jokbo',
        label: '선배 족보',
        sublabel: '10초 학점 2.0x',
        fixedCost: 15_000,
        riskCost: 0,
        totalCost: 15_000,
        roiNote: '시험기간 장학금 레버리지',
      },
      {
        id: 'cut',
        label: '출튀 1회',
        sublabel: `재호명 확률 ${cutCatchProb}%`,
        fixedCost: fixedCutEvap,
        riskCost: expectedRollCallPenalty,
        totalCost: totalCutLoss,
        roiNote: `아아 대비 ${(totalCutLoss / 2_000).toFixed(1)}배 기대손실`,
      },
    ];
  }, [cutCatchProb]);

  const chart4MaxY = 70_000;

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Top Mode Switcher + Synchronized Parameter Control Bar */}
      <section
        aria-label="통계 연구소 모드 및 기준 파라미터"
        className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3.5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-white">
              <BarChart3 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>기회비용 통계·그래프 연구소</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 font-numeric">
              {labMode === 'history' ? (
                <>
                  저장된 과거 학기 기록 <strong className="text-cyan-300">{hallOfFame.length}건</strong>의
                  기회비용·학점 분포·수익 궤적을 비교 분석합니다.
                </>
              ) : (
                <>
                  등록금 {formatWon(config.tuition)} · 주 {config.weeklyHours}시간(총 {totalHours}h) →{' '}
                  <strong className="text-white">시간당 {formatWon(hourlyTuition)}</strong> · 분당{' '}
                  {formatWon(perMinute)} · 초당 {perSecond.toFixed(2)}원
                </>
              )}
            </p>
          </div>

          {/* Primary Analysis Mode Switcher: Live/Current vs Past Records */}
          <div
            role="tablist"
            aria-label="통계 연구소 분석 모드"
            className="inline-flex items-center gap-1 p-1 bg-[#090C12] border border-slate-800 rounded-xl self-start md:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'live'}
              onClick={() => onLabModeChange('live')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                labMode === 'live'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Activity className="w-3.5 h-3.5 shrink-0" />
              <span>현재 설정·실시간 분석</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'history'}
              onClick={() => onLabModeChange('history')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                labMode === 'history'
                  ? 'bg-cyan-400 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0" />
              <span>과거 기록 분석</span>
              <span
                className={`font-numeric text-[11px] px-1.5 py-0.5 rounded-md ${
                  labMode === 'history'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-slate-800 text-cyan-300'
                }`}
              >
                {hallOfFame.length}
              </span>
            </button>
          </div>
        </div>

        {/* Quick Preset & Hours Sync Controls (shown in Live mode) */}
        {labMode === 'live' && (
          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#090C12] border border-slate-800 rounded-lg">
              {TUITION_PRESETS.map((p) => {
                const targetAmt = getPresetTuitionAmount(p, config.isFreshman);
                const active =
                  config.tuition === targetAmt ||
                  (p.freshmanAmount !== undefined &&
                    (config.tuition === p.amount || config.tuition === p.freshmanAmount));
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onConfigChange({ ...config, tuition: targetAmt })}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {p.shortLabel ?? p.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#090C12] border border-slate-800 rounded-lg text-xs">
              <span className="text-slate-400">주당 시수</span>
              <button
                type="button"
                onClick={() =>
                  onConfigChange({
                    ...config,
                    weeklyHours: Math.max(6, config.weeklyHours - 1),
                  })
                }
                className="w-5 h-5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 font-numeric"
                aria-label="주당 시수 1시간 줄이기"
              >
                -
              </button>
              <span className="font-numeric font-bold text-white min-w-[34px] text-center">
                {config.weeklyHours}h
              </span>
              <button
                type="button"
                onClick={() =>
                  onConfigChange({
                    ...config,
                    weeklyHours: Math.min(36, config.weeklyHours + 1),
                  })
                }
                className="w-5 h-5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 font-numeric"
                aria-label="주당 시수 1시간 늘리기"
              >
                +
              </button>
            </div>
          </div>
        )}
      </section>

      {labMode === 'history' ? (
        <PastRecordsAnalytics
          records={hallOfFame}
          currentConfig={config}
          selectedRecordId={selectedRecordId}
          onSelectRecord={onSelectRecord}
          onOpenPastReceipt={onOpenPastReceipt}
          onApplyRecordConfig={onApplyRecordConfig}
          onGoToSimulator={onGoToSimulator}
        />
      ) : (
        <>
          {/* 2x2 Analytical Dashboard Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* =====================================================================
            CHART 1: Diverging Horizontal Bar Chart (Hourly Net Opportunity Cost)
            ===================================================================== */}
        <section
          aria-labelledby="stat-chart-1"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="stat-chart-1" className="text-sm sm:text-base font-bold text-white">
                  01. 알바 유형별 시간당 순기회비용
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  시급 − 수업 1시간 단가({formatWon(hourlyTuition)}) · 0원 기준 좌측 적자 / 우측 흑자
                </p>
              </div>
              <span className="text-[11px] font-numeric text-amber-400 whitespace-nowrap shrink-0">
                BEP 시급: {formatWon(hourlyTuition)}
              </span>
            </div>

            {/* Interactive Hover Tooltip Strip */}
            <div className="mt-3 min-h-[30px] px-3 py-1.5 rounded-lg bg-[#090C12] border border-slate-800/90 text-xs flex items-center justify-between gap-2">
              {hoveredJob ? (
                <>
                  <span className="text-slate-200 font-medium truncate">
                    {hoveredJob.label} (시급 {formatWon(hoveredJob.wage)})
                  </span>
                  <span
                    className={`font-numeric font-bold shrink-0 ${
                      hoveredJob.netPerHour >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    시간당 {formatSignedWon(hoveredJob.netPerHour)} · 주 {config.weeklyHours}h 환산{' '}
                    {formatSignedWon(hoveredJob.netPerHour * config.weeklyHours)}
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  막대에 마우스를 올리면 시간당 및 주간 순기회비용을 확인할 수 있습니다.
                </span>
              )}
            </div>

            {/* Diverging SVG Chart */}
            <svg
              viewBox="0 0 560 215"
              className="w-full h-[215px] mt-3 select-none"
              role="img"
              aria-label="알바 유형별 시간당 순기회비용 발산 가로 막대 차트"
            >
              {/* Zero baseline & grid */}
              {(() => {
                const labelW = 128;
                const rightPad = 24;
                const plotW = 560 - labelW - rightPad;
                const centerX = labelW + plotW / 2;
                const halfW = plotW / 2;

                return (
                  <>
                    {/* Background guides */}
                    {[-1, -0.5, 0, 0.5, 1].map((frac) => {
                      const gx = centerX + frac * halfW;
                      const isZero = frac === 0;
                      const tickVal = Math.round(frac * chart1MaxAbs);
                      return (
                        <g key={frac}>
                          <line
                            x1={gx}
                            y1={10}
                            x2={gx}
                            y2={186}
                            stroke={isZero ? 'rgba(226,232,240,0.65)' : 'rgba(51,65,85,0.45)'}
                            strokeWidth={isZero ? 1.5 : 1}
                            strokeDasharray={isZero ? '' : '3 3'}
                          />
                          <text
                            x={gx}
                            y={204}
                            textAnchor="middle"
                            fill={isZero ? '#E2E8F0' : '#64748B'}
                            fontSize="10"
                            className="font-numeric"
                          >
                            {isZero ? '0원 (BEP)' : formatSignedWon(tickVal)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Bars */}
                    {chart1Rows.map((row, idx) => {
                      const y = 18 + idx * 34;
                      const barH = 22;
                      const isPos = row.netPerHour >= 0;
                      const mag = Math.min(1, Math.abs(row.netPerHour) / chart1MaxAbs);
                      const barW = Math.max(2, mag * halfW);
                      const barX = isPos ? centerX : centerX - barW;
                      const isHover = hoverJobId === row.id;

                      const fill = row.isCustom
                        ? isPos
                          ? '#22D3EE'
                          : '#F43F5E'
                        : isPos
                        ? row.netPerHour > 5_000
                          ? '#10B981'
                          : '#F59E0B'
                        : '#EF4444';

                      return (
                        <g
                          key={row.id}
                          onMouseEnter={() => setHoverJobId(row.id)}
                          onMouseLeave={() => setHoverJobId(null)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={0}
                            y={y - 3}
                            width={560}
                            height={barH + 6}
                            fill={isHover ? 'rgba(148,163,184,0.08)' : 'transparent'}
                            rx={4}
                          />
                          <text
                            x={labelW - 10}
                            y={y + 14}
                            textAnchor="end"
                            fill={row.isCustom ? '#22D3EE' : '#CBD5E1'}
                            fontSize="11"
                            fontWeight={row.isCustom ? '700' : '500'}
                          >
                            {row.label}
                          </text>
                          <rect
                            x={barX}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={3}
                            fill={fill}
                            fillOpacity={isHover ? 1 : 0.88}
                          />
                          <text
                            x={isPos ? barX + barW + 6 : barX - 6}
                            y={y + 14}
                            textAnchor={isPos ? 'start' : 'end'}
                            fill={isPos ? '#A7F3D0' : '#FCA5A5'}
                            fontSize="10"
                            fontWeight="600"
                            className="font-numeric"
                          >
                            {formatSignedWon(row.netPerHour)}
                          </text>
                        </g>
                      );
                    })}
                  </>
                );
              })()}
            </svg>
          </div>

          {/* Interactive Custom Wage Slider */}
          <div className="pt-3 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="lab-wage-slider"
                className="inline-flex items-center gap-1.5 text-slate-300 font-medium"
              >
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                <span>내 알바 시급 직접 조절 (BEP 탐색)</span>
              </label>
              <span className="font-numeric font-bold text-cyan-300">
                {formatWon(sliderWage)}/h (
                <span className={sliderWage >= hourlyTuition ? 'text-emerald-400' : 'text-red-400'}>
                  {sliderWage >= hourlyTuition ? '단기 흑자' : '역마진 적자'}
                </span>
                )
              </span>
            </div>
            <input
              id="lab-wage-slider"
              type="range"
              min={8_000}
              max={35_000}
              step={500}
              value={sliderWage}
              onChange={(e) => setSliderWage(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-numeric">
              <span>8,000원</span>
              <span className="text-amber-400">손익분기(BEP) ≈ {formatWon(hourlyTuition)}</span>
              <span>35,000원</span>
            </div>
          </div>
        </section>

        {/* =====================================================================
            CHART 2: Linear Alba vs Step Scholarship Cumulative Curve + Labor Table
            ===================================================================== */}
        <section
          aria-labelledby="stat-chart-2"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="stat-chart-2" className="text-sm sm:text-base font-bold text-white">
                  02. 선형 보상(알바) vs 계단식 보상(장학금)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  학기 투입 시간(0~{totalHours}h)에 따른 누적 순손익 곡선 (만 원)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-[10px]">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                  장학금(계단)
                </span>
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <span className="w-2.5 h-0 border-t border-dashed border-amber-400 inline-block" />
                  알바현금(선형)
                </span>
                <span className="inline-flex items-center gap-1 text-red-400">
                  <span className="w-2.5 h-0.5 bg-red-500 inline-block" />
                  결석알바 순손익
                </span>
              </div>
            </div>

            {/* Hover Tooltip Strip */}
            <div className="mt-3 min-h-[30px] px-3 py-1.5 rounded-lg bg-[#090C12] border border-slate-800/90 text-xs flex flex-wrap items-center justify-between gap-2">
              {hoverHourIdx !== null && chart2Series[hoverHourIdx] ? (
                <>
                  <span className="font-numeric text-slate-200 font-semibold">
                    투입 {Math.round(chart2Series[hoverHourIdx].hour)}시간
                  </span>
                  <span className="font-numeric text-[11px] flex flex-wrap gap-2.5">
                    <span className="text-emerald-400">
                      장학 {formatMan(chart2Series[hoverHourIdx].stepScholarship)}
                    </span>
                    <span className="text-amber-400">
                      알바현금 {formatMan(chart2Series[hoverHourIdx].linearAlbaCash)}
                    </span>
                    <span className="text-red-400">
                      결석순손익 {formatMan(chart2Series[hoverHourIdx].skipAlbaNet)}
                    </span>
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  그래프에 마우스를 올리면 투입 시간별 3개 곡선의 정확한 차이를 비교합니다.
                </span>
              )}
            </div>

            {/* Chart + Right Labor Equivalent Table */}
            <div className="mt-3 grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
              <div className="xl:col-span-8">
                {(() => {
                  const W = 400;
                  const H = 205;
                  const pL = 48;
                  const pR = 12;
                  const pT = 14;
                  const pB = 26;
                  const pw = W - pL - pR;
                  const ph = H - pT - pB;
                  const { yMin, yMax } = chart2Bounds;
                  const yr = yMax - yMin || 1;
                  const xOf = (h: number) => pL + (h / Math.max(1, totalHours)) * pw;
                  const yOf = (v: number) => pT + ((yMax - v) / yr) * ph;

                  const stepPath = chart2Series
                    .map((p, idx) => {
                      const x = xOf(p.hour).toFixed(1);
                      const y = yOf(p.stepScholarship).toFixed(1);
                      if (idx === 0) return `M ${x} ${y}`;
                      const prevY = yOf(chart2Series[idx - 1].stepScholarship).toFixed(1);
                      return `L ${x} ${prevY} L ${x} ${y}`;
                    })
                    .join(' ');

                  const linearPath = chart2Series
                    .map(
                      (p, i) =>
                        `${i === 0 ? 'M' : 'L'} ${xOf(p.hour).toFixed(1)} ${yOf(
                          p.linearAlbaCash
                        ).toFixed(1)}`
                    )
                    .join(' ');

                  const skipPath = chart2Series
                    .map(
                      (p, i) =>
                        `${i === 0 ? 'M' : 'L'} ${xOf(p.hour).toFixed(1)} ${yOf(
                          p.skipAlbaNet
                        ).toFixed(1)}`
                    )
                    .join(' ');

                  const hovered = hoverHourIdx !== null ? chart2Series[hoverHourIdx] : null;

                  return (
                    <svg
                      viewBox={`0 0 ${W} ${H}`}
                      className="w-full h-[205px] select-none"
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const relX = ((e.clientX - rect.left) / rect.width) * W;
                        const clamped = Math.max(0, Math.min(1, (relX - pL) / pw));
                        setHoverHourIdx(Math.round(clamped * (chart2Series.length - 1)));
                      }}
                      onMouseLeave={() => setHoverHourIdx(null)}
                      role="img"
                      aria-label="선형 알바 보상 대비 계단식 장학금 누적 수익 곡선"
                    >
                      {[yMax, yMax * 0.5, 0, yMin].map((tick, i) => {
                        const y = yOf(tick);
                        const isZero = tick === 0;
                        return (
                          <g key={i}>
                            <line
                              x1={pL}
                              y1={y}
                              x2={W - pR}
                              y2={y}
                              stroke={isZero ? 'rgba(203,213,225,0.55)' : 'rgba(51,65,85,0.4)'}
                              strokeWidth={isZero ? 1.2 : 1}
                              strokeDasharray={isZero ? '4 4' : '2 4'}
                            />
                            <text
                              x={pL - 6}
                              y={y + 3.5}
                              textAnchor="end"
                              fill={isZero ? '#E2E8F0' : '#64748B'}
                              fontSize="9.5"
                              className="font-numeric"
                            >
                              {formatMan(tick)}
                            </text>
                          </g>
                        );
                      })}

                      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                        const hVal = Math.round(totalHours * f);
                        const x = xOf(hVal);
                        return (
                          <text
                            key={f}
                            x={x}
                            y={H - 7}
                            textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}
                            fill="#64748B"
                            fontSize="9.5"
                            className="font-numeric"
                          >
                            {hVal}h
                          </text>
                        );
                      })}

                      <path
                        d={linearPath}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="1.8"
                        strokeDasharray="4 3"
                      />
                      <path d={skipPath} fill="none" stroke="#EF4444" strokeWidth="2.1" />
                      <path d={stepPath} fill="none" stroke="#10B981" strokeWidth="2.4" />

                      {hovered && (
                        <g pointerEvents="none">
                          <line
                            x1={xOf(hovered.hour)}
                            y1={pT}
                            x2={xOf(hovered.hour)}
                            y2={pT + ph}
                            stroke="rgba(226,232,240,0.35)"
                            strokeDasharray="3 3"
                          />
                          <circle
                            cx={xOf(hovered.hour)}
                            cy={yOf(hovered.stepScholarship)}
                            r="3.5"
                            fill="#10B981"
                            stroke="#090C12"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={xOf(hovered.hour)}
                            cy={yOf(hovered.linearAlbaCash)}
                            r="3.5"
                            fill="#F59E0B"
                            stroke="#090C12"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={xOf(hovered.hour)}
                            cy={yOf(hovered.skipAlbaNet)}
                            r="3.5"
                            fill="#EF4444"
                            stroke="#090C12"
                            strokeWidth="1.5"
                          />
                        </g>
                      )}
                    </svg>
                  );
                })()}
              </div>

              {/* Scholarship = Alba Labor Hours Equivalent Table */}
              <div className="xl:col-span-4 bg-[#090C12] border border-slate-800/90 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
                  <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>장학금 = 알바 환산 시간</span>
                </div>
                <div className="text-[10px] text-slate-500 font-numeric">
                  시급 {formatWon(convWage)} 기준
                </div>
                <div className="divide-y divide-slate-800/80">
                  {laborEqTable.map((row) => (
                    <div key={row.tier} className="py-2 first:pt-1 last:pb-0">
                      <div className="text-[11px] text-slate-300 font-medium">{row.tier}</div>
                      <div className="flex items-baseline justify-between mt-0.5 font-numeric">
                        <span className="text-[11px] text-emerald-400">
                          {formatMan(row.amount)}원
                        </span>
                        <span className="text-xs font-bold text-amber-300">약 {row.hours}시간</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            CHART 3: 15-Week 3 Strategy Scenarios + User's Live Trajectory
            ===================================================================== */}
        <section
          aria-labelledby="stat-chart-3"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="stat-chart-3" className="text-sm sm:text-base font-bold text-white">
                  03. 15주 대표 3대 전략 시나리오 비교 궤적
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  대표 전략 3종 위에 현재 시뮬레이터 실제 플레이 궤적을 실시간 중첩 비교
                </p>
              </div>
              {!hasLiveRun && (
                <button
                  type="button"
                  onClick={onGoToSimulator}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/50 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>내 궤적 기록하기</span>
                </button>
              )}
            </div>

            {/* Scenario Legend */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-numeric">
                <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                A. 학점+과외 ({formatMan(scenarioSeries[15].stratA)})
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-400 font-numeric">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                B. 시험 벼락치기 ({formatMan(scenarioSeries[15].stratB)})
              </span>
              <span className="inline-flex items-center gap-1.5 text-red-400 font-numeric">
                <span className="w-2.5 h-0.5 bg-red-500 inline-block" />
                C. 결석 저시급 ({formatMan(scenarioSeries[15].stratC)})
              </span>
              <span className="inline-flex items-center gap-1.5 text-cyan-300 font-semibold">
                <span className="w-3 h-1 bg-cyan-300 inline-block rounded-full" />
                내 실제 궤적
              </span>
            </div>

            {/* Hover Tooltip Strip */}
            <div className="mt-2.5 min-h-[30px] px-3 py-1.5 rounded-lg bg-[#090C12] border border-slate-800/90 text-xs flex flex-wrap items-center justify-between gap-2">
              {hoverScenarioWeek !== null && scenarioSeries[hoverScenarioWeek] ? (
                (() => {
                  const row = scenarioSeries[hoverScenarioWeek];
                  const userClosest =
                    liveTrajectory.length > 0
                      ? liveTrajectory.reduce((best, p) =>
                          Math.abs(p.week - row.week) < Math.abs(best.week - row.week) ? p : best
                        )
                      : null;
                  const userNear =
                    userClosest && Math.abs(userClosest.week - row.week) <= 0.75
                      ? userClosest
                      : null;
                  return (
                    <>
                      <span className="font-numeric font-semibold text-white">
                        {row.week === 0 ? '개강' : `${row.week}주차`}
                      </span>
                      <span className="font-numeric text-[11px] flex flex-wrap gap-2.5">
                        <span className="text-emerald-400">A {formatMan(row.stratA)}</span>
                        <span className="text-amber-400">B {formatMan(row.stratB)}</span>
                        <span className="text-red-400">C {formatMan(row.stratC)}</span>
                        {userNear && (
                          <span className="text-cyan-300 font-bold">
                            나 {formatMan(userNear.netPnL)}
                          </span>
                        )}
                      </span>
                    </>
                  );
                })()
              ) : (
                <span className="text-slate-500">
                  주차별 위치에 마우스를 올리면 3대 전략과 내 실제 수익 궤적을 대조합니다.
                </span>
              )}
            </div>

            {/* Multi-line Scenario SVG */}
            {(() => {
              const W = 560;
              const H = 225;
              const pL = 52;
              const pR = 16;
              const pT = 16;
              const pB = 26;
              const pw = W - pL - pR;
              const ph = H - pT - pB;
              const { yMin, yMax } = chart3Bounds;
              const yr = yMax - yMin || 1;
              const xOf = (wk: number) => pL + (wk / SEMESTER_TOTAL_WEEKS) * pw;
              const yOf = (v: number) => pT + ((yMax - v) / yr) * ph;

              const pathA = scenarioSeries
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.week).toFixed(1)} ${yOf(p.stratA).toFixed(1)}`)
                .join(' ');
              const pathB = scenarioSeries
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.week).toFixed(1)} ${yOf(p.stratB).toFixed(1)}`)
                .join(' ');
              const pathC = scenarioSeries
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.week).toFixed(1)} ${yOf(p.stratC).toFixed(1)}`)
                .join(' ');

              const livePath =
                liveTrajectory.length >= 2
                  ? liveTrajectory
                      .map(
                        (p, i) =>
                          `${i === 0 ? 'M' : 'L'} ${xOf(p.week).toFixed(1)} ${yOf(p.netPnL).toFixed(1)}`
                      )
                      .join(' ')
                  : '';

              const lastLive =
                liveTrajectory.length > 0 ? liveTrajectory[liveTrajectory.length - 1] : null;

              return (
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-[225px] mt-2 select-none"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relX = ((e.clientX - rect.left) / rect.width) * W;
                    const clamped = Math.max(0, Math.min(1, (relX - pL) / pw));
                    setHoverScenarioWeek(Math.round(clamped * 15));
                  }}
                  onMouseLeave={() => setHoverScenarioWeek(null)}
                  role="img"
                  aria-label="15주 대표 3대 전략 시나리오 및 내 실제 궤적 비교 차트"
                >
                  {/* Exam shading */}
                  <rect
                    x={xOf(6)}
                    y={pT}
                    width={xOf(8) - xOf(6)}
                    height={ph}
                    fill="rgba(239,68,68,0.08)"
                  />
                  <rect
                    x={xOf(13)}
                    y={pT}
                    width={xOf(15) - xOf(13)}
                    height={ph}
                    fill="rgba(239,68,68,0.10)"
                  />

                  {[yMax, yMax * 0.5, 0, yMin].map((tick, i) => {
                    const y = yOf(tick);
                    const isZero = tick === 0;
                    return (
                      <g key={i}>
                        <line
                          x1={pL}
                          y1={y}
                          x2={W - pR}
                          y2={y}
                          stroke={isZero ? 'rgba(203,213,225,0.55)' : 'rgba(51,65,85,0.4)'}
                          strokeWidth={isZero ? 1.2 : 1}
                          strokeDasharray={isZero ? '4 4' : '2 4'}
                        />
                        <text
                          x={pL - 6}
                          y={y + 3.5}
                          textAnchor="end"
                          fill={isZero ? '#E2E8F0' : '#64748B'}
                          fontSize="9.5"
                          className="font-numeric"
                        >
                          {formatMan(tick)}
                        </text>
                      </g>
                    );
                  })}

                  {[1, 3, 6, 9, 12, 15].map((wk) => (
                    <text
                      key={wk}
                      x={xOf(wk === 1 ? 0 : wk)}
                      y={H - 7}
                      textAnchor={wk === 1 ? 'start' : wk === 15 ? 'end' : 'middle'}
                      fill="#64748B"
                      fontSize="9.5"
                      className="font-numeric"
                    >
                      {wk}주
                    </text>
                  ))}

                  {/* 3 Strategy Lines */}
                  <path d={pathA} fill="none" stroke="#10B981" strokeWidth="2" strokeOpacity="0.88" />
                  <path d={pathB} fill="none" stroke="#F59E0B" strokeWidth="2" strokeOpacity="0.88" />
                  <path d={pathC} fill="none" stroke="#EF4444" strokeWidth="2" strokeOpacity="0.88" />

                  {/* User Live Trajectory Bold Cyan Overlay */}
                  {livePath && (
                    <path
                      d={livePath}
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {lastLive && hasLiveRun && (
                    <circle
                      cx={xOf(lastLive.week)}
                      cy={yOf(lastLive.netPnL)}
                      r="4.5"
                      fill="#22D3EE"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  )}

                  {/* Hover Crosshair */}
                  {hoverScenarioWeek !== null && scenarioSeries[hoverScenarioWeek] && (
                    <g pointerEvents="none">
                      <line
                        x1={xOf(hoverScenarioWeek)}
                        y1={pT}
                        x2={xOf(hoverScenarioWeek)}
                        y2={pT + ph}
                        stroke="rgba(226,232,240,0.35)"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={xOf(hoverScenarioWeek)}
                        cy={yOf(scenarioSeries[hoverScenarioWeek].stratA)}
                        r="3.5"
                        fill="#10B981"
                      />
                      <circle
                        cx={xOf(hoverScenarioWeek)}
                        cy={yOf(scenarioSeries[hoverScenarioWeek].stratB)}
                        r="3.5"
                        fill="#F59E0B"
                      />
                      <circle
                        cx={xOf(hoverScenarioWeek)}
                        cy={yOf(scenarioSeries[hoverScenarioWeek].stratC)}
                        r="3.5"
                        fill="#EF4444"
                      />
                    </g>
                  )}
                </svg>
              );
            })()}
          </div>
        </section>

        {/* =====================================================================
            CHART 4: Behavioral Economics Expected Loss & ROI Stacked Bar Chart
            ===================================================================== */}
        <section
          aria-labelledby="stat-chart-4"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="stat-chart-4" className="text-sm sm:text-base font-bold text-white">
                  04. 행동 경제학 기대손실 &amp; ROI 비교
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  아아·족보 확정 투자 vs 출튀 1회 기대손실 (확정 증발 + 재호명 위약금 기대치)
                </p>
              </div>
              <div className="flex items-center gap-2.5 text-[10px]">
                <span className="inline-flex items-center gap-1 text-red-400">
                  <span className="w-2.5 h-2.5 bg-red-500 rounded-xs inline-block" />
                  확정 비용/증발
                </span>
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <span className="w-2.5 h-2.5 bg-amber-400 rounded-xs inline-block" />
                  재호명 기대손실
                </span>
              </div>
            </div>

            {/* Hover Tooltip Strip */}
            <div className="mt-3 min-h-[30px] px-3 py-1.5 rounded-lg bg-[#090C12] border border-slate-800/90 text-xs flex flex-wrap items-center justify-between gap-2">
              {hoverRoiIdx !== null && chart4Items[hoverRoiIdx] ? (
                <>
                  <span className="text-slate-200 font-semibold">
                    {chart4Items[hoverRoiIdx].label} · {chart4Items[hoverRoiIdx].roiNote}
                  </span>
                  <span className="font-numeric text-amber-300 font-bold">
                    총 {formatWon(chart4Items[hoverRoiIdx].totalCost)}
                    {chart4Items[hoverRoiIdx].riskCost > 0 &&
                      ` (확정 ${formatWon(chart4Items[hoverRoiIdx].fixedCost)} + 기대치 ${formatWon(
                        chart4Items[hoverRoiIdx].riskCost
                      )})`}
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  출튀 1회 기대손실 = 확정 증발 25,000원 + ({cutCatchProb}% × 75,000원) ={' '}
                  <strong className="text-red-400 font-numeric">
                    {formatWon(chart4Items[2].totalCost)}
                  </strong>
                </span>
              )}
            </div>

            {/* Stacked Vertical Bar SVG */}
            {(() => {
              const W = 560;
              const H = 205;
              const pL = 56;
              const pR = 20;
              const pT = 22;
              const pB = 40;
              const pw = W - pL - pR;
              const ph = H - pT - pB;
              const yOf = (v: number) => pT + ((chart4MaxY - v) / chart4MaxY) * ph;

              return (
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-[205px] mt-2 select-none"
                  role="img"
                  aria-label="행동 경제학 기대손실 및 ROI 누적 막대 차트"
                >
                  {[0, 20_000, 40_000, 60_000].map((tick) => {
                    const y = yOf(tick);
                    return (
                      <g key={tick}>
                        <line
                          x1={pL}
                          y1={y}
                          x2={W - pR}
                          y2={y}
                          stroke={tick === 0 ? 'rgba(203,213,225,0.55)' : 'rgba(51,65,85,0.4)'}
                          strokeDasharray={tick === 0 ? '' : '2 4'}
                        />
                        <text
                          x={pL - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          fill="#64748B"
                          fontSize="9.5"
                          className="font-numeric"
                        >
                          {tick === 0 ? '0원' : `${tick / 1_000}천원`}
                        </text>
                      </g>
                    );
                  })}

                  {chart4Items.map((item, idx) => {
                    const slotW = pw / chart4Items.length;
                    const cx = pL + slotW * idx + slotW / 2;
                    const barW = 68;
                    const baseTop = yOf(item.fixedCost);
                    const baseH = yOf(0) - baseTop;
                    const riskTop = yOf(item.totalCost);
                    const riskH = baseTop - riskTop;
                    const isHover = hoverRoiIdx === idx;

                    const baseColor =
                      item.id === 'coffee'
                        ? '#38BDF8'
                        : item.id === 'jokbo'
                        ? '#10B981'
                        : '#EF4444';

                    return (
                      <g
                        key={item.id}
                        onMouseEnter={() => setHoverRoiIdx(idx)}
                        onMouseLeave={() => setHoverRoiIdx(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={cx - slotW * 0.42}
                          y={pT}
                          width={slotW * 0.84}
                          height={ph}
                          fill={isHover ? 'rgba(148,163,184,0.06)' : 'transparent'}
                          rx={6}
                        />
                        {/* Base Fixed Cost Bar */}
                        <rect
                          x={cx - barW / 2}
                          y={baseTop}
                          width={barW}
                          height={Math.max(3, baseH)}
                          fill={baseColor}
                          fillOpacity={isHover ? 1 : 0.88}
                          rx={item.riskCost > 0 ? 0 : 4}
                        />
                        {/* Stacked Risk Expected Cost Bar */}
                        {item.riskCost > 0 && (
                          <rect
                            x={cx - barW / 2}
                            y={riskTop}
                            width={barW}
                            height={Math.max(2, riskH)}
                            fill="#F59E0B"
                            fillOpacity={isHover ? 1 : 0.9}
                            rx={3}
                          />
                        )}
                        {/* Total Value Label */}
                        <text
                          x={cx}
                          y={riskTop - 6}
                          textAnchor="middle"
                          fill={item.id === 'cut' ? '#FCA5A5' : '#E2E8F0'}
                          fontSize="11"
                          fontWeight="700"
                          className="font-numeric"
                        >
                          {formatWon(item.totalCost)}
                        </text>
                        {/* X-axis Labels */}
                        <text
                          x={cx}
                          y={H - 20}
                          textAnchor="middle"
                          fill="#E2E8F0"
                          fontSize="11"
                          fontWeight="600"
                        >
                          {item.label}
                        </text>
                        <text
                          x={cx}
                          y={H - 6}
                          textAnchor="middle"
                          fill="#64748B"
                          fontSize="9.5"
                        >
                          {item.sublabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>

          {/* Interactive Roll-Call Probability Slider (10% ~ 50%) */}
          <div className="pt-3 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="cut-prob-slider"
                className="inline-flex items-center gap-1.5 text-slate-300 font-medium"
              >
                <Activity className="w-3.5 h-3.5 text-amber-400" />
                <span>교수님 출튀 재호명 확률 조절</span>
              </label>
              <span className="font-numeric font-bold text-amber-300">
                {cutCatchProb}% → 기대손실 {formatWon(chart4Items[2].totalCost)}
              </span>
            </div>
            <input
              id="cut-prob-slider"
              type="range"
              min={10}
              max={50}
              step={5}
              value={cutCatchProb}
              onChange={(e) => setCutCatchProb(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-numeric">
              <span>10% (관대한 교수님: 32,500원)</span>
              <span>25% (기본: 43,750원)</span>
              <span>50% (칼출석 교수님: 62,500원)</span>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Executive Insight Summary Strip */}
      <section className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-center gap-2.5">
          <Scale className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong className="text-white">핵심 인사이트:</strong> 수업 단가(
            <span className="font-numeric text-white">{formatWon(hourlyTuition)}/h</span>) 미만 알바로
            결석하면 매시간 순손실이 누적되지만, GPA 3.50 이상으로 전공 과외를 해금하거나 성적장학금
            구간을 돌파하면 수익률이 계단식으로 급등합니다.
          </span>
        </div>
        <button
          type="button"
          onClick={onGoToSimulator}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 transition-colors"
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>실시간 시뮬레이터로 이동</span>
        </button>
      </section>
        </>
      )}
    </div>
  );
}
