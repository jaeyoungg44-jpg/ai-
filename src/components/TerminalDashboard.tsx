import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  Battery,
  BookOpen,
  Briefcase,
  Bus,
  Coffee,
  FileText,
  Flag,
  Flame,
  Footprints,
  Lock,
  Moon,
  Pause,
  Play,
  Smartphone,
  Unlock,
  Zap,
} from 'lucide-react';
import {
  ActionMode,
  ActivityLogItem,
  ActivityLogType,
  CAMPUS_EVENTS,
  CampusEventDefinition,
  ChartPoint,
  computeWhatIfAllIn,
  evaluateRoastTitle,
  evaluateScholarship,
  EVENT_TRIGGER_WEEKS,
  formatSignedWon,
  formatWon,
  getHourlyTuition,
  isExamWeek,
  JOB_DEFINITIONS,
  JobId,
  MAX_SAFE_ABSENCES,
  MIN_ENROLLED_GPA,
  RETAKE_PENALTY_AMOUNT,
  SEMESTER_TOTAL_WEEKS,
  SimSpeed,
  SimulationConfig,
  SimulationSummary,
  SpecialActionState,
  WASTE_MILESTONES,
} from '../types';
import { soundEngine } from '../utils/soundEngine';
import { generateReceiptNo } from '../utils/storage';
import { PnLChart } from './PnLChart';
import { OpportunityPanel } from './OpportunityPanel';
import { CampusEventModal } from './CampusEventModal';
import { PnLLedgerTable, WeeklyLedgerSnapshot } from './PnLLedgerTable';

interface TerminalDashboardProps {
  initialConfig: SimulationConfig;
  isVisible?: boolean;
  onTrajectoryUpdate?: (points: ChartPoint[]) => void;
  onComplete: (summary: SimulationSummary) => void;
}

const SPEED_CONTROLS: { value: SimSpeed; label: string; short: string }[] = [
  { value: 0, label: '일시정지', short: '정지' },
  { value: 1, label: '1x (1주=15초)', short: '1x' },
  { value: 3, label: '3x (1주=5초)', short: '3x' },
  { value: 5, label: '5x (1주=3초)', short: '5x' },
  { value: 10, label: '10x (발표 시연용: 1주=1.5초)', short: '10x 시연' },
];

const MODE_META: {
  id: ActionMode;
  title: string;
  effectLine: string;
  accentClass: string;
  activeBg: string;
  icon: typeof BookOpen;
}[] = [
  {
    id: 'study',
    title: '수업 집중 / 열공',
    effectLine: '학점↑ · 등록금 회수 · 체력↓',
    accentClass: 'text-emerald-400',
    activeBg: 'bg-emerald-500/15 border-emerald-500/75 text-white',
    icon: BookOpen,
  },
  {
    id: 'alba',
    title: '수업 째고 알바',
    effectLine: '현금↑ · 등록금 증발 · 결석↑',
    accentClass: 'text-amber-400',
    activeBg: 'bg-amber-500/15 border-amber-500/75 text-white',
    icon: Briefcase,
  },
  {
    id: 'phone',
    title: '폰 딴짓 (쇼츠·에타)',
    effectLine: '등록금 증발 · 학점↓ · 체력 소폭↑',
    accentClass: 'text-red-400',
    activeBg: 'bg-red-500/15 border-red-500/75 text-white',
    icon: Smartphone,
  },
  {
    id: 'sleep',
    title: '강의실 꿀잠 / 휴식',
    effectLine: '등록금 증발 · 학점 미세↓ · 체력 급회복',
    accentClass: 'text-sky-400',
    activeBg: 'bg-sky-500/15 border-sky-500/75 text-white',
    icon: Moon,
  },
];

function shuffleEvents(): CampusEventDefinition[] {
  const copy = [...CAMPUS_EVENTS];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function TerminalDashboard({
  initialConfig,
  isVisible = true,
  onTrajectoryUpdate,
  onComplete,
}: TerminalDashboardProps) {
  const isVisibleRef = useRef<boolean>(isVisible);
  useEffect(() => {
    isVisibleRef.current = isVisible;
  }, [isVisible]);
  const hourlyTuition = useMemo(() => getHourlyTuition(initialConfig), [initialConfig]);
  const initialScholarship = useMemo(
    () => evaluateScholarship(initialConfig.initialGpa, initialConfig.tuition),
    [initialConfig]
  );

  // Mutable live config (job & custom wages can be changed or deselected mid-game)
  const [selectedJobId, setSelectedJobId] = useState<JobId | null>(initialConfig.selectedJobId);
  const [customWages, setCustomWages] = useState<Record<JobId, number>>({
    ...initialConfig.customWages,
  });

  // Core simulation state
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [mode, setMode] = useState<ActionMode>('study');
  const [weekProgress, setWeekProgress] = useState<number>(0);
  const [gpa, setGpa] = useState<number>(Math.max(MIN_ENROLLED_GPA, initialConfig.initialGpa));
  const [stamina, setStamina] = useState<number>(initialConfig.initialStamina);
  const [burnoutLeft, setBurnoutLeft] = useState<number>(0);

  // Financial ledger
  const [albaIncome, setAlbaIncome] = useState<number>(0);
  const [wastedTuition, setWastedTuition] = useState<number>(0);
  const [livingExpense, setLivingExpense] = useState<number>(0);
  const [retakePenalty, setRetakePenalty] = useState<number>(0);
  const [absencesFloat, setAbsencesFloat] = useState<number>(0);
  const [penaltyTriggered, setPenaltyTriggered] = useState<boolean>(false);
  const [albaHours, setAlbaHours] = useState<number>(0);
  const [wastedHours, setWastedHours] = useState<number>(0);
  const [weeklySnapshots, setWeeklySnapshots] = useState<WeeklyLedgerSnapshot[]>([]);

  // Buffs & Cooldowns
  const [actions, setActions] = useState<SpecialActionState>({
    cutClassCooldown: 0,
    coffeeCooldown: 0,
    jokboCooldown: 0,
    busCarryCooldown: 0,
    coffeeBuffLeft: 0,
    jokboBuffLeft: 0,
    fatigueDebuffLeft: 0,
  });

  // Chart & Activity Log
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([
    {
      week: 0,
      netPnL: initialScholarship.amount,
      albaIncome: 0,
      wastedTotal: 0,
      scholarship: initialScholarship.amount,
    },
  ]);

  useEffect(() => {
    onTrajectoryUpdate?.(chartPoints);
  }, [chartPoints, onTrajectoryUpdate]);

  const [logs, setLogs] = useState<ActivityLogItem[]>([
    {
      id: 'init-1',
      week: 1,
      message: initialConfig.isFreshman
        ? '1주차 개강! 신입생 첫 학기 트레이딩을 시작합니다.'
        : '1주차 개강! 학기 트레이딩을 시작합니다.',
      detail: `시간당 수업 가치 ${formatWon(hourlyTuition)} · 시작 GPA ${Math.max(
        MIN_ENROLLED_GPA,
        initialConfig.initialGpa
      ).toFixed(2)} (최소 하한 ${MIN_ENROLLED_GPA.toFixed(2)})`,
      type: 'info',
    },
  ]);

  // Active random event modal
  const [activeEvent, setActiveEvent] = useState<{
    weekNumber: number;
    event: CampusEventDefinition;
  } | null>(null);

  // Refs for accurate 100ms tick loop without stale closures
  const stateRef = useRef({
    speed: 1 as SimSpeed,
    prevSpeedBeforeEvent: 1 as SimSpeed,
    mode: 'study' as ActionMode,
    selectedJobId: initialConfig.selectedJobId,
    customWages: { ...initialConfig.customWages },
    weekProgress: 0,
    gpa: Math.max(MIN_ENROLLED_GPA, initialConfig.initialGpa),
    stamina: initialConfig.initialStamina,
    burnoutLeft: 0,
    albaIncome: 0,
    wastedTuition: 0,
    livingExpense: 0,
    retakePenalty: 0,
    absencesFloat: 0,
    penaltyTriggered: false,
    scholarshipTier: initialScholarship.tier,
    actions: {
      cutClassCooldown: 0,
      coffeeCooldown: 0,
      jokboCooldown: 0,
      busCarryCooldown: 0,
      coffeeBuffLeft: 0,
      jokboBuffLeft: 0,
      fatigueDebuffLeft: 0,
    } as SpecialActionState,
    // Stats for final roast title & What-if
    cutClassCount: 0,
    albaWeeks: 0,
    studyWeeks: 0,
    distractWeeks: 0,
    examGpaGain: 0,
    // Milestone & Event tracking
    triggeredWasteIds: new Set<string>(),
    triggeredEventWeeks: new Set<number>(),
    eventQueue: shuffleEvents(),
    lastChartSampleWeek: 0,
    lastSnapshotWeek: 0,
    prevWeekPnL: initialScholarship.amount,
    chartPoints: [
      {
        week: 0,
        netPnL: initialScholarship.amount,
        albaIncome: 0,
        wastedTotal: 0,
        scholarship: initialScholarship.amount,
      },
    ] as ChartPoint[],
    finished: false,
    tutoringUnlockedOnce: initialConfig.initialGpa >= 3.5,
  });

  const pushLog = useCallback((message: string, type: ActivityLogType, detail?: string) => {
    const wk = Math.max(1, Math.min(SEMESTER_TOTAL_WEEKS, Math.floor(stateRef.current.weekProgress) + 1));
    const entry: ActivityLogItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      week: wk,
      message,
      detail,
      type,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 60));
  }, []);

  const appendChartPoint = useCallback(
    (marker?: ChartPoint['marker']) => {
      const s = stateRef.current;
      const sch = evaluateScholarship(s.gpa, initialConfig.tuition);
      const net = s.albaIncome + sch.amount - s.wastedTuition - s.livingExpense - s.retakePenalty;
      const pt: ChartPoint = {
        week: s.weekProgress,
        netPnL: net,
        albaIncome: s.albaIncome,
        wastedTotal: s.wastedTuition + s.retakePenalty,
        scholarship: sch.amount,
        marker,
      };
      s.chartPoints = [...s.chartPoints, pt];
      setChartPoints((prev) => [...prev, pt]);
    },
    [initialConfig.tuition]
  );

  const finalizeSemester = useCallback(
    (earlyEnded: boolean) => {
      const s = stateRef.current;
      if (s.finished) return;
      s.finished = true;

      const now = Date.now();
      const sch = evaluateScholarship(s.gpa, initialConfig.tuition);
      const netPnL =
        s.albaIncome + sch.amount - s.wastedTuition - s.livingExpense - s.retakePenalty;
      const finalAbsences = Math.floor(s.absencesFloat);

      const { title, reason } = evaluateRoastTitle({
        albaIncome: s.albaIncome,
        scholarshipAmount: sch.amount,
        halfScholarship: Math.round(initialConfig.tuition * 0.5),
        netPnL,
        finalGpa: s.gpa,
        wastedTuition: s.wastedTuition,
        retakePenalty: s.retakePenalty,
        finalAbsences,
        cutClassCount: s.cutClassCount,
        distractWeeks: s.distractWeeks,
        examGpaGain: s.examGpaGain,
      });

      const whatIf = computeWhatIfAllIn({
        config: {
          ...initialConfig,
          selectedJobId: s.selectedJobId,
          customWages: { ...s.customWages },
        },
        actualNetPnL: netPnL,
        albaWeeks: s.albaWeeks,
        distractWeeks: s.distractWeeks,
        livingExpense: s.livingExpense,
      });

      soundEngine.playReceiptPrint();

      const finalPoint: ChartPoint = {
        week: Math.min(SEMESTER_TOTAL_WEEKS, Math.max(0.1, s.weekProgress)),
        netPnL,
        albaIncome: s.albaIncome,
        wastedTotal: s.wastedTuition + s.retakePenalty,
        scholarship: sch.amount,
      };
      const recordedTrajectory = [...s.chartPoints, finalPoint];

      onComplete({
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: now,
        receiptNo: generateReceiptNo(now),
        completedWeeks: Math.min(SEMESTER_TOTAL_WEEKS, Math.max(0.1, s.weekProgress)),
        earlyEnded,
        finalGpa: s.gpa,
        finalAbsences,
        albaIncome: s.albaIncome,
        scholarshipAmount: sch.amount,
        scholarshipTierName: sch.name,
        wastedTuition: s.wastedTuition,
        livingExpense: s.livingExpense,
        retakePenalty: s.retakePenalty,
        netPnL,
        title,
        titleReason: reason,
        whatIfAllInPnL: whatIf.whatIfPnL,
        whatIfAllInScholarship: whatIf.whatIfScholarship,
        whatIfDiff: whatIf.diff,
        cutClassCount: s.cutClassCount,
        albaWeeks: s.albaWeeks,
        studyWeeks: s.studyWeeks,
        distractWeeks: s.distractWeeks,
        configSnapshot: {
          ...initialConfig,
          selectedJobId: s.selectedJobId,
          customWages: { ...s.customWages },
        },
        trajectory: recordedTrajectory,
      });
    },
    [initialConfig, onComplete]
  );

  // Sync UI state changes into ref
  const handleSpeedChange = (nextSpeed: SimSpeed) => {
    if (activeEvent) return;
    stateRef.current.speed = nextSpeed;
    setSpeed(nextSpeed);
  };

  const handleModeChange = (nextMode: ActionMode) => {
    const s = stateRef.current;
    if (s.burnoutLeft > 0 || activeEvent) return;
    if (nextMode === 'alba' && !s.selectedJobId) return;
    if (s.mode === nextMode) return;
    s.mode = nextMode;
    setMode(nextMode);
    soundEngine.playBuffActivate();

    const modeNames: Record<ActionMode, string> = {
      study: '수업 집중 / 열공 모드 전환',
      alba: `수업 째고 알바 모드 전환 (${
        JOB_DEFINITIONS.find((j) => j.id === s.selectedJobId)?.name ?? ''
      })`,
      phone: '폰 딴짓 모드 전환 (쇼츠·릴스·에타)',
      sleep: '강의실 꿀잠 / 휴식 모드 전환',
    };
    pushLog(modeNames[nextMode], nextMode === 'study' ? 'info' : 'warning');
  };

  const handleJobSelect = (jobId: JobId | null) => {
    const s = stateRef.current;

    // Clicking '알바 안 함' or re-clicking the currently active job deselects it
    if (jobId === null || s.selectedJobId === jobId) {
      if (s.selectedJobId === null) return;
      s.selectedJobId = null;
      setSelectedJobId(null);
      soundEngine.playBuffActivate();

      if (s.mode === 'alba') {
        s.mode = 'study';
        setMode('study');
        pushLog('알바 선택 해제 → 수업 집중 / 열공 모드로 자동 전환', 'info');
      } else {
        pushLog('알바 선택 해제 (알바 안 함 상태)', 'info');
      }
      return;
    }

    const job = JOB_DEFINITIONS.find((j) => j.id === jobId);
    if (!job) return;
    if (job.minGpaRequired && s.gpa < job.minGpaRequired) return;
    s.selectedJobId = jobId;
    setSelectedJobId(jobId);
    soundEngine.playBuffActivate();
    pushLog(
      `알바 직종 선택: ${job.name} (시급 ${formatWon(s.customWages[jobId])})`,
      'info'
    );
  };

  const handleInlineWageNudge = (jobId: JobId | null, delta: number) => {
    if (!jobId) return;
    const s = stateRef.current;
    const nextWage = Math.max(5_000, Math.min(100_000, s.customWages[jobId] + delta));
    s.customWages = { ...s.customWages, [jobId]: nextWage };
    setCustomWages({ ...s.customWages });
  };

  // Trigger burnout helper
  const triggerBurnout = useCallback(() => {
    const s = stateRef.current;
    s.stamina = 0;
    s.burnoutLeft = 3.0;
    s.mode = 'sleep';
    setStamina(0);
    setBurnoutLeft(3.0);
    setMode('sleep');
    soundEngine.playBurnout();
    pushLog(
      '체력 0%! 번아웃(강제 기절) 발동',
      'warning',
      '3초간 강제 휴식 전환 · 이 시간 동안 등록금이 증발합니다.'
    );
  }, [pushLog]);

  // Check scholarship tier transitions & absence penalty helper
  const checkThresholds = useCallback(() => {
    const s = stateRef.current;

    // Auto-unlock / lock tutoring notification
    if (s.gpa >= 3.5 && !s.tutoringUnlockedOnce) {
      s.tutoringUnlockedOnce = true;
      soundEngine.playScholarshipFanfare();
      pushLog(
        'GPA 3.50 돌파! [전공 과외·학원 강사 (시급 25,000원)] 해금!',
        'scholarship'
      );
    } else if (s.gpa < 3.5 && s.selectedJobId === 'tutoring') {
      s.selectedJobId = 'convenience';
      setSelectedJobId('convenience');
      pushLog(
        'GPA 3.50 미만 하락으로 전공 과외 자격 상실 → 편의점 알바로 전환',
        'warning'
      );
    }

    // Scholarship tier watch
    const nextSch = evaluateScholarship(s.gpa, initialConfig.tuition);
    if (nextSch.tier > s.scholarshipTier) {
      s.scholarshipTier = nextSch.tier;
      soundEngine.playScholarshipFanfare();
      pushLog(
        `${nextSch.name} 확보! (+${formatWon(nextSch.amount)})`,
        'scholarship',
        `현재 GPA ${s.gpa.toFixed(2)}`
      );
      appendChartPoint({ type: 'scholarship-up', label: nextSch.name });
    } else if (nextSch.tier < s.scholarshipTier) {
      s.scholarshipTier = nextSch.tier;
      soundEngine.playWarningAlarm(true);
      pushLog(
        `장학금 등급 하락 → ${nextSch.name} (${formatWon(nextSch.amount)})`,
        'loss',
        '학점 하락으로 순손익 급락!'
      );
      appendChartPoint({ type: 'scholarship-down', label: '장학금 박탈' });
    }

    // Absence > 4 retake penalty check
    const intAbsences = Math.floor(s.absencesFloat);
    if (intAbsences > MAX_SAFE_ABSENCES && !s.penaltyTriggered) {
      s.penaltyTriggered = true;
      s.retakePenalty += RETAKE_PENALTY_AMOUNT;
      s.gpa = Math.max(MIN_ENROLLED_GPA, s.gpa - 0.35);
      setPenaltyTriggered(true);
      setRetakePenalty(s.retakePenalty);
      setGpa(s.gpa);
      soundEngine.playWarningAlarm(true);
      pushLog(
        `결석 ${intAbsences}회 초과! F학점 재수강 위약금 -300,000원 부과`,
        'loss',
        '학점 -0.35 대폭 하락'
      );
      appendChartPoint({ type: 'penalty', label: '재수강 위약금' });
    }

    // Wasted tuition price-equivalent milestones
    for (const m of WASTE_MILESTONES) {
      if (s.wastedTuition >= m.threshold && !s.triggeredWasteIds.has(m.id)) {
        s.triggeredWasteIds.add(m.id);
        soundEngine.playCoinEvaporate(true);
        pushLog(
          `[물가 환산] ${m.label}`,
          'milestone',
          `누적 낭비 등록금 ${formatWon(m.threshold)} 돌파`
        );
      }
    }
  }, [appendChartPoint, initialConfig.tuition, pushLog]);

  // Special One-Click Actions
  const handleSpecialAction = (type: 'cut' | 'coffee' | 'jokbo' | 'bus') => {
    const s = stateRef.current;
    if (activeEvent || s.finished) return;

    if (type === 'cut') {
      if (s.actions.cutClassCooldown > 0) return;
      s.actions.cutClassCooldown = 10;
      s.stamina = Math.min(100, s.stamina + 35);
      s.wastedTuition += 25_000;
      s.cutClassCount += 1;

      const caught = Math.random() < 0.25;
      if (caught) {
        s.absencesFloat += 1;
        s.gpa = Math.max(MIN_ENROLLED_GPA, s.gpa - 0.2);
        soundEngine.playWarningAlarm(true);
        pushLog(
          '출튀 적발! 교수님 기습 재호명 발동!',
          'loss',
          '결석 +1회 · 학점 -0.20 · 등록금 -25,000원 증발'
        );
        appendChartPoint({ type: 'event', label: '재호명 적발' });
      } else {
        soundEngine.playCoinEvaporate(true);
        pushLog(
          '출튀 성공! 체력 +35 회복',
          'warning',
          '수업 등록금 -25,000원 일시불 증발 (재호명 회피)'
        );
      }
    } else if (type === 'coffee') {
      if (s.actions.coffeeCooldown > 0) return;
      s.actions.coffeeCooldown = 12;
      s.actions.coffeeBuffLeft = 8;
      s.livingExpense += 2_000;
      s.stamina = Math.min(100, s.stamina + 25);
      soundEngine.playBuffActivate();
      pushLog('아아 수혈 완료 (-2,000원)', 'info', '체력 +25 · 8초간 열공 효율 1.5배');
    } else if (type === 'jokbo') {
      if (s.actions.jokboCooldown > 0) return;
      s.actions.jokboCooldown = 18;
      s.actions.jokboBuffLeft = 10;
      s.livingExpense += 15_000;
      soundEngine.playBuffActivate();
      pushLog('선배 족보 확보 (-15,000원)', 'profit', '10초간 학점 상승 속도 2배 버프');
    } else if (type === 'bus') {
      if (s.actions.busCarryCooldown > 0) return;
      s.actions.busCarryCooldown = 14;
      s.gpa = Math.min(4.5, s.gpa + 0.18);
      s.stamina = Math.max(0, s.stamina - 35);
      soundEngine.playBuffActivate();
      pushLog('조별과제 단독 버스 운전 완료!', 'profit', '학점 즉시 +0.18 · 체력 -35');
      if (s.stamina <= 0) {
        triggerBurnout();
      }
    }

    setStamina(s.stamina);
    setGpa(s.gpa);
    setWastedTuition(s.wastedTuition);
    setLivingExpense(s.livingExpense);
    setAbsencesFloat(s.absencesFloat);
    setActions({ ...s.actions });
    checkThresholds();
  };

  // Resolve Campus Event Modal Choice
  const handleEventChoice = (choice: 'A' | 'B') => {
    if (!activeEvent) return;
    const s = stateRef.current;
    const ev = activeEvent.event;

    if (ev.id === 'boss_sub') {
      if (choice === 'A') {
        s.albaIncome += 60_000;
        s.wastedTuition += 30_000;
        s.absencesFloat += 1;
        soundEngine.playAlbaDeposit(true);
        pushLog(
          '[이벤트] 대타 투입 완료 (+60,000원)',
          'warning',
          '결석 +1회 · 등록금 -30,000원 증발'
        );
      } else {
        s.gpa = Math.min(4.5, s.gpa + 0.1);
        s.stamina = Math.max(0, s.stamina - 10);
        soundEngine.playBuffActivate();
        pushLog('[이벤트] 대타 거절 후 전공 수업 사수', 'profit', '학점 +0.10 · 체력 -10');
      }
    } else if (ev.id === 'day_drinking') {
      if (choice === 'A') {
        s.stamina = Math.min(100, s.stamina + 40);
        s.absencesFloat += 1;
        s.wastedTuition += 25_000;
        s.livingExpense += 15_000;
        soundEngine.playCoinEvaporate(true);
        pushLog(
          '[이벤트] 동기들과 낮술 합류',
          'warning',
          '체력 +40 · 결석 +1회 · 등록금 -25,000원 · 밥약 -15,000원'
        );
      } else {
        s.gpa = Math.min(4.5, s.gpa + 0.1);
        s.stamina = Math.max(0, s.stamina - 15);
        soundEngine.playBuffActivate();
        pushLog('[이벤트] 낮술 유혹 뿌리치고 도서관 직행', 'profit', '학점 +0.10 · 체력 -15');
      }
    } else if (ev.id === 'team_ghost') {
      if (choice === 'A') {
        s.gpa = Math.min(4.5, s.gpa + 0.2);
        s.stamina = Math.max(0, s.stamina - 45);
        soundEngine.playBuffActivate();
        pushLog('[이벤트] 잠수 조원 몫까지 밤샘 캐리 성공', 'profit', '학점 +0.20 · 체력 -45');
      } else {
        s.gpa = Math.min(4.5, s.gpa + 0.02);
        s.stamina = Math.max(0, s.stamina - 10);
        pushLog('[이벤트] 내 파트만 깔끔 제출', 'info', '학점 +0.02 · 체력 -10');
      }
    } else if (ev.id === 'pop_quiz') {
      if (choice === 'A') {
        if (s.gpa >= 3.5) {
          s.gpa = Math.min(4.5, s.gpa + 0.15);
          soundEngine.playScholarshipFanfare();
          pushLog('[이벤트] 기습 쪽지시험 실력 돌파 성공!', 'profit', '학점 +0.15 상승');
        } else {
          s.gpa = Math.max(MIN_ENROLLED_GPA, s.gpa - 0.15);
          soundEngine.playWarningAlarm(false);
          pushLog('[이벤트] 기습 쪽지시험 정면 돌파 실패...', 'loss', '학점 -0.15 하락');
        }
      } else {
        const lucky = Math.random() < 0.5;
        if (lucky) {
          s.gpa = Math.min(4.5, s.gpa + 0.1);
          soundEngine.playAlbaDeposit(true);
          pushLog('[이벤트] 기습 쪽지시험 찍기 대성공!', 'profit', '학점 +0.10 상승');
        } else {
          s.gpa = Math.max(MIN_ENROLLED_GPA, s.gpa - 0.15);
          soundEngine.playWarningAlarm(false);
          pushLog('[이벤트] 기습 쪽지시험 찍기 전멸...', 'loss', '학점 -0.15 하락');
        }
      }
    }

    if (s.stamina <= 0 && s.burnoutLeft <= 0) {
      triggerBurnout();
    }

    setAlbaIncome(s.albaIncome);
    setWastedTuition(s.wastedTuition);
    setLivingExpense(s.livingExpense);
    setAbsencesFloat(s.absencesFloat);
    setGpa(s.gpa);
    setStamina(s.stamina);
    checkThresholds();
    appendChartPoint({ type: 'event', label: ev.title });

    // Resume prior speed
    setActiveEvent(null);
    const resumeSpeed = s.prevSpeedBeforeEvent === 0 ? 1 : s.prevSpeedBeforeEvent;
    s.speed = resumeSpeed;
    setSpeed(resumeSpeed);
  };

  // Main 100ms Delta Simulation Loop
  useEffect(() => {
    let lastTime = performance.now();

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dtSec = Math.min(0.25, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      if (s.finished || !isVisibleRef.current) return;

      // Always tick cooldowns & real-time buffs only when simulation is not paused
      if (s.speed === 0) return;

      // Cooldown & buff countdown (real seconds)
      s.actions.cutClassCooldown = Math.max(0, s.actions.cutClassCooldown - dtSec);
      s.actions.coffeeCooldown = Math.max(0, s.actions.coffeeCooldown - dtSec);
      s.actions.jokboCooldown = Math.max(0, s.actions.jokboCooldown - dtSec);
      s.actions.busCarryCooldown = Math.max(0, s.actions.busCarryCooldown - dtSec);
      s.actions.coffeeBuffLeft = Math.max(0, s.actions.coffeeBuffLeft - dtSec);
      s.actions.jokboBuffLeft = Math.max(0, s.actions.jokboBuffLeft - dtSec);
      s.actions.fatigueDebuffLeft = Math.max(0, s.actions.fatigueDebuffLeft - dtSec);

      // Speed to simulated weeks: 1x => 1 week / 15s, 3x => 1 week / 5s, 10x => 1 week / 1.5s
      const weeksPerRealSec = s.speed / 15;
      const deltaWeeks = dtSec * weeksPerRealSec;
      const classHoursElapsed = deltaWeeks * initialConfig.weeklyHours;

      const prevWeek = s.weekProgress;
      s.weekProgress = Math.min(SEMESTER_TOTAL_WEEKS, s.weekProgress + deltaWeeks);

      const exam = isExamWeek(s.weekProgress);
      const examMult = exam.active ? 2 : 1;

      // Check burnout forced rest state
      if (s.burnoutLeft > 0) {
        s.burnoutLeft = Math.max(0, s.burnoutLeft - dtSec);
        // Tuition evaporates during forced burnout rest, stamina recovers to 25% over 3s
        s.wastedTuition += classHoursElapsed * hourlyTuition;
        s.stamina = Math.min(25, s.stamina + (25 / 3) * dtSec);
        s.distractWeeks += deltaWeeks;
        soundEngine.playCoinEvaporate(false);

        if (s.burnoutLeft <= 0) {
          pushLog('번아웃에서 정신을 차렸습니다. 행동을 다시 선택하세요.', 'info');
        }
      } else {
        const activeJob = s.selectedJobId
          ? JOB_DEFINITIONS.find((j) => j.id === s.selectedJobId) ?? null
          : null;
        const activeWage = activeJob ? s.customWages[activeJob.id] : 0;

        if (s.mode === 'alba' && !activeJob) {
          s.mode = 'study';
          setMode('study');
        }

        if (s.mode === 'study') {
          s.studyWeeks += deltaWeeks;
          const coffeeMult = s.actions.coffeeBuffLeft > 0 ? 1.5 : 1;
          const jokboMult = s.actions.jokboBuffLeft > 0 ? 2.0 : 1;
          const fatigueMult = s.actions.fatigueDebuffLeft > 0 ? 0.72 : 1;

          const gpaDelta = 0.15 * deltaWeeks * examMult * coffeeMult * jokboMult * fatigueMult;
          s.gpa = Math.min(4.5, s.gpa + gpaDelta);
          if (exam.active) {
            s.examGpaGain += gpaDelta;
          }

          const staminaDrain =
            (26 + (s.actions.fatigueDebuffLeft > 0 ? 9 : 0)) * deltaWeeks;
          s.stamina = Math.max(0, s.stamina - staminaDrain);
        } else if (s.mode === 'alba' && activeJob) {
          s.albaWeeks += deltaWeeks;
          const earned = classHoursElapsed * activeWage;
          const wasted = classHoursElapsed * hourlyTuition;

          s.albaIncome += earned;
          s.wastedTuition += wasted;
          s.gpa = Math.max(MIN_ENROLLED_GPA, s.gpa - 0.14 * deltaWeeks * examMult);
          s.absencesFloat += activeJob.absencePerWeek * deltaWeeks;
          s.stamina = Math.max(0, s.stamina - activeJob.staminaDrainPerWeek * deltaWeeks);

          if (activeJob.hasFatiguePenalty) {
            s.actions.fatigueDebuffLeft = 5.0;
          }

          soundEngine.playAlbaDeposit(false);
        } else if (s.mode === 'phone') {
          s.distractWeeks += deltaWeeks;
          s.wastedTuition += classHoursElapsed * hourlyTuition;
          s.gpa = Math.max(MIN_ENROLLED_GPA, s.gpa - 0.08 * deltaWeeks * examMult);
          s.stamina = Math.min(100, s.stamina + 24 * deltaWeeks);
          soundEngine.playCoinEvaporate(false);
        } else if (s.mode === 'sleep') {
          s.distractWeeks += deltaWeeks;
          s.wastedTuition += classHoursElapsed * hourlyTuition;
          s.gpa = Math.max(MIN_ENROLLED_GPA, s.gpa - 0.04 * deltaWeeks * examMult);
          s.stamina = Math.min(100, s.stamina + 58 * deltaWeeks);
          soundEngine.playCoinEvaporate(false);
        }

        // Check burnout trigger
        if (s.stamina <= 0 && (s.mode === 'study' || s.mode === 'alba')) {
          triggerBurnout();
        }
      }

      // Check exam week entry logs
      if (prevWeek < 6 && s.weekProgress >= 6) {
        soundEngine.playWarningAlarm(false);
        pushLog('중간고사 기간(7~8주차) 돌입! 학점 변동 2배 적용', 'warning');
      } else if (prevWeek < 13 && s.weekProgress >= 13) {
        soundEngine.playWarningAlarm(false);
        pushLog('기말고사 기간(14~15주차) 돌입! 마지막 역전 기회 (학점 변동 2배)', 'warning');
      }

      // Check scholarship tiers, tutoring unlock, absence penalty, waste milestones
      checkThresholds();

      // Sample chart every 0.2 weeks
      if (s.weekProgress - s.lastChartSampleWeek >= 0.2 || s.weekProgress >= SEMESTER_TOTAL_WEEKS) {
        s.lastChartSampleWeek = s.weekProgress;
        appendChartPoint();
      }

      // Check Random Campus Events at exact weeks 3, 6, 9, 12
      for (const triggerWk of EVENT_TRIGGER_WEEKS) {
        // Trigger at start of week 3 (weekProgress >= 2.3), 6 (>= 5.3), 9 (>= 8.3), 12 (>= 11.3)
        const triggerPoint = triggerWk - 0.7;
        if (
          prevWeek < triggerPoint &&
          s.weekProgress >= triggerPoint &&
          !s.triggeredEventWeeks.has(triggerWk)
        ) {
          s.triggeredEventWeeks.add(triggerWk);
          const nextEvent = s.eventQueue.shift();
          if (nextEvent) {
            s.prevSpeedBeforeEvent = s.speed;
            s.speed = 0;
            setSpeed(0);
            soundEngine.playWarningAlarm(false);
            setActiveEvent({ weekNumber: triggerWk, event: nextEvent });
            break;
          }
        }
      }

      // Record weekly ledger snapshot whenever a full week completes
      const completedIntWeek = Math.floor(s.weekProgress);
      if (completedIntWeek > s.lastSnapshotWeek && completedIntWeek <= SEMESTER_TOTAL_WEEKS) {
        const schNow = evaluateScholarship(s.gpa, initialConfig.tuition);
        const totalCostsNow = s.wastedTuition + s.livingExpense + s.retakePenalty;
        const netNow = s.albaIncome + schNow.amount - totalCostsNow;
        const snap: WeeklyLedgerSnapshot = {
          week: completedIntWeek,
          gpa: s.gpa,
          albaIncome: s.albaIncome,
          scholarshipAmount: schNow.amount,
          totalCosts: totalCostsNow,
          netPnL: netNow,
          deltaFromPrev: netNow - s.prevWeekPnL,
        };
        s.lastSnapshotWeek = completedIntWeek;
        s.prevWeekPnL = netNow;
        setWeeklySnapshots((prev) => [...prev, snap]);
      }

      // Flush React state
      setWeekProgress(s.weekProgress);
      setGpa(s.gpa);
      setStamina(s.stamina);
      setBurnoutLeft(s.burnoutLeft);
      setAlbaIncome(s.albaIncome);
      setWastedTuition(s.wastedTuition);
      setLivingExpense(s.livingExpense);
      setRetakePenalty(s.retakePenalty);
      setAbsencesFloat(s.absencesFloat);
      setAlbaHours(s.albaWeeks * initialConfig.weeklyHours);
      setWastedHours((s.albaWeeks + s.distractWeeks) * initialConfig.weeklyHours);
      setActions({ ...s.actions });

      // End of Week 15 -> Finalize
      if (s.weekProgress >= SEMESTER_TOTAL_WEEKS) {
        finalizeSemester(false);
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [
    appendChartPoint,
    checkThresholds,
    finalizeSemester,
    hourlyTuition,
    initialConfig.tuition,
    initialConfig.weeklyHours,
    pushLog,
    triggerBurnout,
  ]);

  // Derived visual metrics
  const scholarship = evaluateScholarship(gpa, initialConfig.tuition);
  const netPnL =
    albaIncome + scholarship.amount - wastedTuition - livingExpense - retakePenalty;
  const isProfit = netPnL >= 0;
  const displayWeek = Math.min(SEMESTER_TOTAL_WEEKS, Math.floor(weekProgress) + 1);
  const semesterPct = Math.min(100, (weekProgress / SEMESTER_TOTAL_WEEKS) * 100);
  const examStatus = isExamWeek(weekProgress);
  const intAbsences = Math.floor(absencesFloat);

  const selectedJob = selectedJobId
    ? JOB_DEFINITIONS.find((j) => j.id === selectedJobId) ?? null
    : null;
  const selectedWage = selectedJob ? customWages[selectedJob.id] : null;

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4">
      {/* Top Fixed Simulation Control Bar */}
      <div className="bg-[#111622] border border-slate-800/90 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Week & Progress */}
        <div className="flex items-center gap-3.5 min-w-[200px]">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold font-numeric text-white">
                {displayWeek}주차
              </span>
              <span className="text-xs text-slate-400 font-numeric">
                / 15주차 ({Math.round(semesterPct)}%)
              </span>
            </div>
            <div className="w-36 sm:w-44 h-1.5 bg-[#090C12] rounded-full overflow-hidden mt-1">
              <div
                className={`h-full transition-transform duration-150 origin-left ${
                  examStatus.active ? 'bg-red-500' : 'bg-emerald-400'
                }`}
                style={{ width: '100%', transform: `scaleX(${Math.max(0.01, semesterPct / 100)})` }}
              />
            </div>
          </div>
        </div>

        {/* Center: Speed Controller */}
        <div
          role="group"
          aria-label="시뮬레이션 시간 배속 컨트롤러"
          className="inline-flex items-center gap-1 p-1 bg-[#090C12] border border-slate-800 rounded-xl overflow-x-auto max-w-full"
        >
          {SPEED_CONTROLS.map((ctrl) => {
            const active = speed === ctrl.value;
            return (
              <button
                key={ctrl.value}
                type="button"
                disabled={Boolean(activeEvent)}
                onClick={() => handleSpeedChange(ctrl.value)}
                aria-pressed={active}
                className={`min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  active
                    ? ctrl.value === 0
                      ? 'bg-slate-700 text-white'
                      : 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {ctrl.value === 0 ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
                <span className="hidden md:inline">{ctrl.label}</span>
                <span className="md:hidden">{ctrl.short}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Early End Settlement */}
        <button
          type="button"
          onClick={() => finalizeSemester(true)}
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Flag className="w-3.5 h-3.5 text-amber-400" />
          <span>조기 종강(결산하기)</span>
        </button>
      </div>

      {/* Exam Period Red Banner */}
      <AnimatePresence>
        {examStatus.active && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="bg-red-950/55 border border-red-500/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
          >
            <div className="flex items-center gap-2 font-bold text-red-300">
              <Flame className="w-4 h-4 text-red-400 shrink-0" />
              <span>시험기간 버프 발동 — {examStatus.label}</span>
            </div>
            <span className="text-red-200/90 text-xs">
              열공 시 학점 상승 <strong>2배</strong> · 딴짓 및 알바 시 학점 하락{' '}
              <strong>2배</strong>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Burnout Forced Rest Banner */}
      <AnimatePresence>
        {burnoutLeft > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="bg-amber-950/60 border border-amber-500/80 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <div className="flex items-center gap-2.5 text-amber-200 font-semibold">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                번아웃(강제 기절) 상태! 체력이 0%가 되어 강제 휴식 중입니다 (등록금 증발 중)
              </span>
            </div>
            <span className="font-numeric font-bold text-amber-300 text-base shrink-0">
              {burnoutLeft.toFixed(1)}s
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main 12-Column Trading Terminal Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Center 8 Columns: Net P&L + Chart + Opportunity + Gauges + Controls */}
        <div className="xl:col-span-8 space-y-4">
          {/* 1. Net P&L Header + Pure SVG Trading Chart */}
          <section
            aria-label="실시간 순손익 및 차트"
            className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 sm:p-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 mb-4 border-b border-slate-800/80">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>실시간 순손익 (Net P&amp;L)</span>
                  <span aria-hidden="true">·</span>
                  <span className={isProfit ? 'text-emerald-400 font-medium' : 'text-red-400 font-medium'}>
                    {isProfit ? '흑자 운영 중' : '적자 경고'}
                  </span>
                </div>
                <div
                  className={`mt-1 text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold font-numeric tracking-tight leading-none ${
                    isProfit ? 'text-emerald-400' : 'text-red-500'
                  }`}
                >
                  {formatSignedWon(netPnL)}
                </div>
              </div>

              {/* Active Buffs & Quick Expense Summary (unboxed text) */}
              <div className="flex flex-col sm:items-end gap-1 text-xs">
                <div className="text-slate-400 font-numeric">
                  커피·밥약·족보 지출:{' '}
                  <span className="text-slate-200">-{formatWon(livingExpense)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {actions.coffeeBuffLeft > 0 && (
                    <span className="text-amber-300 font-numeric font-medium">
                      아아 1.5x ({actions.coffeeBuffLeft.toFixed(1)}s)
                    </span>
                  )}
                  {actions.jokboBuffLeft > 0 && (
                    <span className="text-emerald-300 font-numeric font-medium">
                      족보 2.0x ({actions.jokboBuffLeft.toFixed(1)}s)
                    </span>
                  )}
                  {actions.fatigueDebuffLeft > 0 && (
                    <span className="text-red-400 font-numeric font-medium">
                      야간물류 피로 ({actions.fatigueDebuffLeft.toFixed(1)}s)
                    </span>
                  )}
                  {actions.coffeeBuffLeft <= 0 &&
                    actions.jokboBuffLeft <= 0 &&
                    actions.fatigueDebuffLeft <= 0 && (
                      <span className="text-slate-500">활성 버프 없음</span>
                    )}
                </div>
              </div>
            </div>

            <PnLChart
              points={chartPoints}
              currentWeek={weekProgress}
              currentPnL={netPnL}
              tuition={initialConfig.tuition}
              initialGpa={initialConfig.initialGpa}
            />
          </section>

          {/* 2. Opportunity Cost 3-Way Comparison + GPA/Stamina/Absence Gauges */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 flex flex-col">
              <div className="flex-1">
                <OpportunityPanel
                  albaIncome={albaIncome}
                  wastedTuition={wastedTuition}
                  retakePenalty={retakePenalty}
                  scholarshipAmount={scholarship.amount}
                  scholarshipTierName={scholarship.name}
                  hourlyTuition={hourlyTuition}
                  selectedJobName={selectedJob ? selectedJob.name : null}
                  selectedJobWage={selectedWage}
                  tuitionTotal={initialConfig.tuition}
                />
              </div>
            </div>

            {/* Right 5 cols: Academic & Health Telemetry Gauges */}
            <section
              aria-label="학점 체력 결석 상태"
              className="lg:col-span-5 bg-[#111622] border border-slate-800/90 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4"
            >
              {/* GPA & Scholarship Tier Gauge */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-emerald-400" />
                    <span>예상 학점 (GPA)</span>
                    {initialConfig.isFreshman && (
                      <span className="text-[10px] font-medium text-cyan-300">· 신입생</span>
                    )}
                  </span>
                  <span className="font-numeric text-lg font-extrabold text-white">
                    {gpa.toFixed(2)}
                    <span className="text-xs font-normal text-slate-500"> / 4.50</span>
                  </span>
                </div>

                {/* GPA Progress Track with Minimum Enrolled Floor & Scholarship Cutline Ticks */}
                <div className="relative h-3 w-full bg-[#090C12] rounded-md overflow-hidden border border-slate-800">
                  <div
                    className={`h-full transition-transform duration-150 origin-left ${
                      gpa >= 4.25
                        ? 'bg-emerald-400'
                        : gpa >= 3.8
                        ? 'bg-emerald-500'
                        : gpa >= 2.5
                        ? 'bg-amber-400'
                        : 'bg-red-500'
                    }`}
                    style={{ width: '100%', transform: `scaleX(${Math.max(0.01, gpa / 4.5)})` }}
                  />
                  {/* Enrolled minimum GPA floor marker at 1.75 */}
                  <div
                    title={`재학생 최소 하한 ${MIN_ENROLLED_GPA.toFixed(2)}`}
                    className="absolute top-0 bottom-0 w-[2px] bg-red-300/80"
                    style={{ left: `${(MIN_ENROLLED_GPA / 4.5) * 100}%` }}
                  />
                  {/* Tier cutlines at 2.50, 3.50, 3.80, 4.25 */}
                  {[2.5, 3.5, 3.8, 4.25].map((cut) => (
                    <div
                      key={cut}
                      title={`기준 ${cut.toFixed(2)}`}
                      className="absolute top-0 bottom-0 w-[1.5px] bg-white/45"
                      style={{ left: `${(cut / 4.5) * 100}%` }}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className={scholarship.tier > 0 ? 'text-emerald-400 font-medium' : 'text-red-400'}>
                    {scholarship.name}
                  </span>
                  <span className="font-numeric">
                    {scholarship.nextThreshold
                      ? `하한 ${MIN_ENROLLED_GPA.toFixed(2)} · 다음 ${scholarship.nextThreshold.toFixed(2)}`
                      : `하한 ${MIN_ENROLLED_GPA.toFixed(2)} · 최고 티어`}
                  </span>
                </div>
              </div>

              {/* Stamina / Mental Bar */}
              <div className="space-y-1.5 pt-3 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                    <Battery
                      className={`w-3.5 h-3.5 ${
                        stamina <= 25 ? 'text-red-400' : 'text-sky-400'
                      }`}
                    />
                    <span>체력 (멘탈)</span>
                  </span>
                  <span
                    className={`font-numeric font-bold ${
                      stamina <= 25 ? 'text-red-400' : 'text-slate-100'
                    }`}
                  >
                    {Math.round(stamina)}%
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[#090C12] rounded-md overflow-hidden border border-slate-800">
                  <div
                    className={`h-full transition-transform duration-150 origin-left ${
                      stamina <= 20
                        ? 'bg-red-500'
                        : stamina <= 45
                        ? 'bg-amber-400'
                        : 'bg-sky-400'
                    }`}
                    style={{ width: '100%', transform: `scaleX(${Math.max(0, stamina / 100)})` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500">
                  {stamina <= 20
                    ? '위험: 0% 도달 시 3초 번아웃(강제 기절)'
                    : '열공·알바 시 소모 · 꿀잠/아아로 회복'}
                </div>
              </div>

              {/* Absence Warning Bar */}
              <div className="space-y-1.5 pt-3 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                    <AlertTriangle
                      className={`w-3.5 h-3.5 ${
                        intAbsences >= 3 ? 'text-red-400' : 'text-amber-400'
                      }`}
                    />
                    <span>누적 결석 경고</span>
                  </span>
                  <span
                    className={`font-numeric font-bold ${
                      intAbsences > MAX_SAFE_ABSENCES
                        ? 'text-red-400'
                        : intAbsences >= 3
                        ? 'text-amber-400'
                        : 'text-slate-200'
                    }`}
                  >
                    {intAbsences} / {MAX_SAFE_ABSENCES}회
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((slot) => {
                    const filled = intAbsences >= slot;
                    const isOver = slot === 5;
                    return (
                      <div
                        key={slot}
                        className={`h-2 rounded-sm transition-colors ${
                          filled
                            ? isOver
                              ? 'bg-red-500'
                              : slot >= 3
                              ? 'bg-amber-500'
                              : 'bg-amber-400/75'
                            : 'bg-[#090C12] border border-slate-800'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="text-[11px]">
                  {penaltyTriggered ? (
                    <span className="text-red-400 font-semibold">
                      결석 4회 초과! 재수강 위약금 -300,000원 부과됨
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      4회 초과 시 F학점 재수강 위약금(-300,000원) 발생
                    </span>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* 3. Bottom Control Deck: 4 Modes + Job Switcher + 4 Special Actions */}
          <section className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 sm:p-5 space-y-5">
            {/* 4 Real-Time Action Mode Switcher */}
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <h2 className="text-sm font-semibold text-white">실시간 행동 모드 전환</h2>
                <span className="text-[11px] text-slate-400">
                  학기 중 언제든 즉시 전환 가능
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {MODE_META.map((m) => {
                  const Icon = m.icon;
                  const active = mode === m.id;
                  const albaUnavailable = m.id === 'alba' && !selectedJobId;
                  const disabled = burnoutLeft > 0 || Boolean(activeEvent) || albaUnavailable;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleModeChange(m.id)}
                      aria-pressed={active}
                      className={`min-h-[76px] p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-45 disabled:cursor-not-allowed ${
                        active
                          ? m.activeBg
                          : 'bg-[#0C1018] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Icon className={`w-4 h-4 shrink-0 ${m.accentClass}`} />
                        <span className="text-xs sm:text-[13px] font-bold truncate">
                          {m.title}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 leading-snug">
                        {albaUnavailable ? '하단에서 알바 선택 시 활성' : m.effectLine}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inline Job Switcher & Deselect Toggle + Wage Quick Tuner */}
            <div className="pt-4 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold text-slate-300">
                  알바 직종 선택 · 해제 (다시 클릭하면 해제 · 과외는 GPA 3.50 이상)
                </span>
                {selectedJob && selectedWage !== null ? (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-400">현재 시급:</span>
                    <button
                      type="button"
                      onClick={() => handleInlineWageNudge(selectedJobId, -500)}
                      className="w-6 h-6 rounded bg-[#090C12] border border-slate-700 text-slate-300 hover:text-white font-numeric text-xs"
                      aria-label="시급 500원 내리기"
                    >
                      -
                    </button>
                    <span className="font-numeric font-bold text-amber-300 min-w-[74px] text-center">
                      {formatWon(selectedWage)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleInlineWageNudge(selectedJobId, 500)}
                      className="w-6 h-6 rounded bg-[#090C12] border border-slate-700 text-slate-300 hover:text-white font-numeric text-xs"
                      aria-label="시급 500원 올리기"
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-emerald-400 font-medium">
                    알바 미선택 (학업 집중 상태)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {/* Explicit Deselect / No-Alba Button */}
                <button
                  type="button"
                  onClick={() => handleJobSelect(null)}
                  aria-pressed={selectedJobId === null}
                  className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    selectedJobId === null
                      ? 'bg-emerald-500/15 border-emerald-500/70 text-white'
                      : 'bg-[#0C1018] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">알바 안 함</div>
                  <div className="text-[11px] text-emerald-400/90 mt-0.5">선택 해제</div>
                </button>

                {JOB_DEFINITIONS.map((job) => {
                  const locked = job.minGpaRequired !== undefined && gpa < job.minGpaRequired;
                  const active = selectedJobId === job.id;
                  const wage = customWages[job.id];
                  return (
                    <button
                      key={job.id}
                      type="button"
                      disabled={locked}
                      aria-pressed={active}
                      onClick={() => handleJobSelect(job.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-45 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-amber-500/15 border-amber-500/70 text-white'
                          : 'bg-[#0C1018] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                        <span className="truncate">{job.name}</span>
                        {locked ? (
                          <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                        ) : job.minGpaRequired ? (
                          <Unlock className="w-3 h-3 text-emerald-400 shrink-0" />
                        ) : null}
                      </div>
                      <div className="text-[11px] font-numeric text-amber-400/90 mt-0.5">
                        {locked ? 'GPA 3.50 필요' : `${formatWon(wage)}/h`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 One-Click Special Actions with Cooldowns */}
            <div className="pt-4 border-t border-slate-800/80">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>원클릭 특수 액션</span>
                </span>
                <span className="text-[11px] text-slate-500">쿨타임 완료 시 즉시 사용 가능</span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {/* 1. Cut Class */}
                <button
                  type="button"
                  disabled={actions.cutClassCooldown > 0 || Boolean(activeEvent)}
                  onClick={() => handleSpecialAction('cut')}
                  className="min-h-[68px] p-3 rounded-xl border border-red-500/35 bg-red-950/20 hover:bg-red-950/35 hover:border-red-500/60 disabled:opacity-45 disabled:cursor-not-allowed text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-white">
                    <span className="flex items-center gap-1.5 truncate">
                      <Footprints className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      <span>출튀 감행</span>
                    </span>
                    {actions.cutClassCooldown > 0 && (
                      <span className="font-numeric text-[11px] text-red-300">
                        {Math.ceil(actions.cutClassCooldown)}s
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                    체력 +35 · -2.5만 증발 · 25% 재호명
                  </div>
                </button>

                {/* 2. Iced Americano */}
                <button
                  type="button"
                  disabled={actions.coffeeCooldown > 0 || Boolean(activeEvent)}
                  onClick={() => handleSpecialAction('coffee')}
                  className="min-h-[68px] p-3 rounded-xl border border-amber-500/35 bg-amber-950/20 hover:bg-amber-950/35 hover:border-amber-500/60 disabled:opacity-45 disabled:cursor-not-allowed text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-white">
                    <span className="flex items-center gap-1.5 truncate">
                      <Coffee className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>아아 수혈 (-2,000원)</span>
                    </span>
                    {actions.coffeeCooldown > 0 && (
                      <span className="font-numeric text-[11px] text-amber-300">
                        {Math.ceil(actions.coffeeCooldown)}s
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                    체력 +25 · 8초간 열공 1.5배
                  </div>
                </button>

                {/* 3. Senior Jokbo */}
                <button
                  type="button"
                  disabled={actions.jokboCooldown > 0 || Boolean(activeEvent)}
                  onClick={() => handleSpecialAction('jokbo')}
                  className="min-h-[68px] p-3 rounded-xl border border-emerald-500/35 bg-emerald-950/20 hover:bg-emerald-950/35 hover:border-emerald-500/60 disabled:opacity-45 disabled:cursor-not-allowed text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-white">
                    <span className="flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>선배 족보 (-15,000원)</span>
                    </span>
                    {actions.jokboCooldown > 0 && (
                      <span className="font-numeric text-[11px] text-emerald-300">
                        {Math.ceil(actions.jokboCooldown)}s
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                    10초간 학점 상승 속도 2배
                  </div>
                </button>

                {/* 4. Team Project Bus Carry */}
                <button
                  type="button"
                  disabled={actions.busCarryCooldown > 0 || Boolean(activeEvent)}
                  onClick={() => handleSpecialAction('bus')}
                  className="min-h-[68px] p-3 rounded-xl border border-sky-500/35 bg-sky-950/20 hover:bg-sky-950/35 hover:border-sky-500/60 disabled:opacity-45 disabled:cursor-not-allowed text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-white">
                    <span className="flex items-center gap-1.5 truncate">
                      <Bus className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>조별과제 버스 운전</span>
                    </span>
                    {actions.busCarryCooldown > 0 && (
                      <span className="font-numeric text-[11px] text-sky-300">
                        {Math.ceil(actions.busCarryCooldown)}s
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                    체력 -35 소모 · 학점 즉시 +0.18
                  </div>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right 4 Columns: Live Activity & Price-Equivalent Feed */}
        <aside
          aria-labelledby="activity-log-heading"
          className="xl:col-span-4 bg-[#111622] border border-slate-800/90 rounded-xl p-4 sm:p-5 flex flex-col xl:h-[780px]"
        >
          <div className="flex items-baseline justify-between gap-2 pb-3 mb-3 border-b border-slate-800/80">
            <h2 id="activity-log-heading" className="text-sm font-semibold text-white">
              실시간 활동 · 물가 환산 로그
            </h2>
            <span className="text-[11px] text-slate-500 font-numeric">{logs.length}건</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[380px] xl:max-h-none">
            <AnimatePresence initial={false}>
              {logs.map((item) => {
                const styleMap: Record<ActivityLogType, string> = {
                  info: 'bg-[#0C1018] border-slate-800/80 text-slate-200',
                  profit: 'bg-emerald-950/25 border-emerald-500/35 text-emerald-200',
                  scholarship: 'bg-emerald-950/40 border-emerald-400/60 text-emerald-100',
                  warning: 'bg-amber-950/25 border-amber-500/35 text-amber-200',
                  loss: 'bg-red-950/35 border-red-500/50 text-red-200',
                  milestone: 'bg-red-950/25 border-amber-500/40 text-amber-100',
                  event: 'bg-sky-950/25 border-sky-500/40 text-sky-100',
                };

                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className={`rounded-lg border px-3 py-2.5 text-xs ${styleMap[item.type]}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold leading-snug">{item.message}</span>
                      <span className="font-numeric text-[10px] text-slate-400 shrink-0">
                        {item.week}주
                      </span>
                    </div>
                    {item.detail && (
                      <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                        {item.detail}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </aside>
      </div>

      {/* Real-Time P&L Statement & Weekly Breakdown Table */}
      <PnLLedgerTable
        tuitionTotal={initialConfig.tuition}
        hourlyTuition={hourlyTuition}
        selectedJobName={selectedJob ? selectedJob.name : null}
        selectedJobWage={selectedWage}
        albaHours={albaHours}
        wastedHours={wastedHours}
        albaIncome={albaIncome}
        scholarshipAmount={scholarship.amount}
        scholarshipTierName={scholarship.name}
        gpa={gpa}
        wastedTuition={wastedTuition}
        livingExpense={livingExpense}
        retakePenalty={retakePenalty}
        intAbsences={intAbsences}
        displayWeek={displayWeek}
        weeklySnapshots={weeklySnapshots}
      />

      {/* Random Campus Event Dilemma Modal */}
      <AnimatePresence>
        {activeEvent && (
          <CampusEventModal
            event={activeEvent.event}
            weekNumber={activeEvent.weekNumber}
            currentGpa={gpa}
            onSelectChoice={handleEventChoice}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
