import {
  DEFAULT_CONFIG,
  DEFAULT_CUSTOM_WAGES,
  DONGYANG_SEMI_TUITION,
  formatSignedWon,
  formatWon,
  FRESHMAN_START_GPA,
  HallOfFameRecord,
  MIN_ENROLLED_GPA,
  SimulationConfig,
  SimulationSummary,
} from '../types';

const CONFIG_KEY = 'campus_pnl_config_v1';
const HOF_KEY = 'campus_pnl_hof_v1';
const MUTE_KEY = 'campus_pnl_muted_v1';

export function loadConfig(): SimulationConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SimulationConfig>;
    return {
      tuition:
        typeof parsed.tuition === 'number' && parsed.tuition > 0
          ? parsed.tuition === 3_610_000 || parsed.tuition === 3_755_000
            ? DONGYANG_SEMI_TUITION
            : parsed.tuition
          : DEFAULT_CONFIG.tuition,
      weeklyHours:
        typeof parsed.weeklyHours === 'number' && parsed.weeklyHours > 0
          ? parsed.weeklyHours
          : DEFAULT_CONFIG.weeklyHours,
      semesterWeeks: DEFAULT_CONFIG.semesterWeeks,
      isFreshman: typeof parsed.isFreshman === 'boolean' ? parsed.isFreshman : false,
      initialGpa:
        parsed.isFreshman === true
          ? FRESHMAN_START_GPA
          : typeof parsed.initialGpa === 'number' && parsed.initialGpa <= 4.5
          ? Math.max(MIN_ENROLLED_GPA, parsed.initialGpa)
          : DEFAULT_CONFIG.initialGpa,
      initialStamina:
        typeof parsed.initialStamina === 'number' &&
        parsed.initialStamina >= 20 &&
        parsed.initialStamina <= 100
          ? parsed.initialStamina
          : DEFAULT_CONFIG.initialStamina,
      selectedJobId:
        parsed.selectedJobId === null
          ? null
          : parsed.selectedJobId ?? DEFAULT_CONFIG.selectedJobId,
      customWages: {
        ...DEFAULT_CUSTOM_WAGES,
        ...(parsed.customWages ?? {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(config: SimulationConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMutePreference(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMutePreference(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, String(muted));
  } catch {
    // Ignore storage errors
  }
}

export function loadHallOfFame(): HallOfFameRecord[] {
  try {
    const raw = localStorage.getItem(HOF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HallOfFameRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveToHallOfFame(summary: SimulationSummary): HallOfFameRecord[] {
  const existing = loadHallOfFame();
  // Downsample trajectory to <= 40 points to keep localStorage lightweight
  const rawTraj = summary.trajectory ?? [];
  const compactTrajectory =
    rawTraj.length <= 40
      ? rawTraj
      : rawTraj.filter(
          (_, idx) =>
            idx === 0 ||
            idx === rawTraj.length - 1 ||
            idx % Math.ceil(rawTraj.length / 38) === 0
        );

  const entry: HallOfFameRecord = {
    id: summary.id,
    timestamp: summary.timestamp,
    netPnL: Math.round(summary.netPnL),
    finalGpa: Number(summary.finalGpa.toFixed(2)),
    title: summary.title,
    completedWeeks: Number(summary.completedWeeks.toFixed(1)),
    albaIncome: Math.round(summary.albaIncome),
    scholarshipAmount: Math.round(summary.scholarshipAmount),
    wastedTuition: Math.round(summary.wastedTuition),
    livingExpense: Math.round(summary.livingExpense),
    retakePenalty: Math.round(summary.retakePenalty),
    finalAbsences: summary.finalAbsences,
    earlyEnded: summary.earlyEnded,
    whatIfAllInPnL: Math.round(summary.whatIfAllInPnL),
    whatIfDiff: Math.round(summary.whatIfDiff),
    albaWeeks: Number(summary.albaWeeks.toFixed(2)),
    studyWeeks: Number(summary.studyWeeks.toFixed(2)),
    distractWeeks: Number(summary.distractWeeks.toFixed(2)),
    configSnapshot: summary.configSnapshot,
    trajectory: compactTrajectory,
    summary: {
      ...summary,
      trajectory: compactTrajectory,
    },
  };

  const merged = [entry, ...existing]
    .sort((a, b) => b.netPnL - a.netPnL)
    .slice(0, 12);

  try {
    localStorage.setItem(HOF_KEY, JSON.stringify(merged));
  } catch {
    // Fallback without heavy trajectory/summary if quota is exceeded
    try {
      const slim = merged.map(({ trajectory: _t, summary: _s, ...rest }) => rest);
      localStorage.setItem(HOF_KEY, JSON.stringify(slim));
    } catch {
      // Ignore storage quota errors
    }
  }
  return merged;
}

export function clearHallOfFame(): void {
  try {
    localStorage.removeItem(HOF_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function generateReceiptNo(timestamp: number): string {
  const d = new Date(timestamp);
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
    d.getDate()
  ).padStart(2, '0')}`;
  const seq = String(timestamp % 10000).padStart(4, '0');
  return `CPL-${ymd}-${seq}`;
}

export function formatDateTimeKorean(timestamp: number): string {
  const d = new Date(timestamp);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function buildSettlementPlainText(summary: SimulationSummary): string {
  const isDongyangSemi = summary.configSnapshot.tuition === DONGYANG_SEMI_TUITION;
  const studentType = summary.configSnapshot.isFreshman ? '신입생 (1학년)' : '재학생';
  const lines = [
    '==========================================',
    '     캠퍼스 P&L 학기 최종 손익 결산서     ',
    isDongyangSemi
      ? '  (동양미래대 반도체전자공학과 정산표)   '
      : '    (OO대학교 등록금·알바·장학금 정산표)    ',
    '==========================================',
    `결산번호   : ${summary.receiptNo}`,
    `결산일시   : ${formatDateTimeKorean(summary.timestamp)}`,
    `학적구분   : ${studentType}`,
    `수강기간   : ${summary.completedWeeks.toFixed(1)}주차 / 15.0주차${
      summary.earlyEnded ? ' (조기 종강)' : ' (정규 종강)'
    }`,
    `최종학점   : GPA ${summary.finalGpa.toFixed(2)} / 4.50`,
    `누적결석   : ${summary.finalAbsences}회`,
    '------------------------------------------',
    '[항목별 손익 정산]',
    `+ 누적 알바 소득     : +${formatWon(summary.albaIncome)}`,
    `+ 확보 장학금        : +${formatWon(summary.scholarshipAmount)} (${summary.scholarshipTierName})`,
    `- 낭비된 등록금      : -${formatWon(summary.wastedTuition)}`,
    `- 커피·밥약·족보     : -${formatWon(summary.livingExpense)}`,
    `- 재수강 위약금      : -${formatWon(summary.retakePenalty)}`,
    '------------------------------------------',
    `최종 순손익 (Net P&L): ${formatSignedWon(summary.netPnL)}`,
    '------------------------------------------',
    '[만약에 시뮬레이터 — 기회비용 비교]',
    `내 실제 선택 결과    : ${formatSignedWon(summary.netPnL)}`,
    `수업 올인 장학금 시  : ${formatSignedWon(summary.whatIfAllInPnL)} (차이: ${formatSignedWon(
      summary.whatIfDiff
    )})`,
    '==========================================',
    `획득 칭호: "${summary.title}"`,
    '==========================================',
  ];
  return lines.join('\n');
}
