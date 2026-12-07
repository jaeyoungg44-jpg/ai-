import { AlertTriangle, Award, Banknote, Flame, TrendingUp } from 'lucide-react';
import { formatWon } from '../types';

interface OpportunityPanelProps {
  albaIncome: number;
  wastedTuition: number;
  retakePenalty: number;
  scholarshipAmount: number;
  scholarshipTierName: string;
  hourlyTuition: number;
  selectedJobName: string | null;
  selectedJobWage: number | null;
  tuitionTotal: number;
}

export function OpportunityPanel({
  albaIncome,
  wastedTuition,
  retakePenalty,
  scholarshipAmount,
  scholarshipTierName,
  hourlyTuition,
  selectedJobName,
  selectedJobWage,
  tuitionTotal,
}: OpportunityPanelProps) {
  const totalWaste = wastedTuition + retakePenalty;
  const maxBarRef = Math.max(albaIncome, totalWaste, scholarshipAmount, tuitionTotal * 0.45, 500_000);

  const albaPct = Math.min(100, (albaIncome / maxBarRef) * 100);
  const wastePct = Math.min(100, (totalWaste / maxBarRef) * 100);
  const scholarshipPct = Math.min(100, (scholarshipAmount / maxBarRef) * 100);

  const hasJob = selectedJobName !== null && selectedJobWage !== null;
  const hourlyDiff = hasJob ? Math.round(selectedJobWage - hourlyTuition) : 0;
  const isHourlyDeficit = hasJob && hourlyDiff < 0;
  const isHourlySurplus = hasJob && hourlyDiff > 0;

  return (
    <section
      aria-labelledby="opportunity-panel-heading"
      className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4"
    >
      {/* Top Efficiency Verdict Banner */}
      <div
        className={`rounded-lg border px-3.5 py-2.5 flex items-start gap-2.5 text-xs leading-relaxed ${
          !hasJob
            ? 'bg-emerald-950/25 border-emerald-500/35 text-emerald-100'
            : isHourlyDeficit
            ? 'bg-red-950/35 border-red-500/45 text-red-200'
            : isHourlySurplus
            ? 'bg-amber-950/30 border-amber-500/45 text-amber-200'
            : 'bg-slate-900 border-slate-700 text-slate-200'
        }`}
      >
        {!hasJob ? (
          <Award className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        ) : isHourlyDeficit ? (
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        ) : (
          <TrendingUp className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        )}
        <div>
          {!hasJob ? (
            <span>
              <strong className="text-emerald-300 font-semibold">알바 미선택:</strong> 현재 알바를
              하지 않는 상태입니다. 하단에서 알바 직종을 선택하면 시간당 수업료(
              <span className="font-numeric">{formatWon(hourlyTuition)}</span>)와 시급 가성비를
              실시간 비교합니다.
            </span>
          ) : isHourlyDeficit ? (
            <span>
              <strong className="text-red-300 font-semibold">적자 경고:</strong> 1시간 수업(
              <span className="font-numeric">{formatWon(hourlyTuition)}</span>) 버리고{' '}
              {selectedJobName} 시급 <span className="font-numeric">{formatWon(selectedJobWage)}</span>{' '}
              버는 중 (<span className="font-numeric font-bold text-red-300">{formatWon(hourlyDiff)}</span>{' '}
              손해)
            </span>
          ) : isHourlySurplus ? (
            <span>
              <strong className="text-amber-300 font-semibold">단기 흑자:</strong> {selectedJobName}{' '}
              시급(<span className="font-numeric">{formatWon(selectedJobWage)}</span>)이 수업료(
              <span className="font-numeric">{formatWon(hourlyTuition)}</span>)보다 비쌈! 단, 결석·장학금
              박탈 주의
            </span>
          ) : (
            <span>
              <strong className="text-slate-100 font-semibold">손익분기:</strong> 시급과 시간당 수업료가
              동일(<span className="font-numeric">{formatWon(selectedJobWage)}</span>) — 결석·학점 손실
              주의
            </span>
          )}
        </div>
      </div>

      {/* Title */}
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="opportunity-panel-heading" className="text-sm font-semibold text-white">
          실시간 3자 기회비용 비교
        </h2>
        <span className="text-[11px] text-slate-400">알바비 vs 낭비 등록금 vs 장학금</span>
      </div>

      {/* 3 Comparative Bars */}
      <div className="space-y-3.5">
        {/* 1. Cumulative Alba Income */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300 font-medium">
              <Banknote className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>수업 째고 번 누적 알바비</span>
            </span>
            <span className="font-numeric font-bold text-amber-400">
              +{formatWon(albaIncome)}
            </span>
          </div>
          <div className="h-3 w-full bg-[#090C12] rounded-md overflow-hidden border border-slate-800/80">
            <div
              className="h-full bg-gradient-to-r from-amber-600 to-amber-400 transition-transform duration-150 origin-left"
              style={{ width: '100%', transform: `scaleX(${Math.max(0.008, albaPct / 100)})` }}
            />
          </div>
        </div>

        {/* 2. Wasted Tuition + Retake Penalty */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300 font-medium">
              <Flame className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span>
                낭비된 등록금
                {retakePenalty > 0 ? ' + 재수강 위약금' : ''}
              </span>
            </span>
            <span className="font-numeric font-bold text-red-400">
              -{formatWon(totalWaste)}
            </span>
          </div>
          <div className="h-3 w-full bg-[#090C12] rounded-md overflow-hidden border border-slate-800/80">
            <div
              className="h-full bg-gradient-to-r from-red-700 to-red-500 transition-transform duration-150 origin-left"
              style={{ width: '100%', transform: `scaleX(${Math.max(0.008, wastePct / 100)})` }}
            />
          </div>
          {retakePenalty > 0 && (
            <div className="text-[11px] text-red-400/90 font-numeric text-right">
              등록금 증발 -{formatWon(wastedTuition)} · 재수강 위약금 -{formatWon(retakePenalty)}
            </div>
          )}
        </div>

        {/* 3. Secured Scholarship */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300 font-medium">
              <Award className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>확보 예정 장학금 ({scholarshipTierName})</span>
            </span>
            <span className="font-numeric font-bold text-emerald-400">
              +{formatWon(scholarshipAmount)}
            </span>
          </div>
          <div className="h-3 w-full bg-[#090C12] rounded-md overflow-hidden border border-slate-800/80">
            <div
              className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-transform duration-150 origin-left"
              style={{
                width: '100%',
                transform: `scaleX(${scholarshipAmount > 0 ? Math.max(0.012, scholarshipPct / 100) : 0})`,
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
