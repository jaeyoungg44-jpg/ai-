export type ActionMode = 'study' | 'alba' | 'phone' | 'sleep';

export type JobId = 'convenience' | 'restaurant' | 'logistics' | 'tutoring';

export type SimSpeed = 0 | 1 | 3 | 5 | 10;

export interface TuitionPreset {
  id: string;
  label: string;
  shortLabel?: string;
  amount: number;
  freshmanAmount?: number;
}

export interface JobDefinition {
  id: JobId;
  name: string;
  defaultWage: number;
  staminaDrainPerWeek: number;
  absencePerWeek: number;
  staminaLabel: string;
  riskLabel: string;
  minGpaRequired?: number;
  hasFatiguePenalty?: boolean;
  description: string;
}

export interface SimulationConfig {
  tuition: number;
  weeklyHours: number;
  semesterWeeks: number;
  initialGpa: number;
  isFreshman: boolean;
  initialStamina: number;
  selectedJobId: JobId | null;
  customWages: Record<JobId, number>;
}

export interface ChartPoint {
  week: number;
  netPnL: number;
  albaIncome: number;
  wastedTotal: number;
  scholarship: number;
  marker?: {
    type: 'scholarship-up' | 'scholarship-down' | 'penalty' | 'event';
    label: string;
  };
}

export type ActivityLogType =
  | 'info'
  | 'profit'
  | 'loss'
  | 'warning'
  | 'milestone'
  | 'scholarship'
  | 'event';

export interface ActivityLogItem {
  id: string;
  week: number;
  message: string;
  detail?: string;
  type: ActivityLogType;
}

export interface SpecialActionState {
  cutClassCooldown: number;
  coffeeCooldown: number;
  jokboCooldown: number;
  busCarryCooldown: number;
  coffeeBuffLeft: number; // 8s real time, 1.5x study efficiency
  jokboBuffLeft: number; // 10s real time, 2x GPA gain
  fatigueDebuffLeft: number; // from night logistics
}

export interface CampusEventChoice {
  id: string;
  label: string;
  summary: string;
  tone: 'risk' | 'safe';
}

export interface CampusEventDefinition {
  id: string;
  title: string;
  situation: string;
  choiceA: CampusEventChoice;
  choiceB: CampusEventChoice;
}

export interface SimulationSummary {
  id: string;
  timestamp: number;
  receiptNo: string;
  completedWeeks: number;
  earlyEnded: boolean;
  finalGpa: number;
  finalAbsences: number;
  albaIncome: number;
  scholarshipAmount: number;
  scholarshipTierName: string;
  wastedTuition: number;
  livingExpense: number;
  retakePenalty: number;
  netPnL: number;
  title: string;
  titleReason: string;
  whatIfAllInPnL: number;
  whatIfAllInScholarship: number;
  whatIfDiff: number;
  cutClassCount: number;
  albaWeeks: number;
  studyWeeks: number;
  distractWeeks: number;
  configSnapshot: SimulationConfig;
  trajectory?: ChartPoint[];
}

export interface HallOfFameRecord {
  id: string;
  timestamp: number;
  netPnL: number;
  finalGpa: number;
  title: string;
  completedWeeks: number;
  albaIncome: number;
  scholarshipAmount: number;
  // Optional rich analytics fields (populated for new runs, gracefully inferred for legacy records)
  wastedTuition?: number;
  livingExpense?: number;
  retakePenalty?: number;
  finalAbsences?: number;
  earlyEnded?: boolean;
  whatIfAllInPnL?: number;
  whatIfDiff?: number;
  albaWeeks?: number;
  studyWeeks?: number;
  distractWeeks?: number;
  configSnapshot?: SimulationConfig;
  trajectory?: ChartPoint[];
  summary?: SimulationSummary;
}

export const SEMESTER_TOTAL_WEEKS = 15;
export const EVENT_TRIGGER_WEEKS = [3, 6, 9, 12] as const;
export const RETAKE_PENALTY_AMOUNT = 300_000;
export const MAX_SAFE_ABSENCES = 4;
// 전국 대학 재학생 평균 학사경고 하한 기준 (1.50~2.00 구간 평균치)
export const MIN_ENROLLED_GPA = 1.75;
export const FRESHMAN_START_GPA = 3.0;
export const DONGYANG_SEMI_TUITION = 3_750_000;

export const TUITION_PRESETS: TuitionPreset[] = [
  { id: 'engineering', label: '공학계열 350만', amount: 3_500_000 },
  {
    id: 'dongyang-semi',
    label: '동양미래대학교 반도체전자공학과',
    shortLabel: '동양미래대 반도체전자',
    amount: DONGYANG_SEMI_TUITION,
  },
  { id: 'humanities', label: '인문계열 280만', amount: 2_800_000 },
  { id: 'arts', label: '예체능 400만', amount: 4_000_000 },
];

export function getPresetTuitionAmount(preset: TuitionPreset, isFreshman: boolean): number {
  if (isFreshman && preset.freshmanAmount !== undefined) {
    return preset.freshmanAmount;
  }
  return preset.amount;
}

export const JOB_DEFINITIONS: JobDefinition[] = [
  {
    id: 'convenience',
    name: '편의점·카페',
    defaultWage: 10_500,
    staminaDrainPerWeek: 30,
    absencePerWeek: 0.55,
    staminaLabel: '체력 소모 보통',
    riskLabel: '결석 위험 보통',
    description: '진입 장벽은 낮지만 시간당 등록금보다 시급이 낮아 장기전엔 적자 주의',
  },
  {
    id: 'restaurant',
    name: '식당 서빙·주방',
    defaultWage: 12_000,
    staminaDrainPerWeek: 40,
    absencePerWeek: 0.6,
    staminaLabel: '체력 소모 높음',
    riskLabel: '결석 위험 보통',
    description: '시급이 조금 더 높지만 피크타임 체력 소모가 상당함',
  },
  {
    id: 'logistics',
    name: '야간 물류·단기 상하차',
    defaultWage: 15_000,
    staminaDrainPerWeek: 54,
    absencePerWeek: 0.68,
    staminaLabel: '체력 소모 매우 높음',
    riskLabel: '다음 날 피로 페널티',
    hasFatiguePenalty: true,
    description: '수업 단가를 웃도는 단기 고소득, 대신 극심한 체력 소모와 피로 디버프',
  },
  {
    id: 'tutoring',
    name: '전공 과외·학원 강사',
    defaultWage: 25_000,
    staminaDrainPerWeek: 18,
    absencePerWeek: 0.42,
    staminaLabel: '체력 소모 낮음',
    riskLabel: 'GPA 3.50 이상 해금',
    minGpaRequired: 3.5,
    description: '학점 3.50 이상 달성 시 해금되는 캠퍼스 최고 효율 고시급 알바',
  },
];

export const DEFAULT_CUSTOM_WAGES: Record<JobId, number> = {
  convenience: 10_500,
  restaurant: 12_000,
  logistics: 15_000,
  tutoring: 25_000,
};

export const DEFAULT_CONFIG: SimulationConfig = {
  tuition: 3_500_000,
  weeklyHours: 18,
  semesterWeeks: SEMESTER_TOTAL_WEEKS,
  initialGpa: 2.8,
  isFreshman: false,
  initialStamina: 100,
  selectedJobId: 'convenience',
  customWages: { ...DEFAULT_CUSTOM_WAGES },
};

export interface WasteMilestone {
  id: string;
  threshold: number;
  label: string;
}

export const WASTE_MILESTONES: WasteMilestone[] = [
  { id: 'coffee', threshold: 2_000, label: '메가커피 아메리카노 1잔 증발' },
  { id: 'haksik', threshold: 6_000, label: '학식 1끼 공중분해' },
  { id: 'gukbap', threshold: 10_000, label: '뜨끈한 국밥 1그릇 증발' },
  { id: 'chicken', threshold: 20_000, label: '치킨 1마리 통째로 소각' },
  { id: 'textbook', threshold: 50_000, label: '전공 원서 1권 값 증발' },
  { id: 'airpods', threshold: 200_000, label: '에어팟 1대 분량 등록금 소멸' },
  { id: 'retake_eq', threshold: 500_000, label: '월세 1달 치 등록금 증발' },
  { id: 'ipad', threshold: 1_000_000, label: '아이패드 1대 값 공중분해' },
];

export const CAMPUS_EVENTS: CampusEventDefinition[] = [
  {
    id: 'boss_sub',
    title: '알바 사장님의 긴급 대타 요청',
    situation:
      '사장님이 시급 1.5배 줄 테니 오늘 전공 핵심 수업 시간에 대타 뛰어달라고 간절히 부탁합니다.',
    choiceA: {
      id: 'accept',
      label: '대타 뛰고 현금 확보',
      summary: '알바비 +60,000원 · 결석 +1회 · 등록금 30,000원 증발',
      tone: 'risk',
    },
    choiceB: {
      id: 'decline',
      label: '거절하고 수업 사수',
      summary: '학점 +0.10 · 체력 -10',
      tone: 'safe',
    },
  },
  {
    id: 'day_drinking',
    title: '1교시 끝난 동기들의 낮술 유혹',
    situation:
      '날씨도 좋은데 오후 연강 째고 학교 앞 파전에 막걸리 한 잔 하러 가자고 동기들이 꼬십니다.',
    choiceA: {
      id: 'join',
      label: '분위기 못 참지, 따라간다',
      summary: '체력 +40 · 결석 +1회 · 등록금 25,000원 증발 · 밥약 지출 15,000원',
      tone: 'risk',
    },
    choiceB: {
      id: 'library',
      label: '단호히 거절하고 도서관 직행',
      summary: '체력 -15 · 학점 +0.10',
      tone: 'safe',
    },
  },
  {
    id: 'team_ghost',
    title: '조별과제 발표 전날 조원 잠수',
    situation:
      '내일 오전 발표인데 PPT와 자료 조사를 맡은 조원이 카톡 1이 안 사라집니다. 발표까지 10시간 남았습니다.',
    choiceA: {
      id: 'carry',
      label: '눈물로 밤새 혼자 캐리',
      summary: '체력 -45 · 학점 +0.20',
      tone: 'safe',
    },
    choiceB: {
      id: 'solo_part',
      label: '내 파트만 깔끔하게 제출',
      summary: '체력 -10 · 학점 +0.02',
      tone: 'risk',
    },
  },
  {
    id: 'pop_quiz',
    title: '전공 교수님의 기습 쪽지시험',
    situation:
      '강의실에 들어오자마자 교수님이 "다들 복습 잘했죠? 책 덮고 쪽지시험 봅시다"라고 선언했습니다.',
    choiceA: {
      id: 'skill',
      label: '평소 실력으로 정면 돌파',
      summary: '현재 GPA 3.50 이상이면 +0.15 / 미만이면 -0.15',
      tone: 'safe',
    },
    choiceB: {
      id: 'pray',
      label: '연필 굴려 찍고 기도하기',
      summary: '50% 확률로 학점 +0.10 / 실패 시 -0.15',
      tone: 'risk',
    },
  },
];

export function getHourlyTuition(config: SimulationConfig): number {
  const totalHours = config.weeklyHours * config.semesterWeeks;
  if (totalHours <= 0 || config.tuition <= 0) return 0;
  return config.tuition / totalHours;
}

export function isExamWeek(weekProgress: number): {
  active: boolean;
  label: string;
} {
  // Week 7~8 (weekProgress in [6, 8)) is Midterm, Week 14~15 (weekProgress in [13, 15]) is Final
  if (weekProgress >= 6 && weekProgress < 8) {
    return { active: true, label: '중간고사 기간 (7~8주차)' };
  }
  if (weekProgress >= 13 && weekProgress <= 15) {
    return { active: true, label: '기말고사 기간 (14~15주차)' };
  }
  return { active: false, label: '' };
}

export interface ScholarshipStatus {
  tier: 0 | 1 | 2 | 3;
  name: string;
  amount: number;
  nextThreshold: number | null;
  nextName: string | null;
  nextAmount: number | null;
}

export function evaluateScholarship(gpa: number, tuition: number): ScholarshipStatus {
  const nationalAmt = Math.min(1_000_000, tuition);
  const halfAmt = Math.round(tuition * 0.5);
  const fullAmt = tuition;

  if (gpa >= 4.25) {
    return {
      tier: 3,
      name: '수석 전액 장학금',
      amount: fullAmt,
      nextThreshold: null,
      nextName: null,
      nextAmount: null,
    };
  }
  if (gpa >= 3.8) {
    return {
      tier: 2,
      name: '성적우수 반액 장학금',
      amount: halfAmt,
      nextThreshold: 4.25,
      nextName: '수석 전액 장학금',
      nextAmount: fullAmt,
    };
  }
  if (gpa >= 2.5) {
    return {
      tier: 1,
      name: '국가장학금 수혜 유지',
      amount: nationalAmt,
      nextThreshold: 3.8,
      nextName: '성적우수 반액 장학금',
      nextAmount: halfAmt,
    };
  }
  return {
    tier: 0,
    name: '장학금 탈락',
    amount: 0,
    nextThreshold: 2.5,
    nextName: '국가장학금 수혜 유지',
    nextAmount: nationalAmt,
  };
}

export function evaluateRoastTitle(params: {
  albaIncome: number;
  scholarshipAmount: number;
  halfScholarship: number;
  netPnL: number;
  finalGpa: number;
  wastedTuition: number;
  retakePenalty: number;
  finalAbsences: number;
  cutClassCount: number;
  distractWeeks: number;
  examGpaGain: number;
}): { title: string; reason: string } {
  const {
    albaIncome,
    scholarshipAmount,
    halfScholarship,
    netPnL,
    finalGpa,
    wastedTuition,
    retakePenalty,
    finalAbsences,
    cutClassCount,
    distractWeeks,
    examGpaGain,
  } = params;

  if (albaIncome >= 100_000 && scholarshipAmount >= halfScholarship && netPnL > 0) {
    return {
      title: '탈인간급 N잡 수석 (체력 어디서 났음?)',
      reason: '알바 소득과 성적 장학금을 동시에 거머쥔 캠퍼스 최상위 포식자입니다.',
    };
  }
  if (netPnL > 0 && finalGpa >= 4.25) {
    return {
      title: '캠퍼스 워렌 버핏 (학교에서 돈 받고 다니는 중)',
      reason: '전액 장학금과 치밀한 기회비용 방어로 등록금 수익률을 극대화했습니다.',
    };
  }
  if (
    (cutClassCount >= 1 || distractWeeks >= 1.2) &&
    examGpaGain >= 0.35 &&
    scholarshipAmount >= halfScholarship
  ) {
    return {
      title: '시험기간 한정 아인슈타인',
      reason: '평소엔 출튀와 딴짓을 즐겼지만 시험기간 2배 버프로 장학금을 극적 역전했습니다.',
    };
  }
  if (finalAbsences > MAX_SAFE_ABSENCES && netPnL < 0) {
    return {
      title: '계절학기 VIP 단골손님',
      reason: '결석 4회 초과로 재수강 위약금까지 떠안으며 학기와 지갑이 함께 무너졌습니다.',
    };
  }
  if (albaIncome > 0 && wastedTuition + retakePenalty > albaIncome) {
    return {
      title: '배보다 배꼽이 큰 적자 알바생',
      reason: '수업을 째고 번 알바비보다 날려버린 등록금과 위약금이 훨씬 더 컸습니다.',
    };
  }
  return {
    title: '무난한 K-대학생 생존자',
    reason: '큰 사고 없이 학기와 지갑 사이에서 나름의 균형을 맞춰 한 학기를 완주했습니다.',
  };
}

export function computeWhatIfAllIn(params: {
  config: SimulationConfig;
  actualNetPnL: number;
  albaWeeks: number;
  distractWeeks: number;
  livingExpense: number;
}): {
  whatIfScholarship: number;
  whatIfPnL: number;
  diff: number;
} {
  const { config, actualNetPnL, albaWeeks, distractWeeks, livingExpense } = params;
  // If the student had invested all alba + distraction time into focused studying,
  // estimate realistic achievable scholarship tier (full tuition if heavy effort, else half tuition).
  const redirectedWeeks = albaWeeks + distractWeeks;
  const fullAmt = config.tuition;
  const halfAmt = Math.round(config.tuition * 0.5);

  const whatIfScholarship =
    redirectedWeeks >= 3.5 || config.initialGpa >= 3.0 ? fullAmt : halfAmt;

  // Minimal coffee spend to sustain study, zero wasted tuition, zero retake penalty
  const minimalExpense = Math.min(livingExpense, 12_000);
  const whatIfPnL = whatIfScholarship - minimalExpense;
  const diff = actualNetPnL - whatIfPnL;

  return {
    whatIfScholarship,
    whatIfPnL,
    diff,
  };
}

export function formatSignedWon(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded).toLocaleString('ko-KR');
  if (rounded > 0) return `+${abs}원`;
  if (rounded < 0) return `-${abs}원`;
  return '0원';
}

export function formatWon(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}
