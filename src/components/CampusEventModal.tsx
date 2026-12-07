import { motion } from 'motion/react';
import { AlertCircle, ShieldCheck, Zap } from 'lucide-react';
import { CampusEventDefinition } from '../types';

interface CampusEventModalProps {
  event: CampusEventDefinition;
  weekNumber: number;
  currentGpa: number;
  onSelectChoice: (choice: 'A' | 'B') => void;
}

export function CampusEventModal({
  event,
  weekNumber,
  currentGpa,
  onSelectChoice,
}: CampusEventModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campus-event-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg bg-[#111622] border border-amber-500/50 rounded-2xl p-6 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 mb-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{weekNumber}주차 돌발 캠퍼스 이벤트 · 시뮬레이션 일시정지</span>
        </div>

        <h2
          id="campus-event-title"
          className="text-xl font-bold text-white tracking-tight text-balance"
        >
          {event.title}
        </h2>

        <p className="mt-3 text-sm text-slate-300 leading-relaxed bg-[#090C12] border border-slate-800 rounded-xl p-4">
          {event.situation}
        </p>

        {event.id === 'pop_quiz' && (
          <p className="mt-2.5 text-xs text-slate-400 font-numeric">
            현재 내 예상 GPA: <strong className="text-white">{currentGpa.toFixed(2)}</strong>{' '}
            (기준 3.50 이상 시 정면 돌파 성공)
          </p>
        )}

        {/* Two Choices */}
        <div className="mt-5 grid grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => onSelectChoice('A')}
            className={`w-full text-left p-4 rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-amber-400 ${
              event.choiceA.tone === 'risk'
                ? 'bg-amber-950/25 border-amber-500/45 hover:border-amber-400 hover:bg-amber-950/40'
                : 'bg-emerald-950/25 border-emerald-500/45 hover:border-emerald-400 hover:bg-emerald-950/40'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              {event.choiceA.tone === 'risk' ? (
                <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{event.choiceA.label}</span>
            </div>
            <div className="mt-1.5 text-xs text-slate-300 pl-6">{event.choiceA.summary}</div>
          </button>

          <button
            type="button"
            onClick={() => onSelectChoice('B')}
            className={`w-full text-left p-4 rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-amber-400 ${
              event.choiceB.tone === 'risk'
                ? 'bg-red-950/25 border-red-500/45 hover:border-red-400 hover:bg-red-950/40'
                : 'bg-[#171E2E] border-slate-700 hover:border-slate-500 hover:bg-[#1E273B]'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              {event.choiceB.tone === 'risk' ? (
                <Zap className="w-4 h-4 text-red-400 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{event.choiceB.label}</span>
            </div>
            <div className="mt-1.5 text-xs text-slate-300 pl-6">{event.choiceB.summary}</div>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
