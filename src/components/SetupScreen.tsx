import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  Briefcase,
  ChevronRight,
  GraduationCap,
  Lock,
  Play,
  RotateCcw,
  TrendingUp,
  Trophy,
  Unlock,
} from 'lucide-react';
import {
  formatSignedWon,
  formatWon,
  FRESHMAN_START_GPA,
  getHourlyTuition,
  getPresetTuitionAmount,
  HallOfFameRecord,
  JOB_DEFINITIONS,
  JobId,
  MIN_ENROLLED_GPA,
  SimulationConfig,
  TUITION_PRESETS,
  TuitionPreset,
} from '../types';
import { formatDateTimeKorean } from '../utils/storage';

interface SetupScreenProps {
  config: SimulationConfig;
  hallOfFame: HallOfFameRecord[];
  onConfigChange: (next: SimulationConfig) => void;
  onStartGame: (validConfig: SimulationConfig) => void;
  onOpenPastAnalytics: (recordId?: string) => void;
  onClearHallOfFame: () => void;
}

export function SetupScreen({
  config,
  hallOfFame,
  onConfigChange,
  onStartGame,
  onOpenPastAnalytics,
  onClearHallOfFame,
}: SetupScreenProps) {
  const [tuitionText, setTuitionText] = useState<string>(
    config.tuition.toLocaleString('ko-KR')
  );
  const [hoursText, setHoursText] = useState<string>(String(config.weeklyHours));
  const [gpaText, setGpaText] = useState<string>(config.initialGpa.toFixed(2));
  const [confirmResetHof, setConfirmResetHof] = useState<boolean>(false);

  // Keep input text synced when tuition or weekly hours are edited from Tab 2 (StatisticsLab)
  useEffect(() => {
    setTuitionText(config.tuition.toLocaleString('ko-KR'));
  }, [config.tuition]);

  useEffect(() => {
    setHoursText(String(config.weeklyHours));
  }, [config.weeklyHours]);

  useEffect(() => {
    if (config.isFreshman) {
      setGpaText(FRESHMAN_START_GPA.toFixed(2));
    }
  }, [config.isFreshman]);

  const validation = useMemo(() => {
    const tVal = Number(tuitionText.replace(/,/g, '').trim());
    const hVal = Number(hoursText.trim());
    const gVal = config.isFreshman ? FRESHMAN_START_GPA : Number(gpaText.trim());
    const errors: { tuition?: string; weeklyHours?: string; initialGpa?: string } = {};

    if (!tuitionText.trim() || Number.isNaN(tVal) || tVal <= 0) {
      errors.tuition = '0원보다 큰 등록금을 입력해 주세요.';
    } else if (tVal > 50_000_000) {
      errors.tuition = '5,000만 원 이하로 입력해 주세요.';
    }

    if (!hoursText.trim() || Number.isNaN(hVal) || hVal <= 0) {
      errors.weeklyHours = '1시간 이상의 주당 수업 시수를 입력해 주세요.';
    } else if (hVal > 60) {
      errors.weeklyHours = '주당 60시간 이하로 입력해 주세요.';
    }

    if (
      !config.isFreshman &&
      (gpaText.trim() === '' || Number.isNaN(gVal) || gVal < MIN_ENROLLED_GPA || gVal > 4.5)
    ) {
      errors.initialGpa = `재학생 최소 학점 기준(${MIN_ENROLLED_GPA.toFixed(
        2
      )}) ~ 4.50 사이로 입력해 주세요.`;
    }

    const isValid = !errors.tuition && !errors.weeklyHours && !errors.initialGpa;
    const safeGpa = config.isFreshman
      ? FRESHMAN_START_GPA
      : !Number.isNaN(gVal) && gVal >= MIN_ENROLLED_GPA && gVal <= 4.5
      ? gVal
      : Math.max(MIN_ENROLLED_GPA, config.initialGpa);

    const validConfig: SimulationConfig = {
      ...config,
      tuition: tVal > 0 ? tVal : config.tuition,
      weeklyHours: hVal > 0 ? hVal : config.weeklyHours,
      initialGpa: safeGpa,
      // Ensure locked tutoring isn't selected if initialGpa < 3.5
      selectedJobId:
        config.selectedJobId === 'tutoring' && safeGpa < 3.5
          ? 'convenience'
          : config.selectedJobId,
    };

    return { errors, isValid, validConfig };
  }, [tuitionText, hoursText, gpaText, config]);

  const hourlyTuition = useMemo(
    () => getHourlyTuition(validation.validConfig),
    [validation.validConfig]
  );

  const selectedJob = validation.validConfig.selectedJobId
    ? JOB_DEFINITIONS.find((j) => j.id === validation.validConfig.selectedJobId) ?? null
    : null;
  const selectedWage = selectedJob ? validation.validConfig.customWages[selectedJob.id] : null;
  const hourlyDiff = selectedWage !== null ? Math.round(selectedWage - hourlyTuition) : 0;

  const bestPnLRecord = useMemo(() => {
    if (hallOfFame.length === 0) return null;
    return [...hallOfFame].sort((a, b) => b.netPnL - a.netPnL)[0];
  }, [hallOfFame]);

  const bestGpaRecord = useMemo(() => {
    if (hallOfFame.length === 0) return null;
    return [...hallOfFame].sort((a, b) => b.finalGpa - a.finalGpa)[0];
  }, [hallOfFame]);

  const handleTuitionChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) {
      setTuitionText('');
      return;
    }
    const num = Number(digits);
    setTuitionText(num.toLocaleString('ko-KR'));
    if (num > 0) {
      onConfigChange({ ...config, tuition: num });
    }
  };

  const handleHoursChange = (raw: string) => {
    const clean = raw.replace(/[^0-9.]/g, '');
    setHoursText(clean);
    const num = Number(clean);
    if (num > 0 && num <= 60) {
      onConfigChange({ ...config, weeklyHours: num });
    }
  };

  const handleGpaChange = (raw: string) => {
    if (config.isFreshman) return;
    const clean = raw.replace(/[^0-9.]/g, '');
    setGpaText(clean);
    const num = Number(clean);
    if (!Number.isNaN(num) && num >= MIN_ENROLLED_GPA && num <= 4.5) {
      const nextJob =
        config.selectedJobId === 'tutoring' && num < 3.5 ? 'convenience' : config.selectedJobId;
      onConfigChange({ ...config, initialGpa: num, selectedJobId: nextJob });
    }
  };

  const handleFreshmanToggle = (nextFreshman: boolean) => {
    if (config.isFreshman === nextFreshman) return;

    const nextGpa = nextFreshman
      ? FRESHMAN_START_GPA
      : Math.max(MIN_ENROLLED_GPA, config.initialGpa);

    setGpaText(nextGpa.toFixed(2));

    const nextJob =
      config.selectedJobId === 'tutoring' && nextGpa < 3.5 ? 'convenience' : config.selectedJobId;

    onConfigChange({
      ...config,
      isFreshman: nextFreshman,
      initialGpa: nextGpa,
      selectedJobId: nextJob,
    });
  };

  const handlePresetClick = (preset: TuitionPreset) => {
    const amount = getPresetTuitionAmount(preset, config.isFreshman);
    setTuitionText(amount.toLocaleString('ko-KR'));
    onConfigChange({ ...config, tuition: amount });
  };

  const handleWageEdit = (jobId: JobId, raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    const num = Math.min(200_000, Math.max(0, Number(digits || '0')));
    onConfigChange({
      ...config,
      customWages: {
        ...config.customWages,
        [jobId]: num,
      },
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.isValid) return;
    onStartGame(validation.validConfig);
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
      {/* Hero Headline */}
      <div className="mb-7 max-w-3xl">
        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-[1.2] text-balance">
          캠퍼스 P&amp;L: <span className="text-red-400">등록금</span> vs{' '}
          <span className="text-amber-400">알바</span> vs{' '}
          <span className="text-emerald-400">장학금</span>
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-slate-400 leading-relaxed">
          개강(1주차)부터 종강(15주차)까지 실시간으로 행동 모드를 전환하며, 수업 집중·장학금 방어와
          알바 현금 흐름 사이의 진짜 순손익(Net P&amp;L)을 겨루는 기회비용 시뮬레이터입니다.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Setup Form & Job Selector */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-8 bg-[#111622] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-6"
        >
          {/* Step 1: Tuition & Semester Inputs */}
          <section aria-labelledby="setup-tuition-heading">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-3.5">
              <h2 id="setup-tuition-heading" className="text-base font-semibold text-white">
                01. 학기 등록금 및 초기 조건
              </h2>
              <span className="text-xs text-slate-400 font-numeric">
                총 {validation.validConfig.weeklyHours * validation.validConfig.semesterWeeks}시간 →{' '}
                <strong className="text-white">시간당 {formatWon(hourlyTuition)}</strong> · 분당{' '}
                {formatWon(hourlyTuition / 60)} · 초당 {(hourlyTuition / 3600).toFixed(2)}원
              </span>
            </div>

            {/* Tuition Presets (공학계열 옆에 동양미래대학교 반도체전자공학과 배치) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
              {TUITION_PRESETS.map((preset) => {
                const targetAmount = getPresetTuitionAmount(preset, config.isFreshman);
                const active =
                  validation.validConfig.tuition === targetAmount ||
                  (preset.freshmanAmount !== undefined &&
                    (validation.validConfig.tuition === preset.amount ||
                      validation.validConfig.tuition === preset.freshmanAmount));
                const isDongyang = preset.id === 'dongyang-semi';
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetClick(preset)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors flex items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/60'
                        : isDongyang
                        ? 'bg-[#171E2E] text-cyan-200 border border-cyan-500/40 hover:border-cyan-400 hover:text-white'
                        : 'bg-[#171E2E] text-slate-300 border border-slate-800 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    <span className="truncate text-left font-semibold">{preset.label}</span>
                    {isDongyang && (
                      <span className="text-[11px] font-numeric text-cyan-300/90 whitespace-nowrap shrink-0">
                        375만
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* 2x2 balanced input grid: Tuition, Freshman/Enrolled Slot, Weekly Hours, Starting GPA */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="setup-tuition"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  한 학기 등록금
                </label>
                <div className="relative">
                  <input
                    id="setup-tuition"
                    type="text"
                    inputMode="numeric"
                    value={tuitionText}
                    onChange={(e) => handleTuitionChange(e.target.value)}
                    className={`w-full min-h-[44px] bg-[#090C12] border rounded-xl pl-3.5 pr-9 py-2.5 text-sm sm:text-base font-semibold font-numeric text-white focus:outline-none focus:ring-2 ${
                      validation.errors.tuition
                        ? 'border-red-500 focus:ring-red-500/30'
                        : 'border-slate-800 focus:border-emerald-400 focus:ring-emerald-400/20'
                    }`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    원
                  </span>
                </div>
                {validation.errors.tuition && (
                  <p className="mt-1 text-[11px] text-red-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{validation.errors.tuition}</span>
                  </p>
                )}
              </div>

              {/* Freshman / Enrolled Student Slot */}
              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  학적 구분 (신입생 / 재학생)
                </span>
                <div
                  role="group"
                  aria-label="학적 구분 선택"
                  className="grid grid-cols-2 gap-1.5 p-1 min-h-[44px] bg-[#090C12] border border-slate-800 rounded-xl"
                >
                  <button
                    type="button"
                    aria-pressed={!config.isFreshman}
                    onClick={() => handleFreshmanToggle(false)}
                    className={`rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      !config.isFreshman
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/60'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    재학생
                  </button>
                  <button
                    type="button"
                    aria-pressed={config.isFreshman}
                    onClick={() => handleFreshmanToggle(true)}
                    className={`rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      config.isFreshman
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/70'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                    <span>신입생</span>
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {config.isFreshman
                    ? `신입생 모드: 직전 학기 성적 없음 · 시작 학점 ${FRESHMAN_START_GPA.toFixed(
                        2
                      )} 자동 적용`
                    : '재학생 모드: 직전 학기 학점을 직접 입력할 수 있습니다'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="setup-hours"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  주당 수업 시수
                </label>
                <div className="relative">
                  <input
                    id="setup-hours"
                    type="text"
                    inputMode="decimal"
                    value={hoursText}
                    onChange={(e) => handleHoursChange(e.target.value)}
                    className={`w-full min-h-[44px] bg-[#090C12] border rounded-xl pl-3.5 pr-11 py-2.5 text-sm sm:text-base font-semibold font-numeric text-white focus:outline-none focus:ring-2 ${
                      validation.errors.weeklyHours
                        ? 'border-red-500 focus:ring-red-500/30'
                        : 'border-slate-800 focus:border-emerald-400 focus:ring-emerald-400/20'
                    }`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    시간
                  </span>
                </div>
                {validation.errors.weeklyHours && (
                  <p className="mt-1 text-[11px] text-red-400">{validation.errors.weeklyHours}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="setup-gpa" className="text-xs font-medium text-slate-300">
                    시작 학점 (GPA)
                  </label>
                  <span className="text-[11px] font-numeric text-slate-400">
                    최소 하한 {MIN_ENROLLED_GPA.toFixed(2)}
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="setup-gpa"
                    type="text"
                    inputMode="decimal"
                    disabled={config.isFreshman}
                    value={config.isFreshman ? FRESHMAN_START_GPA.toFixed(2) : gpaText}
                    onChange={(e) => handleGpaChange(e.target.value)}
                    className={`w-full min-h-[44px] bg-[#090C12] border rounded-xl pl-3.5 pr-14 py-2.5 text-sm sm:text-base font-semibold font-numeric focus:outline-none focus:ring-2 ${
                      config.isFreshman
                        ? 'border-cyan-500/40 text-cyan-200 opacity-85 cursor-not-allowed'
                        : validation.errors.initialGpa
                        ? 'border-red-500 text-white focus:ring-red-500/30'
                        : 'border-slate-800 text-white focus:border-emerald-400 focus:ring-emerald-400/20'
                    }`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 font-numeric">
                    {config.isFreshman ? '신입생' : '/ 4.5'}
                  </span>
                </div>
                {validation.errors.initialGpa ? (
                  <p className="mt-1 text-[11px] text-red-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{validation.errors.initialGpa}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-400">
                    전국 대학 재학생 학사경고 평균 기준({MIN_ENROLLED_GPA.toFixed(2)}) 미만으로 하락하지 않음
                  </p>
                )}
              </div>
            </div>
          </section>

          <hr className="border-slate-800/80" />

          {/* Step 2: Part-Time Job Selection & Editable Hourly Wages */}
          <section aria-labelledby="setup-jobs-heading">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3.5">
              <div>
                <h2 id="setup-jobs-heading" className="text-base font-semibold text-white">
                  02. 알바 유형 선택 및 시급 설정
                </h2>
                <span className="text-xs text-slate-400">
                  다시 클릭하거나 해제 버튼으로 알바 없이 시작할 수 있습니다
                </span>
              </div>

              <button
                type="button"
                onClick={() => onConfigChange({ ...config, selectedJobId: null })}
                aria-pressed={validation.validConfig.selectedJobId === null}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  validation.validConfig.selectedJobId === null
                    ? 'bg-emerald-500/15 border-emerald-500/70 text-emerald-300'
                    : 'bg-[#171E2E] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                알바 안 함 (선택 해제)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {JOB_DEFINITIONS.map((job) => {
                const isLocked =
                  job.minGpaRequired !== undefined &&
                  validation.validConfig.initialGpa < job.minGpaRequired;
                const isSelected = validation.validConfig.selectedJobId === job.id;
                const wage = config.customWages[job.id];
                const diff = Math.round(wage - hourlyTuition);

                return (
                  <div
                    key={job.id}
                    className={`rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-3 ${
                      isLocked
                        ? 'bg-[#0C1018] border-slate-800/70 opacity-75'
                        : isSelected
                        ? 'bg-amber-500/10 border-amber-500/70'
                        : 'bg-[#161C2B] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isLocked}
                      aria-pressed={isSelected}
                      onClick={() =>
                        onConfigChange({
                          ...config,
                          selectedJobId: isSelected ? null : job.id,
                        })
                      }
                      className="text-left w-full focus-visible:outline-2 focus-visible:outline-amber-400 rounded-md disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                          {isLocked ? (
                            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          ) : job.minGpaRequired ? (
                            <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Briefcase className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span>{job.name}</span>
                        </span>
                        <span
                          className={`text-[11px] font-numeric font-semibold ${
                            diff >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          수업대비 {formatSignedWon(diff)}/h
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{job.staminaLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className={isLocked ? 'text-amber-400 font-medium' : ''}>
                          {job.riskLabel}
                        </span>
                      </div>
                    </button>

                    {/* Editable Hourly Wage Input */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                      <label
                        htmlFor={`wage-${job.id}`}
                        className="text-[11px] text-slate-400 whitespace-nowrap"
                      >
                        시급 설정
                      </label>
                      <div className="relative w-32">
                        <input
                          id={`wage-${job.id}`}
                          type="text"
                          inputMode="numeric"
                          value={wage.toLocaleString('ko-KR')}
                          onChange={(e) => handleWageEdit(job.id, e.target.value)}
                          className="w-full bg-[#090C12] border border-slate-700/80 rounded-lg pl-2.5 pr-7 py-1 text-right text-xs font-numeric font-semibold text-amber-300 focus:outline-none focus:border-amber-400"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-500">
                          원
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Pre-Check Efficiency Banner */}
            <div
              className={`mt-4 rounded-xl border px-4 py-3 flex items-center gap-2.5 text-xs ${
                !selectedJob || selectedWage === null
                  ? 'bg-emerald-950/25 border-emerald-500/40 text-emerald-100'
                  : hourlyDiff < 0
                  ? 'bg-red-950/30 border-red-500/40 text-red-200'
                  : 'bg-amber-950/25 border-amber-500/40 text-amber-200'
              }`}
            >
              {!selectedJob || selectedWage === null ? (
                <Award className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : hourlyDiff < 0 ? (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              ) : (
                <TrendingUp className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>
                {!selectedJob || selectedWage === null
                  ? '알바 미선택 상태: 알바 없이 수업 집중·장학금 중심 전략으로 시작합니다. (학기 도중에도 언제든 알바 선택 및 해제 가능)'
                  : hourlyDiff < 0
                  ? `현재 선택(${selectedJob.name} ${formatWon(selectedWage)})으로 수업 째면 시간당 ${formatWon(
                      Math.abs(hourlyDiff)
                    )} 적자입니다. GPA 3.50을 찍어 전공 과외를 해금하거나 장학금을 노려보세요.`
                  : `현재 선택(${selectedJob.name} ${formatWon(
                      selectedWage
                    )})은 시간당 수업료(${formatWon(hourlyTuition)})보다 +${formatWon(
                      hourlyDiff
                    )} 단기 흑자입니다. 단, 결석 4회 초과 및 장학금 박탈에 주의하세요.`}
              </span>
            </div>
          </section>

          {/* Primary Start CTA */}
          <div className="pt-1">
            <button
              type="submit"
              disabled={!validation.isValid}
              className="w-full min-h-[54px] px-6 py-3.5 rounded-xl font-bold text-base text-slate-950 bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2.5 shadow-lg shadow-emerald-950/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>1주차 개강하기 — 실시간 트레이딩 시작</span>
            </button>
          </div>
        </form>

        {/* Right 4 Columns: Scholarship Rules Summary + Hall of Fame (localStorage) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Quick Rules Card */}
          <section className="bg-[#111622] border border-slate-800/90 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Award className="w-4 h-4 text-emerald-400" />
              <span>장학금 티어 및 리스크 규칙</span>
            </div>
            <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
              <div className="flex justify-between font-numeric">
                <span className="text-slate-400 font-sans">GPA 2.50 이상 · 국가장학금</span>
                <span className="text-emerald-400 font-semibold">
                  +{formatWon(Math.min(1_000_000, validation.validConfig.tuition))}
                </span>
              </div>
              <div className="flex justify-between font-numeric">
                <span className="text-slate-400 font-sans">GPA 3.80 이상 · 성적우수 반액</span>
                <span className="text-emerald-400 font-semibold">
                  +{formatWon(Math.round(validation.validConfig.tuition * 0.5))}
                </span>
              </div>
              <div className="flex justify-between font-numeric">
                <span className="text-slate-400 font-sans">GPA 4.25 이상 · 수석 전액</span>
                <span className="text-emerald-300 font-bold">
                  +{formatWon(validation.validConfig.tuition)}
                </span>
              </div>
              <hr className="border-slate-800 my-2" />
              <p className="text-[11px] text-slate-400">
                7~8주(중간) · 14~15주(기말)는 학점 변동 <strong className="text-red-400">2배</strong>,
                결석 4회 초과 시 재수강 위약금 <strong className="text-red-400">-300,000원</strong>,
                체력 0% 도달 시 3초간 번아웃 강제 기절이 발동됩니다.
              </p>
            </div>
          </section>

          {/* Hall of Fame */}
          <section
            aria-labelledby="hof-heading"
            className="bg-[#111622] border border-slate-800/90 rounded-2xl p-5"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <h2 id="hof-heading" className="text-sm font-semibold text-white">
                  명예의 전당 (역대 최고 기록)
                </h2>
              </div>

              {hallOfFame.length > 0 && !confirmResetHof && (
                <button
                  type="button"
                  onClick={() => setConfirmResetHof(true)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-red-400 transition-colors py-1 px-1.5"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>초기화</span>
                </button>
              )}

              {confirmResetHof && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearHallOfFame();
                      setConfirmResetHof(false);
                    }}
                    className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded-md"
                  >
                    삭제
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetHof(false)}
                    className="px-1.5 py-1 text-[11px] text-slate-400 hover:text-white"
                  >
                    취소
                  </button>
                </div>
              )}
            </div>

            {hallOfFame.length === 0 ? (
              <div className="py-7 text-center text-xs text-slate-500">
                아직 완료된 학기 기록이 없습니다.
                <br />첫 학기를 완주해 최고 순손익과 학점을 기록해 보세요.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5 pb-4 mb-3.5 border-b border-slate-800">
                  <div className="bg-[#090C12] border border-slate-800/80 rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">역대 최고 순손익</div>
                    <div
                      className={`mt-1 text-base font-bold font-numeric ${
                        (bestPnLRecord?.netPnL ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {bestPnLRecord ? formatSignedWon(bestPnLRecord.netPnL) : '0원'}
                    </div>
                  </div>
                  <div className="bg-[#090C12] border border-slate-800/80 rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">역대 최고 학점</div>
                    <div className="mt-1 text-base font-bold font-numeric text-amber-400">
                      GPA {bestGpaRecord ? bestGpaRecord.finalGpa.toFixed(2) : '0.00'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                  {hallOfFame.slice(0, 8).map((rec, idx) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onOpenPastAnalytics(rec.id)}
                      className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0C1018] border border-slate-800/70 hover:border-cyan-500/60 hover:bg-[#131A29] transition-colors group focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-200 group-hover:text-white truncate">
                          {idx + 1}. {rec.title}
                        </div>
                        <div className="text-[11px] text-slate-500 font-numeric mt-0.5">
                          GPA {rec.finalGpa.toFixed(2)} · {formatDateTimeKorean(rec.timestamp)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-bold font-numeric ${
                            rec.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatSignedWon(rec.netPnL)}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-cyan-300 transition-colors" />
                      </div>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenPastAnalytics(hallOfFame[0]?.id)}
                  className="mt-3.5 w-full min-h-[40px] px-3 py-2 rounded-xl bg-cyan-500/12 hover:bg-cyan-500/20 border border-cyan-500/50 text-xs font-semibold text-cyan-200 transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>과거 기록 기회비용 통계·그래프 보기</span>
                </button>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
