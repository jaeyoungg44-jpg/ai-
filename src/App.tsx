import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BarChart3, CheckCircle2, Gamepad2, TrendingUp, Volume2, VolumeX } from 'lucide-react';
import {
  ChartPoint,
  HallOfFameRecord,
  SimulationConfig,
  SimulationSummary,
} from './types';
import { soundEngine } from './utils/soundEngine';
import {
  clearHallOfFame,
  loadConfig,
  loadHallOfFame,
  loadMutePreference,
  saveConfig,
  saveMutePreference,
  saveToHallOfFame,
} from './utils/storage';
import { SetupScreen } from './components/SetupScreen';
import { TerminalDashboard } from './components/TerminalDashboard';
import { AnalyticsLabMode, StatisticsLab } from './components/StatisticsLab';
import { SettlementModal } from './components/SettlementModal';

type TopTab = 'simulator' | 'analytics';
type SimViewMode = 'setup' | 'playing';

export default function App() {
  const [activeTab, setActiveTab] = useState<TopTab>('simulator');
  const [labMode, setLabMode] = useState<AnalyticsLabMode>('live');
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [simView, setSimView] = useState<SimViewMode>('setup');
  const [sessionKey, setSessionKey] = useState<number>(1);
  const [config, setConfig] = useState<SimulationConfig>(() => loadConfig());
  const [hallOfFame, setHallOfFame] = useState<HallOfFameRecord[]>(() => loadHallOfFame());
  const [liveTrajectory, setLiveTrajectory] = useState<ChartPoint[]>([]);
  const [hasLiveRun, setHasLiveRun] = useState<boolean>(false);
  const [settlement, setSettlement] = useState<SimulationSummary | null>(null);
  const [copiedSettlement, setCopiedSettlement] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    const pref = loadMutePreference();
    soundEngine.setMuted(pref);
    return pref;
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    soundEngine.setMuted(nextMuted);
    saveMutePreference(nextMuted);
    if (!nextMuted) {
      soundEngine.unlock();
      soundEngine.playAlbaDeposit(true);
    }
    showToast(nextMuted ? '효과음이 음소거되었습니다.' : '효과음이 켜졌습니다.');
  };

  const handleConfigChange = (next: SimulationConfig) => {
    setConfig(next);
    saveConfig(next);
  };

  const handleStartGame = (validConfig: SimulationConfig) => {
    setConfig(validConfig);
    saveConfig(validConfig);
    soundEngine.unlock();
    soundEngine.playBuffActivate();
    setSettlement(null);
    setHasLiveRun(true);
    setSessionKey((k) => k + 1);
    setSimView('playing');
    setActiveTab('simulator');
  };

  const handleTrajectoryUpdate = useCallback((points: ChartPoint[]) => {
    setLiveTrajectory(points);
  }, []);

  const handleCompleteSemester = (summary: SimulationSummary) => {
    const updatedHof = saveToHallOfFame(summary);
    setHallOfFame(updatedHof);
    setSelectedHistoryId(summary.id);
    setCopiedSettlement(false);
    setSettlement(summary);
    setSimView('setup');
  };

  const handleOpenPastAnalytics = (recordId?: string) => {
    setSelectedHistoryId(recordId ?? hallOfFame[0]?.id ?? null);
    setLabMode('history');
    setActiveTab('analytics');
  };

  const handleOpenPastReceipt = (summary: SimulationSummary) => {
    setCopiedSettlement(false);
    setSettlement(summary);
  };

  const handleApplyRecordConfig = (recordCfg: SimulationConfig) => {
    handleConfigChange(recordCfg);
    showToast('선택한 과거 기록의 등록금·시수·알바 조건이 적용되었습니다.');
  };

  const handleRestartSemester = () => {
    setSettlement(null);
    setSimView('setup');
    setActiveTab('simulator');
  };

  const handleClearHallOfFame = () => {
    clearHallOfFame();
    setHallOfFame([]);
    setSelectedHistoryId(null);
    showToast('명예의 전당 기록이 초기화되었습니다.');
  };

  const handleCopySettlement = async (plainText: string) => {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(plainText);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const el = document.createElement('textarea');
        el.value = plainText;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.focus();
        el.select();
        ok = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopiedSettlement(true);
      showToast('결산서 텍스트가 클립보드에 복사되었습니다!');
      window.setTimeout(() => setCopiedSettlement(false), 2500);
    } else {
      showToast('복사에 실패했습니다. 브라우저 클립보드 권한을 확인해 주세요.');
    }
  };

  return (
    <div className="min-h-screen bg-[#090C12] text-slate-100 flex flex-col">
      {/* Top Bar: Brand + 2 Primary Tabs + Audio Toggle */}
      <header className="sticky top-0 z-30 min-h-14 bg-[#090C12]/92 backdrop-blur-md border-b border-slate-800/80">
        <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('simulator');
              if (simView === 'playing') {
                setSimView('setup');
              }
            }}
            className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <TrendingUp className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-base sm:text-lg font-bold tracking-tight text-white">
              캠퍼스 P&amp;L
            </span>
          </button>

          {/* Zone 2: 2 Primary Mode Tabs */}
          <nav
            role="tablist"
            aria-label="주요 화면 탭"
            className="order-3 sm:order-2 w-full sm:w-auto flex items-center gap-1 p-1 bg-[#111622] border border-slate-800 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'simulator'}
              onClick={() => setActiveTab('simulator')}
              className={`flex-1 sm:flex-initial min-h-[36px] px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                activeTab === 'simulator'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Gamepad2 className="w-4 h-4 shrink-0" />
              <span>실시간 15주 시뮬레이터</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'analytics'}
              onClick={() => setActiveTab('analytics')}
              className={`flex-1 sm:flex-initial min-h-[36px] px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                activeTab === 'analytics'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>기회비용 통계·그래프 연구소</span>
            </button>
          </nav>

          {/* Zone 3: Mute Toggle */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? '효과음 켜기' : '효과음 음소거'}
            className="order-2 sm:order-3 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-800 bg-[#111622] hover:border-slate-600 text-xs sm:text-sm font-medium text-slate-200 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {isMuted ? (
              <>
                <VolumeX className="w-4 h-4 text-slate-500" />
                <span className="text-slate-400 hidden sm:inline">음소거</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">효과음</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content: Keep active simulator mounted across tab switches */}
      <main className="flex-1">
        <div className={activeTab === 'simulator' ? 'block' : 'hidden'}>
          {simView === 'setup' ? (
            <SetupScreen
              config={config}
              hallOfFame={hallOfFame}
              onConfigChange={handleConfigChange}
              onStartGame={handleStartGame}
              onOpenPastAnalytics={handleOpenPastAnalytics}
              onClearHallOfFame={handleClearHallOfFame}
            />
          ) : (
            <TerminalDashboard
              key={sessionKey}
              initialConfig={config}
              isVisible={activeTab === 'simulator'}
              onTrajectoryUpdate={handleTrajectoryUpdate}
              onComplete={handleCompleteSemester}
            />
          )}
        </div>

        {activeTab === 'analytics' && (
          <StatisticsLab
            config={config}
            liveTrajectory={liveTrajectory}
            hasLiveRun={hasLiveRun}
            hallOfFame={hallOfFame}
            labMode={labMode}
            selectedRecordId={selectedHistoryId}
            onLabModeChange={setLabMode}
            onSelectRecord={setSelectedHistoryId}
            onOpenPastReceipt={handleOpenPastReceipt}
            onApplyRecordConfig={handleApplyRecordConfig}
            onConfigChange={handleConfigChange}
            onGoToSimulator={() => setActiveTab('simulator')}
          />
        )}
      </main>

      {/* Final Settlement Modal */}
      <AnimatePresence>
        {settlement && (
          <SettlementModal
            summary={settlement}
            copied={copiedSettlement}
            onCopyText={handleCopySettlement}
            onRestart={handleRestartSemester}
            onClose={() => setSettlement(null)}
          />
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-medium text-white shadow-xl flex items-center gap-2 whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
