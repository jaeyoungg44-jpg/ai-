import { useMemo } from 'react';
import { motion } from 'motion/react';
import { Award, Check, Copy, RotateCcw, Scale, X } from 'lucide-react';
import {
  DONGYANG_SEMI_TUITION,
  formatSignedWon,
  formatWon,
  SimulationSummary,
} from '../types';
import { buildSettlementPlainText, formatDateTimeKorean } from '../utils/storage';

interface SettlementModalProps {
  summary: SimulationSummary;
  copied: boolean;
  onCopyText: (plainText: string) => void;
  onRestart: () => void;
  onClose?: () => void;
}

function BarcodeGraphic({ code }: { code: string }) {
  const bars = useMemo(() => {
    const seed = code.replace(/[^0-9]/g, '') || '202611290420';
    const items: { x: number; width: number }[] = [];
    let x = 6;
    for (let i = 0; i < 48; i++) {
      const digit = seed.charCodeAt(i % seed.length) - 48;
      const w = ((digit + i * 3) % 3) + 1;
      const gap = ((digit * 2 + i) % 2) + 1.5;
      items.push({ x, width: w });
      x += w + gap;
      if (x > 250) break;
    }
    return { items, totalWidth: Math.max(256, x + 6) };
  }, [code]);

  return (
    <div className="flex flex-col items-center pt-1">
      <svg
        viewBox={`0 0 ${bars.totalWidth} 44`}
        className="w-full max-w-[250px] h-11 text-neutral-900"
        role="img"
        aria-label={`결산 바코드 ${code}`}
      >
        {bars.items.map((b, idx) => (
          <rect key={idx} x={b.x} y={2} width={b.width} height={38} fill="currentColor" />
        ))}
      </svg>
      <div className="font-numeric text-[11px] tracking-[0.18em] text-neutral-600 mt-1">
        {code}
      </div>
    </div>
  );
}

function ZigzagTearEdge() {
  const teeth = 28;
  const toothW = 14;
  const totalW = teeth * toothW;
  const pts: string[] = ['0,0'];
  for (let i = 0; i < teeth; i++) {
    pts.push(`${i * toothW + toothW / 2},10`, `${(i + 1) * toothW},0`);
  }
  return (
    <svg
      viewBox={`0 0 ${totalW} 12`}
      preserveAspectRatio="none"
      className="w-full h-3 block text-[#FAF9F5]"
      aria-hidden="true"
    >
      <polygon points={`0,0 ${pts.join(' ')} ${totalW},0`} fill="currentColor" />
    </svg>
  );
}

export function SettlementModal({
  summary,
  copied,
  onCopyText,
  onRestart,
  onClose,
}: SettlementModalProps) {
  const isProfit = summary.netPnL >= 0;
  const isDongyangSemi = summary.configSnapshot.tuition === DONGYANG_SEMI_TUITION;
  const gpaGradeLetter =
    summary.finalGpa >= 4.25
      ? 'A+'
      : summary.finalGpa >= 3.8
      ? 'A0'
      : summary.finalGpa >= 3.2
      ? 'B+'
      : summary.finalGpa >= 2.5
      ? 'B0'
      : summary.finalGpa >= 1.8
      ? 'C0'
      : 'C- (하한)';

  const handleCopy = () => {
    onCopyText(buildSettlementPlainText(summary));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settlement-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[440px] my-auto flex flex-col items-center"
      >
        {onClose && (
          <div className="w-full flex justify-end mb-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="결산서 닫기"
              className="w-9 h-9 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* White POS Receipt + University Transcript Hybrid */}
        <div className="w-full drop-shadow-[0_24px_54px_rgba(0,0,0,0.75)]">
          <div className="bg-[#FAF9F5] text-neutral-900 px-6 pt-6 pb-5 rounded-t-sm font-mono">
            {/* Header */}
            <div className="text-center pb-3.5 border-b border-dashed border-neutral-400">
              <div className="text-[11px] tracking-widest text-neutral-500">
                {isDongyangSemi
                  ? '[동양미래대 반도체전자공학과 · 캠퍼스 P&L 정산소]'
                  : '[OO대학교 교무처 · 캠퍼스 P&L 정산소]'}
              </div>
              <h2
                id="settlement-modal-title"
                className="text-xl font-bold tracking-tight text-neutral-950 font-sans mt-1"
              >
                학기 최종 손익 결산서
              </h2>
              <div className="text-[11px] text-neutral-600 mt-1 font-sans">
                {summary.configSnapshot.isFreshman ? '신입생(1학년)' : '재학생'} ·{' '}
                {formatDateTimeKorean(summary.timestamp)} ·{' '}
                {summary.earlyEnded
                  ? `${summary.completedWeeks.toFixed(1)}주차 조기 종강`
                  : '15주차 정규 종강'}
              </div>
            </div>

            {/* Academic Transcript Strip */}
            <div className="py-3 border-b border-dashed border-neutral-400 grid grid-cols-3 divide-x divide-neutral-300 text-center">
              <div className="px-1">
                <div className="text-[10px] text-neutral-500 font-sans">최종 학점</div>
                <div className="text-base font-extrabold font-numeric text-neutral-950 mt-0.5">
                  {summary.finalGpa.toFixed(2)}
                </div>
                <div className="text-[10px] text-neutral-600 font-numeric">({gpaGradeLetter})</div>
              </div>
              <div className="px-1">
                <div className="text-[10px] text-neutral-500 font-sans">누적 결석</div>
                <div
                  className={`text-base font-extrabold font-numeric mt-0.5 ${
                    summary.finalAbsences > 4 ? 'text-red-600' : 'text-neutral-950'
                  }`}
                >
                  {summary.finalAbsences}회
                </div>
                <div className="text-[10px] text-neutral-600 font-sans">
                  {summary.finalAbsences > 4 ? 'F 위약금 발생' : '출석 통과'}
                </div>
              </div>
              <div className="px-1">
                <div className="text-[10px] text-neutral-500 font-sans">확보 장학금</div>
                <div className="text-xs font-bold font-sans text-emerald-700 mt-1 leading-tight">
                  {summary.scholarshipTierName}
                </div>
              </div>
            </div>

            {/* Itemized P&L Ledger */}
            <div className="py-3.5 border-b border-dashed border-neutral-400 text-xs space-y-2">
              <div className="flex justify-between text-[11px] text-neutral-500 pb-1 border-b border-neutral-300 font-sans">
                <span>정산 항목</span>
                <span>금액</span>
              </div>

              <div className="flex justify-between gap-2">
                <span className="font-sans text-neutral-800">누적 알바 소득 (+)</span>
                <span className="font-numeric font-semibold text-emerald-700">
                  +{formatWon(summary.albaIncome)}
                </span>
              </div>

              <div className="flex justify-between gap-2">
                <span className="font-sans text-neutral-800">확보 장학금 (+)</span>
                <span className="font-numeric font-semibold text-emerald-700">
                  +{formatWon(summary.scholarshipAmount)}
                </span>
              </div>

              <div className="flex justify-between gap-2">
                <span className="font-sans text-neutral-800">낭비된 등록금 (-)</span>
                <span className="font-numeric font-semibold text-red-600">
                  -{formatWon(summary.wastedTuition)}
                </span>
              </div>

              <div className="flex justify-between gap-2">
                <span className="font-sans text-neutral-800">커피·밥약·족보 지출 (-)</span>
                <span className="font-numeric font-semibold text-red-600">
                  -{formatWon(summary.livingExpense)}
                </span>
              </div>

              <div className="flex justify-between gap-2">
                <span className="font-sans text-neutral-800">재수강 위약금 (-)</span>
                <span
                  className={`font-numeric font-semibold ${
                    summary.retakePenalty > 0 ? 'text-red-600' : 'text-neutral-500'
                  }`}
                >
                  -{formatWon(summary.retakePenalty)}
                </span>
              </div>
            </div>

            {/* Net P&L Grand Total */}
            <div className="py-3.5 border-b border-dashed border-neutral-400">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold font-sans text-neutral-900">
                  최종 순손익 (Net P&amp;L)
                </span>
                <span
                  className={`text-2xl font-extrabold font-numeric tracking-tight ${
                    isProfit ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatSignedWon(summary.netPnL)}
                </span>
              </div>
            </div>

            {/* What-If Opportunity Cost Comparator */}
            <div className="my-3.5 p-3.5 bg-neutral-900/[0.045] border border-neutral-300 rounded-sm space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-700 font-sans">
                <Scale className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
                <span>만약에 시뮬레이터 — 기회비용 비교</span>
              </div>
              <div className="text-xs font-sans text-neutral-800 space-y-1.5 leading-relaxed">
                <div className="flex justify-between gap-2">
                  <span>내 실제 선택 결과</span>
                  <strong
                    className={`font-numeric ${
                      summary.netPnL >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatSignedWon(summary.netPnL)}
                  </strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span>수업 올인·성적장학금 시</span>
                  <strong className="font-numeric text-neutral-950">
                    {formatSignedWon(summary.whatIfAllInPnL)}
                  </strong>
                </div>
                <div className="pt-1.5 border-t border-dashed border-neutral-300 flex justify-between gap-2 text-[11px]">
                  <span className="text-neutral-600">기회비용 차액</span>
                  <strong
                    className={`font-numeric ${
                      summary.whatIfDiff >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {summary.whatIfDiff >= 0
                      ? `+${formatWon(summary.whatIfDiff)} 더 이득`
                      : `${formatWon(Math.abs(summary.whatIfDiff))} 덜 벌음`}
                  </strong>
                </div>
              </div>
            </div>

            {/* Earned Roast Title */}
            <div className="mb-4 p-3.5 border border-dashed border-neutral-500 rounded-sm bg-white text-center">
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 font-sans">
                <Award className="w-3.5 h-3.5 text-amber-600" />
                <span>최종 부여 칭호</span>
              </div>
              <div className="mt-1 text-base font-extrabold text-neutral-950 font-sans text-balance">
                “{summary.title}”
              </div>
              <p className="mt-1 text-[11px] text-neutral-600 font-sans leading-snug">
                {summary.titleReason}
              </p>
            </div>

            {/* Barcode */}
            <BarcodeGraphic code={summary.receiptNo} />
          </div>

          <ZigzagTearEdge />
        </div>

        {/* Bottom Actions */}
        <div className="w-full mt-4 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>결산 텍스트 복사됨</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>결산 텍스트 복사하기</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            <RotateCcw className="w-4 h-4" />
            <span>다음 학기 다시 도전하기</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
