import { useState } from 'react';
import { Table2 } from 'lucide-react';
import { formatSignedWon, formatWon } from '../types';

export interface WeeklyLedgerSnapshot {
  week: number;
  gpa: number;
  albaIncome: number;
  scholarshipAmount: number;
  totalCosts: number;
  netPnL: number;
  deltaFromPrev: number;
  isLive?: boolean;
}

interface PnLLedgerTableProps {
  tuitionTotal: number;
  hourlyTuition: number;
  selectedJobName: string | null;
  selectedJobWage: number | null;
  albaHours: number;
  wastedHours: number;
  albaIncome: number;
  scholarshipAmount: number;
  scholarshipTierName: string;
  gpa: number;
  wastedTuition: number;
  livingExpense: number;
  retakePenalty: number;
  intAbsences: number;
  displayWeek: number;
  weeklySnapshots: WeeklyLedgerSnapshot[];
}

export function PnLLedgerTable({
  tuitionTotal,
  hourlyTuition,
  selectedJobName,
  selectedJobWage,
  albaHours,
  wastedHours,
  albaIncome,
  scholarshipAmount,
  scholarshipTierName,
  gpa,
  wastedTuition,
  livingExpense,
  retakePenalty,
  intAbsences,
  displayWeek,
  weeklySnapshots,
}: PnLLedgerTableProps) {
  const [activeTab, setActiveTab] = useState<'statement' | 'weekly'>('statement');

  const totalRevenue = albaIncome + scholarshipAmount;
  const totalCosts = wastedTuition + livingExpense + retakePenalty;
  const netPnL = totalRevenue - totalCosts;
  const roiPct = tuitionTotal > 0 ? (netPnL / tuitionTotal) * 100 : 0;

  const revBase = totalRevenue > 0 ? totalRevenue : 1;
  const costBase = totalCosts > 0 ? totalCosts : 1;

  const albaRevShare = totalRevenue > 0 ? (albaIncome / revBase) * 100 : 0;
  const schRevShare = totalRevenue > 0 ? (scholarshipAmount / revBase) * 100 : 0;

  const wasteCostShare = totalCosts > 0 ? (wastedTuition / costBase) * 100 : 0;
  const livingCostShare = totalCosts > 0 ? (livingExpense / costBase) * 100 : 0;
  const penaltyCostShare = totalCosts > 0 ? (retakePenalty / costBase) * 100 : 0;

  // Build weekly table rows (current live week at top + completed weeks descending)
  const prevCompletedPnL =
    weeklySnapshots.length > 0
      ? weeklySnapshots[weeklySnapshots.length - 1].netPnL
      : scholarshipAmount;

  const liveCurrentRow: WeeklyLedgerSnapshot = {
    week: displayWeek,
    gpa,
    albaIncome,
    scholarshipAmount,
    totalCosts,
    netPnL,
    deltaFromPrev: netPnL - prevCompletedPnL,
    isLive: true,
  };

  const weeklyRows: WeeklyLedgerSnapshot[] = [
    ...(weeklySnapshots.some((s) => s.week === displayWeek) ? [] : [liveCurrentRow]),
    ...[...weeklySnapshots].reverse(),
  ];

  const maxSideTotal = Math.max(totalRevenue, totalCosts, 1);

  return (
    <section
      aria-labelledby="pnl-ledger-heading"
      className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 sm:p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Table2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 id="pnl-ledger-heading" className="text-sm font-semibold text-white">
            실시간 손익계산서 도표
          </h2>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span
            className={`text-xs font-numeric font-semibold ${
              roiPct >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            등록금 대비 {roiPct >= 0 ? `+${roiPct.toFixed(1)}%` : `${roiPct.toFixed(1)}%`}
          </span>
        </div>

        {/* Segmented Tab Switcher */}
        <div
          role="tablist"
          aria-label="손익 도표 보기 전환"
          className="inline-flex items-center gap-1 p-1 bg-[#090C12] border border-slate-800 rounded-lg self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'statement'}
            onClick={() => setActiveTab('statement')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              activeTab === 'statement'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            항목별 손익계산서
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'weekly'}
            onClick={() => setActiveTab('weekly')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              activeTab === 'weekly'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            주차별 손익표 ({weeklyRows.length}주)
          </button>
        </div>
      </div>

      {activeTab === 'statement' ? (
        <div className="space-y-4">
          {/* Structured Live P&L Table */}
          <div className="overflow-x-auto border border-slate-800/80 rounded-lg bg-[#0B0F17]">
            <table className="w-full text-xs border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-[#0F1420]">
                  <th className="py-2.5 px-3 text-left font-medium w-[78px]">구분</th>
                  <th className="py-2.5 px-3 text-left font-medium">세부 항목</th>
                  <th className="py-2.5 px-3 text-left font-medium">실시간 산출 기준</th>
                  <th className="py-2.5 px-3 text-right font-medium">누적 금액</th>
                  <th className="py-2.5 px-3 text-right font-medium w-[72px]">비중</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {/* Revenue Rows */}
                <tr className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-emerald-400 whitespace-nowrap">
                    수익 (+)
                  </td>
                  <td className="py-2.5 px-3 text-slate-200 font-medium whitespace-nowrap">
                    누적 알바 소득
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 font-numeric">
                    {selectedJobName && selectedJobWage !== null
                      ? `${selectedJobName} ${formatWon(selectedJobWage)}/h · ${albaHours.toFixed(1)}h 근무`
                      : `알바 미선택 · 누적 ${albaHours.toFixed(1)}h 근무`}
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric font-semibold text-amber-300 whitespace-nowrap">
                    +{formatWon(albaIncome)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric text-slate-400">
                    {albaRevShare.toFixed(1)}%
                  </td>
                </tr>

                <tr className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-emerald-400 whitespace-nowrap">
                    수익 (+)
                  </td>
                  <td className="py-2.5 px-3 text-slate-200 font-medium whitespace-nowrap">
                    확보 예정 장학금
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 font-numeric">
                    GPA {gpa.toFixed(2)} · {scholarshipTierName}
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric font-semibold text-emerald-400 whitespace-nowrap">
                    +{formatWon(scholarshipAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric text-slate-400">
                    {schRevShare.toFixed(1)}%
                  </td>
                </tr>

                {/* Revenue Subtotal */}
                <tr className="bg-emerald-950/20">
                  <td colSpan={3} className="py-2 px-3 text-right font-semibold text-emerald-300">
                    총 수익 소계 (A)
                  </td>
                  <td className="py-2 px-3 text-right font-numeric font-bold text-emerald-300 whitespace-nowrap">
                    +{formatWon(totalRevenue)}
                  </td>
                  <td className="py-2 px-3 text-right font-numeric text-emerald-300/80">
                    {totalRevenue > 0 ? '100%' : '0%'}
                  </td>
                </tr>

                {/* Cost Rows */}
                <tr className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-red-400 whitespace-nowrap">
                    비용 (-)
                  </td>
                  <td className="py-2.5 px-3 text-slate-200 font-medium whitespace-nowrap">
                    낭비된 등록금
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 font-numeric">
                    수업료 {formatWon(hourlyTuition)}/h · {wastedHours.toFixed(1)}h 이탈
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric font-semibold text-red-400 whitespace-nowrap">
                    -{formatWon(wastedTuition)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric text-slate-400">
                    {wasteCostShare.toFixed(1)}%
                  </td>
                </tr>

                <tr className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-red-400 whitespace-nowrap">
                    비용 (-)
                  </td>
                  <td className="py-2.5 px-3 text-slate-200 font-medium whitespace-nowrap">
                    커피·밥약·족보 지출
                  </td>
                  <td className="py-2.5 px-3 text-slate-400">아아·족보·캠퍼스 이벤트 현금 지출</td>
                  <td className="py-2.5 px-3 text-right font-numeric font-semibold text-red-300 whitespace-nowrap">
                    -{formatWon(livingExpense)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric text-slate-400">
                    {livingCostShare.toFixed(1)}%
                  </td>
                </tr>

                <tr className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-red-400 whitespace-nowrap">
                    비용 (-)
                  </td>
                  <td className="py-2.5 px-3 text-slate-200 font-medium whitespace-nowrap">
                    재수강 위약금
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 font-numeric">
                    누적 결석 {intAbsences}회 (4회 초과 시 -300,000원)
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric font-semibold text-red-400 whitespace-nowrap">
                    -{formatWon(retakePenalty)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-numeric text-slate-400">
                    {penaltyCostShare.toFixed(1)}%
                  </td>
                </tr>

                {/* Cost Subtotal */}
                <tr className="bg-red-950/20">
                  <td colSpan={3} className="py-2 px-3 text-right font-semibold text-red-300">
                    총 비용·손실 소계 (B)
                  </td>
                  <td className="py-2 px-3 text-right font-numeric font-bold text-red-300 whitespace-nowrap">
                    -{formatWon(totalCosts)}
                  </td>
                  <td className="py-2 px-3 text-right font-numeric text-red-300/80">
                    {totalCosts > 0 ? '100%' : '0%'}
                  </td>
                </tr>
              </tbody>

              {/* Final Net P&L Calculation Footer */}
              <tfoot>
                <tr className="border-t-2 border-slate-700 bg-[#121826]">
                  <td colSpan={3} className="py-3 px-3 text-right font-bold text-white">
                    실시간 순손익 합계 (A - B)
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-numeric text-sm sm:text-base font-extrabold whitespace-nowrap ${
                      netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {formatSignedWon(netPnL)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-numeric text-xs font-bold whitespace-nowrap ${
                      netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {netPnL >= 0 ? '흑자' : '적자'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Visual Stacked Composition Bar (Revenue vs Cost) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>수익 구성 (알바 · 장학금)</span>
                <span className="font-numeric text-emerald-400 font-semibold">
                  +{formatWon(totalRevenue)}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#090C12] rounded-md overflow-hidden border border-slate-800 flex">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${(albaIncome / maxSideTotal) * 100}%` }}
                  title={`알바비 ${formatWon(albaIncome)}`}
                />
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${(scholarshipAmount / maxSideTotal) * 100}%` }}
                  title={`장학금 ${formatWon(scholarshipAmount)}`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>비용 구성 (등록금 증발 · 지출 · 위약금)</span>
                <span className="font-numeric text-red-400 font-semibold">
                  -{formatWon(totalCosts)}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#090C12] rounded-md overflow-hidden border border-slate-800 flex">
                <div
                  className="h-full bg-red-500 transition-all duration-150"
                  style={{ width: `${(wastedTuition / maxSideTotal) * 100}%` }}
                  title={`낭비 등록금 ${formatWon(wastedTuition)}`}
                />
                <div
                  className="h-full bg-orange-400 transition-all duration-150"
                  style={{ width: `${(livingExpense / maxSideTotal) * 100}%` }}
                  title={`커피·밥약·족보 ${formatWon(livingExpense)}`}
                />
                <div
                  className="h-full bg-rose-700 transition-all duration-150"
                  style={{ width: `${(retakePenalty / maxSideTotal) * 100}%` }}
                  title={`재수강 위약금 ${formatWon(retakePenalty)}`}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Weekly P&L Ledger Table */
        <div className="overflow-x-auto max-h-[290px] overflow-y-auto border border-slate-800/80 rounded-lg bg-[#0B0F17]">
          <table className="w-full text-xs border-collapse min-w-[540px]">
            <thead className="sticky top-0 z-10 bg-[#0F1420] border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 px-3 text-left font-medium">주차</th>
                <th className="py-2.5 px-3 text-right font-medium">GPA</th>
                <th className="py-2.5 px-3 text-right font-medium">누적 알바 (+)</th>
                <th className="py-2.5 px-3 text-right font-medium">장학금 (+)</th>
                <th className="py-2.5 px-3 text-right font-medium">총 비용 (-)</th>
                <th className="py-2.5 px-3 text-right font-medium">누적 순손익</th>
                <th className="py-2.5 px-3 text-right font-medium">전주 대비</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {weeklyRows.map((row) => (
                <tr
                  key={`${row.week}-${row.isLive ? 'live' : 'done'}`}
                  className={`hover:bg-slate-800/35 transition-colors ${
                    row.isLive ? 'bg-slate-800/20' : ''
                  }`}
                >
                  <td className="py-2 px-3 font-numeric font-semibold text-white whitespace-nowrap">
                    {row.week}주차{' '}
                    {row.isLive && (
                      <span className="text-[10px] font-sans font-normal text-emerald-400 ml-1">
                        진행 중
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-numeric text-slate-200">
                    {row.gpa.toFixed(2)}
                  </td>
                  <td className="py-2 px-3 text-right font-numeric text-amber-300 whitespace-nowrap">
                    +{formatWon(row.albaIncome)}
                  </td>
                  <td className="py-2 px-3 text-right font-numeric text-emerald-400 whitespace-nowrap">
                    +{formatWon(row.scholarshipAmount)}
                  </td>
                  <td className="py-2 px-3 text-right font-numeric text-red-400 whitespace-nowrap">
                    -{formatWon(row.totalCosts)}
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-numeric font-bold whitespace-nowrap ${
                      row.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {formatSignedWon(row.netPnL)}
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-numeric whitespace-nowrap ${
                      row.deltaFromPrev > 0
                        ? 'text-emerald-400'
                        : row.deltaFromPrev < 0
                        ? 'text-red-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {formatSignedWon(row.deltaFromPrev)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
