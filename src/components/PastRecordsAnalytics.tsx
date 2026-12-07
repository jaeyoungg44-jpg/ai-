import { useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  Award,
  BarChart3,
  Clock,
  FileText,
  History,
  Play,
  Receipt,
  Scale,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  ChartPoint,
  computeWhatIfAllIn,
  evaluateScholarship,
  formatSignedWon,
  formatWon,
  HallOfFameRecord,
  SEMESTER_TOTAL_WEEKS,
  SimulationConfig,
  SimulationSummary,
} from '../types';
import { formatDateTimeKorean, generateReceiptNo } from '../utils/storage';

interface PastRecordsAnalyticsProps {
  records: HallOfFameRecord[];
  currentConfig: SimulationConfig;
  selectedRecordId: string | null;
  onSelectRecord: (id: string) => void;
  onOpenPastReceipt: (summary: SimulationSummary) => void;
  onApplyRecordConfig?: (cfg: SimulationConfig) => void;
  onGoToSimulator: () => void;
}

type SortOrder = 'pnl' | 'recent';

function formatMan(won: number): string {
  const man = won / 10_000;
  if (Math.abs(man) < 0.05) return '0만';
  const sign = man > 0 ? '+' : '';
  return `${sign}${Math.round(man).toLocaleString('ko-KR')}만`;
}

function getRecordTotalLoss(rec: HallOfFameRecord): number {
  if (
    rec.wastedTuition !== undefined ||
    rec.livingExpense !== undefined ||
    rec.retakePenalty !== undefined
  ) {
    return (rec.wastedTuition ?? 0) + (rec.livingExpense ?? 0) + (rec.retakePenalty ?? 0);
  }
  return Math.max(0, rec.albaIncome + rec.scholarshipAmount - rec.netPnL);
}

function getRecordTrajectory(
  rec: HallOfFameRecord,
  fallbackConfig: SimulationConfig
): { points: ChartPoint[]; isExact: boolean } {
  if (rec.trajectory && rec.trajectory.length >= 2) {
    return { points: rec.trajectory, isExact: true };
  }

  // Reconstruct a smooth, honest trajectory for legacy records saved before trajectory capture
  const cfg = rec.configSnapshot ?? fallbackConfig;
  const startSch = evaluateScholarship(cfg.initialGpa, cfg.tuition).amount;
  const endWeek = Math.max(1, Math.min(SEMESTER_TOTAL_WEEKS, rec.completedWeeks || SEMESTER_TOTAL_WEEKS));
  const totalLoss = getRecordTotalLoss(rec);
  const steps = Math.max(6, Math.round(endWeek));

  const pts: ChartPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const wk = frac * endWeek;
    // Slight mid-semester dip around exams if ending negative, smooth step if scholarship achieved
    const ease = frac < 0.5 ? 2 * frac * frac : 1 - Math.pow(-2 * frac + 2, 2) / 2;
    const interpSch = frac >= 0.65 ? rec.scholarshipAmount : startSch + (rec.scholarshipAmount - startSch) * frac;
    const interpAlba = rec.albaIncome * frac;
    const interpLoss = totalLoss * ease;
    const rawNet = i === steps ? rec.netPnL : interpAlba + interpSch - interpLoss;
    pts.push({
      week: wk,
      netPnL: Math.round(rawNet),
      albaIncome: Math.round(interpAlba),
      wastedTotal: Math.round(interpLoss),
      scholarship: Math.round(interpSch),
    });
  }
  return { points: pts, isExact: false };
}

function buildSummaryForRecord(
  rec: HallOfFameRecord,
  fallbackConfig: SimulationConfig
): SimulationSummary {
  if (rec.summary) return rec.summary;

  const cfg = rec.configSnapshot ?? fallbackConfig;
  const sch = evaluateScholarship(rec.finalGpa, cfg.tuition);
  const totalLoss = getRecordTotalLoss(rec);
  const wastedTuition = rec.wastedTuition ?? totalLoss;
  const livingExpense = rec.livingExpense ?? 0;
  const retakePenalty = rec.retakePenalty ?? 0;
  const whatIf = computeWhatIfAllIn({
    config: cfg,
    actualNetPnL: rec.netPnL,
    albaWeeks: rec.albaWeeks ?? (rec.albaIncome > 0 ? 4 : 0),
    distractWeeks: rec.distractWeeks ?? (totalLoss > 0 ? 3 : 0),
    livingExpense,
  });

  return {
    id: rec.id,
    timestamp: rec.timestamp,
    receiptNo: generateReceiptNo(rec.timestamp),
    completedWeeks: rec.completedWeeks,
    earlyEnded: rec.earlyEnded ?? rec.completedWeeks < SEMESTER_TOTAL_WEEKS,
    finalGpa: rec.finalGpa,
    finalAbsences: rec.finalAbsences ?? 0,
    albaIncome: rec.albaIncome,
    scholarshipAmount: rec.scholarshipAmount,
    scholarshipTierName: sch.name,
    wastedTuition,
    livingExpense,
    retakePenalty,
    netPnL: rec.netPnL,
    title: rec.title,
    titleReason: '저장된 과거 학기 결산 요약 기록을 바탕으로 복원된 성적·손익 결산서입니다.',
    whatIfAllInPnL: rec.whatIfAllInPnL ?? whatIf.whatIfPnL,
    whatIfAllInScholarship: whatIf.whatIfScholarship,
    whatIfDiff: rec.whatIfDiff ?? whatIf.diff,
    cutClassCount: 0,
    albaWeeks: rec.albaWeeks ?? 0,
    studyWeeks: rec.studyWeeks ?? 0,
    distractWeeks: rec.distractWeeks ?? 0,
    configSnapshot: cfg,
    trajectory: rec.trajectory,
  };
}

export function PastRecordsAnalytics({
  records,
  currentConfig,
  selectedRecordId,
  onSelectRecord,
  onOpenPastReceipt,
  onApplyRecordConfig,
  onGoToSimulator,
}: PastRecordsAnalyticsProps) {
  const [sortOrder, setSortOrder] = useState<SortOrder>('pnl');
  const [hoverBarId, setHoverBarId] = useState<string | null>(null);
  const [hoverWeek, setHoverWeek] = useState<number | null>(null);
  const [hoverScatterId, setHoverScatterId] = useState<string | null>(null);

  const sortedRecords = useMemo(() => {
    const copy = [...records];
    if (sortOrder === 'recent') {
      copy.sort((a, b) => b.timestamp - a.timestamp);
    } else {
      copy.sort((a, b) => b.netPnL - a.netPnL);
    }
    return copy;
  }, [records, sortOrder]);

  const activeRecord = useMemo(() => {
    if (sortedRecords.length === 0) return null;
    if (selectedRecordId) {
      const found = sortedRecords.find((r) => r.id === selectedRecordId);
      if (found) return found;
    }
    return sortedRecords[0];
  }, [sortedRecords, selectedRecordId]);

  // Aggregate stats across all past records
  const portfolioStats = useMemo(() => {
    if (records.length === 0) {
      return {
        avgPnL: 0,
        bestPnL: 0,
        worstPnL: 0,
        avgGpa: 0,
        bestGpa: 0,
        profitCount: 0,
        profitRate: 0,
        totalLoss: 0,
        avgLoss: 0,
      };
    }
    let sumPnL = 0;
    let sumGpa = 0;
    let bestPnL = -Infinity;
    let worstPnL = Infinity;
    let bestGpa = 0;
    let profitCount = 0;
    let totalLoss = 0;

    for (const r of records) {
      sumPnL += r.netPnL;
      sumGpa += r.finalGpa;
      if (r.netPnL > bestPnL) bestPnL = r.netPnL;
      if (r.netPnL < worstPnL) worstPnL = r.netPnL;
      if (r.finalGpa > bestGpa) bestGpa = r.finalGpa;
      if (r.netPnL >= 0) profitCount += 1;
      totalLoss += getRecordTotalLoss(r);
    }

    return {
      avgPnL: sumPnL / records.length,
      bestPnL,
      worstPnL,
      avgGpa: sumGpa / records.length,
      bestGpa,
      profitCount,
      profitRate: Math.round((profitCount / records.length) * 100),
      totalLoss,
      avgLoss: totalLoss / records.length,
    };
  }, [records]);

  // Selected record derived analytics
  const activeConfig = activeRecord?.configSnapshot ?? currentConfig;
  const activeTrajectory = useMemo(() => {
    if (!activeRecord) return { points: [] as ChartPoint[], isExact: false };
    return getRecordTrajectory(activeRecord, currentConfig);
  }, [activeRecord, currentConfig]);

  const activeTotalLoss = activeRecord ? getRecordTotalLoss(activeRecord) : 0;
  const activeWhatIf = useMemo(() => {
    if (!activeRecord) return { whatIfPnL: 0, whatIfScholarship: 0, diff: 0 };
    if (
      activeRecord.whatIfAllInPnL !== undefined &&
      activeRecord.whatIfDiff !== undefined
    ) {
      return {
        whatIfPnL: activeRecord.whatIfAllInPnL,
        whatIfScholarship: activeRecord.summary?.whatIfAllInScholarship ?? activeConfig.tuition,
        diff: activeRecord.whatIfDiff,
      };
    }
    return computeWhatIfAllIn({
      config: activeConfig,
      actualNetPnL: activeRecord.netPnL,
      albaWeeks: activeRecord.albaWeeks ?? (activeRecord.albaIncome > 0 ? 4 : 0),
      distractWeeks: activeRecord.distractWeeks ?? (activeTotalLoss > 0 ? 3 : 0),
      livingExpense: activeRecord.livingExpense ?? 0,
    });
  }, [activeRecord, activeConfig, activeTotalLoss]);

  // Chart 1 max abs bound
  const chart1MaxAbs = useMemo(() => {
    const maxVal = Math.max(...sortedRecords.map((r) => Math.abs(r.netPnL)), 500_000);
    return Math.ceil((maxVal * 1.12) / 250_000) * 250_000;
  }, [sortedRecords]);

  // Chart 2 strategy comparison series scaled to selected record's tuition
  const tuitionScale = activeConfig.tuition / 3_500_000;
  const scenarioSeries = useMemo(() => {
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

  const chart2Bounds = useMemo(() => {
    let minV = -1_200_000 * tuitionScale;
    let maxV = 4_200_000 * tuitionScale;
    for (const p of activeTrajectory.points) {
      if (p.netPnL < minV) minV = p.netPnL * 1.15;
      if (p.netPnL > maxV) maxV = p.netPnL * 1.15;
    }
    return {
      yMin: Math.floor(minV / 250_000) * 250_000,
      yMax: Math.ceil(maxV / 500_000) * 500_000,
    };
  }, [tuitionScale, activeTrajectory.points]);

  // Chart 3 Scatter Plot Bounds (dynamic GPA floor so legacy records like 1.41 also fit cleanly)
  const scatterBounds = useMemo(() => {
    const minRecGpa =
      records.length > 0 ? Math.min(...records.map((r) => r.finalGpa)) : 1.75;
    const xMin = Math.max(0, Math.min(1.5, Math.floor((minRecGpa - 0.25) * 4) / 4));
    const xMax = 4.5;

    let minY = -500_000;
    let maxY = 500_000;
    for (const r of records) {
      if (r.netPnL < minY) minY = r.netPnL;
      if (r.netPnL > maxY) maxY = r.netPnL;
    }
    const padY = Math.max(250_000, (maxY - minY) * 0.18);
    return {
      xMin,
      xMax,
      yMin: Math.floor((minY - padY) / 250_000) * 250_000,
      yMax: Math.ceil((maxY + padY) / 250_000) * 250_000,
    };
  }, [records]);

  if (records.length === 0 || !activeRecord) {
    return (
      <section className="bg-[#111622] border border-slate-800/90 rounded-2xl p-8 sm:p-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700 mx-auto flex items-center justify-center">
          <History className="w-6 h-6 text-slate-400" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-base sm:text-lg font-bold text-white">
            아직 저장된 과거 학기 기록이 없습니다
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            실시간 15주 시뮬레이터에서 한 학기를 완주하거나 조기 종강 결산을 완료하면, 이곳에서
            과거 기록별 기회비용 통계와 궤적 비교 그래프를 분석할 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToSimulator}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors inline-flex items-center gap-2"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>1주차 개강하러 가기</span>
        </button>
      </section>
    );
  }

  const hoveredBarRecord = sortedRecords.find((r) => r.id === hoverBarId) ?? null;
  const hoveredScatterRecord = sortedRecords.find((r) => r.id === hoverScatterId) ?? null;

  return (
    <div className="space-y-5">
      {/* 1. Aggregate Portfolio KPI Strip */}
      <section
        aria-label="과거 기록 전체 요약 지표"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>누적 완주 기록</span>
            <History className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-extrabold font-numeric text-white">
            {records.length}회
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-numeric">
            흑자 달성 {portfolioStats.profitCount}회 ({portfolioStats.profitRate}%)
          </div>
        </div>

        <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>평균 최종 순손익</span>
            {portfolioStats.avgPnL >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-red-400" />
            )}
          </div>
          <div
            className={`mt-1.5 text-xl sm:text-2xl font-extrabold font-numeric ${
              portfolioStats.avgPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {formatSignedWon(portfolioStats.avgPnL)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-numeric">
            최고 {formatSignedWon(portfolioStats.bestPnL)}
          </div>
        </div>

        <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>평균 최종 학점</span>
            <Award className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-extrabold font-numeric text-amber-300">
            GPA {portfolioStats.avgGpa.toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-numeric">
            역대 최고 GPA {portfolioStats.bestGpa.toFixed(2)}
          </div>
        </div>

        <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>누적 기회손실·증발</span>
            <Scale className="w-3.5 h-3.5 text-red-400" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-extrabold font-numeric text-red-400">
            -{formatWon(portfolioStats.totalLoss)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-numeric">
            회당 평균 -{formatWon(portfolioStats.avgLoss)}
          </div>
        </div>
      </section>

      {/* 2. Interactive Past Record Picker + Spotlight Actions */}
      <section
        aria-label="분석할 과거 기록 선택"
        className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>분석 대상 과거 기록 선택</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              기록을 선택하면 아래 4대 그래프와 기회비용 분해표가 해당 학기 기준으로 즉시 갱신됩니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="과거 기록 정렬"
              className="inline-flex items-center gap-1 p-1 bg-[#090C12] border border-slate-800 rounded-lg text-xs"
            >
              <button
                type="button"
                onClick={() => setSortOrder('pnl')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                  sortOrder === 'pnl'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ArrowDownWideNarrow className="w-3 h-3" />
                <span>순손익순</span>
              </button>
              <button
                type="button"
                onClick={() => setSortOrder('recent')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                  sortOrder === 'recent'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>최신순</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenPastReceipt(buildSummaryForRecord(activeRecord, currentConfig))}
              className="min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/60 text-xs font-semibold text-amber-300 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>결산 영수증 보기</span>
            </button>

            {activeRecord.configSnapshot && onApplyRecordConfig && (
              <button
                type="button"
                onClick={() => onApplyRecordConfig(activeRecord.configSnapshot!)}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#171E2E] hover:border-slate-500 border border-slate-700 text-xs font-medium text-slate-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                <span>이 기록 조건 적용</span>
              </button>
            )}
          </div>
        </div>

        {/* Selectable Record Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-[210px] overflow-y-auto pr-1">
          {sortedRecords.map((rec, idx) => {
            const isSelected = rec.id === activeRecord.id;
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => onSelectRecord(rec.id)}
                aria-pressed={isSelected}
                className={`text-left rounded-xl border p-3 transition-all focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  isSelected
                    ? 'bg-cyan-500/12 border-cyan-400/80 shadow-md shadow-cyan-950/30'
                    : 'bg-[#0C1018] border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-numeric font-bold ${
                      isSelected ? 'text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    #{idx + 1} · {rec.completedWeeks.toFixed(1)}주차
                  </span>
                  <span
                    className={`text-xs font-bold font-numeric ${
                      rec.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {formatSignedWon(rec.netPnL)}
                  </span>
                </div>
                <div className="mt-1 text-xs font-semibold text-white truncate">{rec.title}</div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 font-numeric">
                  <span>GPA {rec.finalGpa.toFixed(2)}</span>
                  <span className="text-[10px] text-slate-500">
                    {formatDateTimeKorean(rec.timestamp)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. 2x2 Interactive Past Records Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* =====================================================================
            CHART 1: Diverging Net P&L Comparison Across Past Records
            ===================================================================== */}
        <section
          aria-labelledby="past-chart-1"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 id="past-chart-1" className="text-sm sm:text-base font-bold text-white">
                  01. 과거 기록별 최종 순손익(Net P&amp;L) 비교
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  0원 기준 좌측 적자 / 우측 흑자 · 막대를 클릭하면 해당 기록을 상세 분석합니다
                </p>
              </div>
              <span className="text-[11px] font-numeric text-cyan-300 whitespace-nowrap shrink-0">
                총 {sortedRecords.length}건
              </span>
            </div>

            {/* Hover Tooltip Strip */}
            <div className="mt-3 min-h-[30px] px-3 py-1.5 rounded-lg bg-[#090C12] border border-slate-800/90 text-xs flex flex-wrap items-center justify-between gap-2">
              {hoveredBarRecord ? (
                <>
                  <span className="text-slate-200 font-semibold truncate">
                    {hoveredBarRecord.title} (GPA {hoveredBarRecord.finalGpa.toFixed(2)})
                  </span>
                  <span className="font-numeric text-[11px] flex flex-wrap gap-2">
                    <span className="text-amber-300">
                      알바 +{formatWon(hoveredBarRecord.albaIncome)}
                    </span>
                    <span className="text-emerald-400">
                      장학 +{formatWon(hoveredBarRecord.scholarshipAmount)}
                    </span>
                    <span className="text-red-400">
                      손실 -{formatWon(getRecordTotalLoss(hoveredBarRecord))}
                    </span>
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  막대에 마우스를 올리면 알바 소득·장학금·손실 상세 내역을 확인할 수 있습니다.
                </span>
              )}
            </div>

            {(() => {
              const displayRows = sortedRecords.slice(0, 8);
              const rowH = 30;
              const chartH = Math.max(175, 28 + displayRows.length * rowH + 22);
              const labelW = 112;
              const rightPad = 20;
              const plotW = 560 - labelW - rightPad;
              const centerX = labelW + plotW / 2;
              const halfW = plotW / 2;

              return (
                <svg
                  viewBox={`0 0 560 ${chartH}`}
                  className="w-full mt-3 select-none"
                  style={{ height: `${Math.min(280, chartH)}px` }}
                  role="img"
                  aria-label="과거 기록별 최종 순손익 발산 가로 막대 차트"
                >
                  {[-1, -0.5, 0, 0.5, 1].map((frac) => {
                    const gx = centerX + frac * halfW;
                    const isZero = frac === 0;
                    const tickVal = Math.round(frac * chart1MaxAbs);
                    return (
                      <g key={frac}>
                        <line
                          x1={gx}
                          y1={8}
                          x2={gx}
                          y2={chartH - 22}
                          stroke={isZero ? 'rgba(226,232,240,0.65)' : 'rgba(51,65,85,0.45)'}
                          strokeWidth={isZero ? 1.5 : 1}
                          strokeDasharray={isZero ? '' : '3 3'}
                        />
                        <text
                          x={gx}
                          y={chartH - 6}
                          textAnchor="middle"
                          fill={isZero ? '#E2E8F0' : '#64748B'}
                          fontSize="9.5"
                          className="font-numeric"
                        >
                          {isZero ? '0원' : formatMan(tickVal)}
                        </text>
                      </g>
                    );
                  })}

                  {displayRows.map((rec, idx) => {
                    const y = 14 + idx * rowH;
                    const barH = 20;
                    const isPos = rec.netPnL >= 0;
                    const mag = Math.min(1, Math.abs(rec.netPnL) / chart1MaxAbs);
                    const barW = Math.max(3, mag * halfW);
                    const barX = isPos ? centerX : centerX - barW;
                    const isSelected = rec.id === activeRecord.id;
                    const isHover = hoverBarId === rec.id;

                    const fill = isSelected
                      ? '#22D3EE'
                      : isPos
                      ? '#10B981'
                      : '#EF4444';

                    return (
                      <g
                        key={rec.id}
                        onMouseEnter={() => setHoverBarId(rec.id)}
                        onMouseLeave={() => setHoverBarId(null)}
                        onClick={() => onSelectRecord(rec.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={0}
                          y={y - 3}
                          width={560}
                          height={barH + 6}
                          rx={4}
                          fill={
                            isSelected
                              ? 'rgba(34,211,238,0.10)'
                              : isHover
                              ? 'rgba(148,163,184,0.08)'
                              : 'transparent'
                          }
                        />
                        <text
                          x={labelW - 8}
                          y={y + 13}
                          textAnchor="end"
                          fill={isSelected ? '#67E8F9' : '#CBD5E1'}
                          fontSize="10.5"
                          fontWeight={isSelected ? '700' : '500'}
                          className="font-numeric"
                        >
                          #{idx + 1} · GPA {rec.finalGpa.toFixed(2)}
                        </text>
                        <rect
                          x={barX}
                          y={y}
                          width={barW}
                          height={barH}
                          rx={3}
                          fill={fill}
                          fillOpacity={isSelected || isHover ? 1 : 0.84}
                        />
                        <text
                          x={isPos ? barX + barW + 5 : barX - 5}
                          y={y + 13}
                          textAnchor={isPos ? 'start' : 'end'}
                          fill={isSelected ? '#A5F3FC' : isPos ? '#A7F3D0' : '#FCA5A5'}
                          fontSize="9.5"
                          fontWeight="600"
                          className="font-numeric"
                        >
                          {formatMan(rec.netPnL)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>
        </section>

        {/* =====================================================================
            CHART 2: Selected Past Record Trajectory vs 3 Strategy Scenarios
            ===================================================================== */}
        <section
          aria-labelledby="past-chart-2"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 id="past-chart-2" className="text-sm sm:text-base font-bold text-white">
                  02. 선택 과거 기록 궤적 vs 3대 대표 전략
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {activeRecord.title} ({formatDateTimeKorean(activeRecord.timestamp)}) ·{' '}
                  <span className={activeTrajectory.isExact ? 'text-cyan-300' : 'text-amber-300'}>
                    {activeTrajectory.isExact ? '실제 기록 궤적' : '저장 요약 기반 복원 궤적'}
                  </span>
                </p>
              </div>
            </div>

            {/* Legend */}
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
              <span className="inline-flex items-center gap-1.5 text-cyan-300 font-semibold font-numeric">
                <span className="w-3 h-1 bg-cyan-300 inline-block rounded-full" />
                선택 기록 ({formatMan(activeRecord.netPnL)})
              </span>
            </div>

            {/* Hover Tooltip Strip */}
            <div className="mt-2.5 min-h-[30px] px-3 py-1.5 rounded-lg bg-[#090C12] border border-slate-800/90 text-xs flex flex-wrap items-center justify-between gap-2">
              {hoverWeek !== null && scenarioSeries[hoverWeek] ? (
                (() => {
                  const row = scenarioSeries[hoverWeek];
                  const closest =
                    activeTrajectory.points.length > 0
                      ? activeTrajectory.points.reduce((best, p) =>
                          Math.abs(p.week - row.week) < Math.abs(best.week - row.week) ? p : best
                        )
                      : null;
                  const near =
                    closest && Math.abs(closest.week - row.week) <= 1.0 ? closest : null;
                  return (
                    <>
                      <span className="font-numeric font-semibold text-white">
                        {row.week === 0 ? '개강' : `${row.week}주차`}
                      </span>
                      <span className="font-numeric text-[11px] flex flex-wrap gap-2.5">
                        <span className="text-emerald-400">A {formatMan(row.stratA)}</span>
                        <span className="text-amber-400">B {formatMan(row.stratB)}</span>
                        <span className="text-red-400">C {formatMan(row.stratC)}</span>
                        {near && (
                          <span className="text-cyan-300 font-bold">
                            기록 {formatMan(near.netPnL)}
                          </span>
                        )}
                      </span>
                    </>
                  );
                })()
              ) : (
                <span className="text-slate-500">
                  그래프 위에 마우스를 올리면 주차별 3대 전략과 과거 기록의 손익 격차를 비교합니다.
                </span>
              )}
            </div>

            {(() => {
              const W = 560;
              const H = 220;
              const pL = 52;
              const pR = 16;
              const pT = 14;
              const pB = 26;
              const pw = W - pL - pR;
              const ph = H - pT - pB;
              const { yMin, yMax } = chart2Bounds;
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

              const recPath = activeTrajectory.points
                .map(
                  (p, i) =>
                    `${i === 0 ? 'M' : 'L'} ${xOf(p.week).toFixed(1)} ${yOf(p.netPnL).toFixed(1)}`
                )
                .join(' ');
              const lastPt =
                activeTrajectory.points[activeTrajectory.points.length - 1] ?? null;

              return (
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-[220px] mt-2 select-none"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relX = ((e.clientX - rect.left) / rect.width) * W;
                    const clamped = Math.max(0, Math.min(1, (relX - pL) / pw));
                    setHoverWeek(Math.round(clamped * 15));
                  }}
                  onMouseLeave={() => setHoverWeek(null)}
                  role="img"
                  aria-label="선택한 과거 기록과 3대 대표 전략의 15주 수익 궤적 비교 차트"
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

                  <path d={pathA} fill="none" stroke="#10B981" strokeWidth="1.8" strokeOpacity="0.8" />
                  <path d={pathB} fill="none" stroke="#F59E0B" strokeWidth="1.8" strokeOpacity="0.8" />
                  <path d={pathC} fill="none" stroke="#EF4444" strokeWidth="1.8" strokeOpacity="0.8" />

                  {recPath && (
                    <path
                      d={recPath}
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="3.2"
                      strokeDasharray={activeTrajectory.isExact ? '' : '6 3'}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {lastPt && (
                    <circle
                      cx={xOf(lastPt.week)}
                      cy={yOf(lastPt.netPnL)}
                      r="4.5"
                      fill="#22D3EE"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  )}

                  {hoverWeek !== null && scenarioSeries[hoverWeek] && (
                    <g pointerEvents="none">
                      <line
                        x1={xOf(hoverWeek)}
                        y1={pT}
                        x2={xOf(hoverWeek)}
                        y2={pT + ph}
                        stroke="rgba(226,232,240,0.35)"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={xOf(hoverWeek)}
                        cy={yOf(scenarioSeries[hoverWeek].stratA)}
                        r="3"
                        fill="#10B981"
                      />
                      <circle
                        cx={xOf(hoverWeek)}
                        cy={yOf(scenarioSeries[hoverWeek].stratB)}
                        r="3"
                        fill="#F59E0B"
                      />
                      <circle
                        cx={xOf(hoverWeek)}
                        cy={yOf(scenarioSeries[hoverWeek].stratC)}
                        r="3"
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
            CHART 3: GPA vs Final Net P&L Correlation Scatter Plot
            ===================================================================== */}
        <section
          aria-labelledby="past-chart-3"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 id="past-chart-3" className="text-sm sm:text-base font-bold text-white">
                  03. 최종 학점(GPA) vs 순손익(Net P&amp;L) 분포도
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  장학금 커트라인(2.50 / 3.80 / 4.25)에 따른 과거 기록별 수익 분포 · 점 클릭으로 선택
                </p>
              </div>
            </div>

            {/* Hover Tooltip Strip */}
            <div className="mt-3 min-h-[30px] px-3 py-1.5 rounded-lg bg-[#090C12] border border-slate-800/90 text-xs flex flex-wrap items-center justify-between gap-2">
              {hoveredScatterRecord ? (
                <>
                  <span className="text-slate-200 font-semibold truncate">
                    {hoveredScatterRecord.title} ({formatDateTimeKorean(hoveredScatterRecord.timestamp)})
                  </span>
                  <span className="font-numeric font-bold flex items-center gap-2.5">
                    <span className="text-amber-300">
                      GPA {hoveredScatterRecord.finalGpa.toFixed(2)}
                    </span>
                    <span
                      className={
                        hoveredScatterRecord.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }
                    >
                      {formatSignedWon(hoveredScatterRecord.netPnL)}
                    </span>
                  </span>
                </>
              ) : (
                <span className="text-slate-500">
                  각 점 위에 마우스를 올리거나 클릭해 학점 대비 실제 순손익 효율을 확인하세요.
                </span>
              )}
            </div>

            {(() => {
              const W = 560;
              const H = 225;
              const pL = 54;
              const pR = 20;
              const pT = 18;
              const pB = 28;
              const pw = W - pL - pR;
              const ph = H - pT - pB;
              const { xMin, xMax, yMin, yMax } = scatterBounds;
              const xr = xMax - xMin || 1;
              const yr = yMax - yMin || 1;
              const xOf = (g: number) => pL + ((g - xMin) / xr) * pw;
              const yOf = (v: number) => pT + ((yMax - v) / yr) * ph;

              const cutlines = [
                { gpa: 2.5, label: '국장 2.5' },
                { gpa: 3.8, label: '반액 3.8' },
                { gpa: 4.25, label: '전액 4.25' },
              ];

              return (
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-[225px] mt-2 select-none"
                  role="img"
                  aria-label="최종 학점 대비 최종 순손익 상관관계 산점도"
                >
                  {/* Y gridlines */}
                  {[yMax, (yMax + 0) / 2, 0, yMin].map((tick, i) => {
                    const y = yOf(tick);
                    const isZero = tick === 0;
                    return (
                      <g key={i}>
                        <line
                          x1={pL}
                          y1={y}
                          x2={W - pR}
                          y2={y}
                          stroke={isZero ? 'rgba(203,213,225,0.6)' : 'rgba(51,65,85,0.4)'}
                          strokeWidth={isZero ? 1.3 : 1}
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

                  {/* Scholarship cutlines */}
                  {cutlines.map((c) => {
                    if (c.gpa < xMin) return null;
                    const cx = xOf(c.gpa);
                    return (
                      <g key={c.gpa}>
                        <line
                          x1={cx}
                          y1={pT}
                          x2={cx}
                          y2={pT + ph}
                          stroke="rgba(16,185,129,0.35)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={cx}
                          y={pT - 5}
                          textAnchor="middle"
                          fill="#6EE7B7"
                          fontSize="9"
                          className="font-numeric"
                        >
                          {c.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* X-axis ticks */}
                  {[xMin, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5]
                    .filter((g, i, arr) => g >= xMin && (i === 0 || Math.abs(g - arr[i - 1]) > 0.2))
                    .map((g) => (
                      <text
                        key={g}
                        x={xOf(g)}
                        y={H - 7}
                        textAnchor="middle"
                        fill="#64748B"
                        fontSize="9.5"
                        className="font-numeric"
                      >
                        {g.toFixed(1)}
                      </text>
                    ))}

                  {/* Scatter points */}
                  {sortedRecords.map((rec, idx) => {
                    const cx = xOf(Math.max(xMin, Math.min(xMax, rec.finalGpa)));
                    const cy = yOf(rec.netPnL);
                    const isSelected = rec.id === activeRecord.id;
                    const isHover = hoverScatterId === rec.id;
                    const fill = rec.netPnL >= 0 ? '#10B981' : '#EF4444';

                    return (
                      <g
                        key={rec.id}
                        onMouseEnter={() => setHoverScatterId(rec.id)}
                        onMouseLeave={() => setHoverScatterId(null)}
                        onClick={() => onSelectRecord(rec.id)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r="11"
                            fill="rgba(34,211,238,0.22)"
                            stroke="#22D3EE"
                            strokeWidth="1.5"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSelected || isHover ? 6.5 : 5.2}
                          fill={isSelected ? '#22D3EE' : fill}
                          stroke="#090C12"
                          strokeWidth="1.5"
                        />
                        <text
                          x={cx}
                          y={cy - 9}
                          textAnchor="middle"
                          fill={isSelected ? '#A5F3FC' : '#94A3B8'}
                          fontSize="9"
                          fontWeight={isSelected ? '700' : '500'}
                          className="font-numeric"
                        >
                          #{idx + 1}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>
        </section>

        {/* =====================================================================
            CHART 4: Selected Past Record Opportunity Cost Breakdown & What-If
            ===================================================================== */}
        <section
          aria-labelledby="past-chart-4"
          className="bg-[#111622] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 id="past-chart-4" className="text-sm sm:text-base font-bold text-white">
                  04. 선택 기록의 기회비용 손익 분해 &amp; 만약에 비교
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {activeRecord.title} · 최종 GPA {activeRecord.finalGpa.toFixed(2)} ·{' '}
                  {activeRecord.completedWeeks.toFixed(1)}주차 완주
                </p>
              </div>
              <span
                className={`text-sm font-extrabold font-numeric shrink-0 ${
                  activeRecord.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatSignedWon(activeRecord.netPnL)}
              </span>
            </div>

            {/* Horizontal Proportional Bars */}
            {(() => {
              const maxBar = Math.max(
                activeRecord.albaIncome,
                activeRecord.scholarshipAmount,
                activeTotalLoss,
                Math.abs(activeRecord.netPnL),
                100_000
              );
              const rows = [
                {
                  label: '+ 누적 알바 소득',
                  value: activeRecord.albaIncome,
                  formatted: `+${formatWon(activeRecord.albaIncome)}`,
                  barClass: 'bg-amber-400',
                  textClass: 'text-amber-300',
                },
                {
                  label: '+ 확보 장학금',
                  value: activeRecord.scholarshipAmount,
                  formatted: `+${formatWon(activeRecord.scholarshipAmount)}`,
                  barClass: 'bg-emerald-400',
                  textClass: 'text-emerald-400',
                },
                {
                  label:
                    activeRecord.wastedTuition !== undefined
                      ? '- 낭비 등록금·지출·위약금'
                      : '- 추정 등록금 증발 및 지출',
                  value: activeTotalLoss,
                  formatted: `-${formatWon(activeTotalLoss)}`,
                  barClass: 'bg-red-500',
                  textClass: 'text-red-400',
                },
              ];

              return (
                <div className="space-y-2.5 bg-[#090C12] border border-slate-800/90 rounded-xl p-3.5">
                  {rows.map((item) => {
                    const pct = Math.min(100, (item.value / maxBar) * 100);
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">{item.label}</span>
                          <span className={`font-numeric font-bold ${item.textClass}`}>
                            {item.formatted}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${item.barClass}`}
                            style={{ width: `${Math.max(item.value > 0 ? 2 : 0, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {/* Extra detailed sub-breakdown when rich fields exist */}
                  {activeRecord.wastedTuition !== undefined && (
                    <div className="pt-2 border-t border-slate-800/80 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400 font-numeric">
                      <span>등록금 증발 -{formatWon(activeRecord.wastedTuition)}</span>
                      <span>커피·족보 -{formatWon(activeRecord.livingExpense ?? 0)}</span>
                      <span>재수강 위약금 -{formatWon(activeRecord.retakePenalty ?? 0)}</span>
                      {activeRecord.finalAbsences !== undefined && (
                        <span>누적 결석 {activeRecord.finalAbsences}회</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* What-If Opportunity Cost Verdict Card */}
          <div className="bg-[#090C12] border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <BarChart3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>만약에(What-If) 기회비용 사후 검증</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#111622] border border-slate-800/80 rounded-lg p-2.5">
                <div className="text-[11px] text-slate-400">이 기록 실제 순손익</div>
                <div
                  className={`mt-0.5 text-sm font-extrabold font-numeric ${
                    activeRecord.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatSignedWon(activeRecord.netPnL)}
                </div>
              </div>
              <div className="bg-[#111622] border border-slate-800/80 rounded-lg p-2.5">
                <div className="text-[11px] text-slate-400">수업 올인 장학금 시</div>
                <div className="mt-0.5 text-sm font-extrabold font-numeric text-emerald-300">
                  {formatSignedWon(activeWhatIf.whatIfPnL)}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {activeWhatIf.diff >= 0 ? (
                <>
                  수업 올인 전략보다{' '}
                  <strong className="text-emerald-400 font-numeric">
                    +{formatWon(activeWhatIf.diff)}
                  </strong>{' '}
                  더 높은 수익을 달성한 효율적인 학기였습니다.
                </>
              ) : (
                <>
                  수업에 올인해 장학금을 방어했다면{' '}
                  <strong className="text-red-400 font-numeric">
                    {formatWon(Math.abs(activeWhatIf.diff))}
                  </strong>
                  의 기회손실을 줄일 수 있었습니다.
                </>
              )}
            </p>
          </div>
        </section>
      </div>

      {/* 4. Full Past Records Comparison Ledger Table */}
      <section
        aria-labelledby="past-table-heading"
        className="bg-[#111622] border border-slate-800/90 rounded-xl p-5"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 id="past-table-heading" className="text-sm font-bold text-white">
            전체 과거 기록 상세 비교표
          </h3>
          <span className="text-[11px] text-slate-400">
            행을 클릭하면 상단 그래프가 해당 기록으로 전환됩니다
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                <th className="py-2 pr-3 font-medium whitespace-nowrap">순위</th>
                <th className="py-2 px-2 font-medium whitespace-nowrap">결산 일시</th>
                <th className="py-2 px-2 font-medium">획득 칭호</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">완주</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">최종 GPA</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">알바 소득</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">장학금</th>
                <th className="py-2 px-2 font-medium text-right whitespace-nowrap">손실·증발</th>
                <th className="py-2 pl-2 font-medium text-right whitespace-nowrap">최종 순손익</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {sortedRecords.map((rec, idx) => {
                const isSelected = rec.id === activeRecord.id;
                const totalLoss = getRecordTotalLoss(rec);
                return (
                  <tr
                    key={rec.id}
                    onClick={() => onSelectRecord(rec.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-cyan-500/10 text-white'
                        : 'hover:bg-slate-800/40 text-slate-300'
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-numeric font-bold text-slate-400 whitespace-nowrap">
                      #{idx + 1}
                    </td>
                    <td className="py-2.5 px-2 font-numeric text-slate-400 whitespace-nowrap">
                      {formatDateTimeKorean(rec.timestamp)}
                    </td>
                    <td className="py-2.5 px-2 font-medium max-w-[200px] truncate">
                      {rec.title}
                    </td>
                    <td className="py-2.5 px-2 text-right font-numeric whitespace-nowrap">
                      {rec.completedWeeks.toFixed(1)}주
                    </td>
                    <td className="py-2.5 px-2 text-right font-numeric font-semibold text-amber-300 whitespace-nowrap">
                      {rec.finalGpa.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-numeric text-amber-300/90 whitespace-nowrap">
                      +{formatWon(rec.albaIncome)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-numeric text-emerald-400 whitespace-nowrap">
                      +{formatWon(rec.scholarshipAmount)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-numeric text-red-400 whitespace-nowrap">
                      -{formatWon(totalLoss)}
                    </td>
                    <td
                      className={`py-2.5 pl-2 text-right font-numeric font-bold whitespace-nowrap ${
                        rec.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {formatSignedWon(rec.netPnL)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
