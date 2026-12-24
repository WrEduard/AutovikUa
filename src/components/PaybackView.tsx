import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useActiveVehicle, useAppStore } from '../store/useAppStore';
import {
  computePaybackData,
  formatKm,
  formatNum,
  formatUAH,
  parseDecimalInput,
} from '../utils/calculations';
import { ContextToolbar } from './ContextToolbar';

export function PaybackView() {
  const data = useAppStore((s) => s.data);
  const activeVehicle = useActiveVehicle();
  const updateVehicle = useAppStore((s) => s.updateVehicle);
  const theme = useAppStore((s) => s.theme);

  const payback = useMemo(
    () => computePaybackData(activeVehicle, data.refuels, data.services),
    [activeVehicle, data.refuels, data.services]
  );

  const breakdownData = [
    {
      name: 'Бензин А-95',
      fuel: Number(payback.petrol.costPer100Fuel.toFixed(0)),
      warmup: 0,
      service: 0,
    },
    {
      name: 'Газ LPG',
      fuel: Number(payback.lpg.costPer100Fuel.toFixed(0)),
      warmup: Number(payback.lpg.costPer100Warmup.toFixed(0)),
      service: Number(payback.lpg.costPer100Service.toFixed(0)),
    },
  ];

  const isRepaid = payback.progressPct >= 100;
  const gridStroke = theme === 'dark' ? '#1E2E42' : '#E2E8F0';
  const tickFill = theme === 'dark' ? '#94A3B8' : '#64748B';

  const handleVehicleNumber = (
    field:
      | 'lpgInstallCost'
      | 'lpgRegistrationCost'
      | 'monthlyKm'
      | 'lpgInstallOdometer'
      | 'lpgWarmupPetrolPer100',
    raw: string
  ) => {
    const val = parseDecimalInput(raw);
    if (val !== null && val >= 0) {
      updateVehicle(activeVehicle.id, { [field]: val });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-28 lg:pb-12">
      <ContextToolbar />

      <div className="mb-5">
        <h1 className="font-display text-2xl font-bold text-light-on-background dark:text-dark-on-background">
          Окупність ГБО
        </h1>
        <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
          Розрахунок точки беззбитковості з урахуванням фактичної витрати, прогріву бензином та ТО ГБО.
        </p>
      </div>

      {/* Hero Payback Card */}
      <section className="bg-light-inverse-surface dark:bg-dark-surface-container-high text-light-inverse-on-surface dark:text-dark-on-surface rounded-2xl p-5 sm:p-6 shadow-md border border-white/10 dark:border-dark-outline-variant mb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-4">
          <div>
            <div className="text-xs font-semibold opacity-75">
              {isRepaid ? 'Обладнання повністю окупилося' : 'Прогрес окупності встановлення'}
            </div>
            <div className="font-display text-3xl sm:text-4xl font-bold tabular-nums mt-1 text-dark-primary">
              {payback.progressPct.toFixed(0)}%
            </div>
            <div className="text-xs opacity-80 mt-1 tabular-nums">
              Проїхано на газі: {formatKm(payback.drivenOnLpgKm)} · Заощаджено: {formatUAH(payback.savedSoFar, 0)}
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-xs opacity-75">
              {isRepaid ? 'Чистий плюс понад інвестиції' : 'Залишилось до окупності'}
            </div>
            <div className="font-headline text-2xl font-bold tabular-nums mt-0.5">
              {isRepaid
                ? `+${formatUAH(payback.savedSoFar - payback.totalInvestment, 0)}`
                : formatUAH(payback.remainingToBreakEven, 0)}
            </div>
            <div className="text-xs opacity-80 mt-0.5 tabular-nums">
              Інвестиції: {formatUAH(payback.totalInvestment, 0)}
            </div>
          </div>
        </div>

        <div className="w-full h-3 rounded-full bg-white/15 dark:bg-dark-surface-container overflow-hidden">
          <div
            className="h-full rounded-full bg-dark-primary transition-all duration-300"
            style={{ width: `${payback.progressPct}%` }}
          />
        </div>
      </section>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Точка окупності
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-1">
            {payback.breakEvenKm ? formatKm(payback.breakEvenKm) : 'Не окупається'}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            {payback.breakEvenMonths
              ? `~${formatNum(payback.breakEvenMonths, 1)} міс. при вашому пробігу`
              : 'Перевірте тарифи'}
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Чиста економія / км
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-primary dark:text-dark-primary mt-1">
            {formatNum(payback.netSavingsPerKm, 2)} ₴
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            з прогрівом і ТО ГБО
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Економія за місяць
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-1">
            {formatUAH(payback.savingsPerMonth, 0)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            при {formatKm(activeVehicle.monthlyKm)} / міс.
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4">
          <div className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Економія за рік
          </div>
          <div className="font-headline text-xl font-bold tabular-nums text-light-primary dark:text-dark-primary mt-1">
            {formatUAH(payback.savingsPerYear, 0)}
          </div>
          <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
            при {formatKm(activeVehicle.monthlyKm * 12)} / рік
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
        <section className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-5">
          <h2 className="font-headline text-base font-bold text-light-on-surface dark:text-dark-on-surface">
            Крива сукупних витрат
          </h2>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 mb-4">
            Перетин ліній показує дистанцію, після якої газ стає дешевшим за бензин з урахуванням монтажу.
          </p>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={payback.chartPoints} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="petrolGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="lpgGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16A34A" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="kmLabel" tick={{ fill: tickFill, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: tickFill, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}к`}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatUAH(Number(value ?? 0), 0),
                    name === 'petrolCost' ? 'Бензин А-95' : 'Газ LPG + монтаж + ТО',
                  ]}
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#172436' : '#FFFFFF',
                    borderColor: theme === 'dark' ? '#293B52' : '#CBD5E1',
                    borderRadius: '10px',
                    color: theme === 'dark' ? '#F1F5F9' : '#0F172A',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  formatter={(v) =>
                    v === 'petrolCost' ? 'Бензин А-95' : 'Газ LPG + монтаж + ТО'
                  }
                  wrapperStyle={{ fontSize: '12px' }}
                />
                <Area
                  type="monotone"
                  dataKey="petrolCost"
                  stroke={theme === 'dark' ? '#38BDF8' : '#0284C7'}
                  strokeWidth={2.5}
                  fill="url(#petrolGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="lpgTotalCost"
                  stroke={theme === 'dark' ? '#4ADE80' : '#16A34A'}
                  strokeWidth={2.5}
                  fill="url(#lpgGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-5">
          <h2 className="font-headline text-base font-bold text-light-on-surface dark:text-dark-on-surface">
            Структура витрат на 100 км
          </h2>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 mb-4">
            Пальне, бензин на прогрів та сервісна надбавка ГБО.
          </p>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={breakdownData} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: tickFill, fontSize: 12, fontWeight: 600 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickFill, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value, name) => [
                    formatUAH(Number(value ?? 0), 0),
                    name === 'fuel'
                      ? 'Пальне'
                      : name === 'warmup'
                        ? 'Прогрів бензином'
                        : 'ТО ГБО',
                  ]}
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#172436' : '#FFFFFF',
                    borderColor: theme === 'dark' ? '#293B52' : '#CBD5E1',
                    borderRadius: '10px',
                    color: theme === 'dark' ? '#F1F5F9' : '#0F172A',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  formatter={(v) =>
                    v === 'fuel' ? 'Пальне' : v === 'warmup' ? 'Прогрів' : 'ТО ГБО'
                  }
                  wrapperStyle={{ fontSize: '12px' }}
                />
                <Bar dataKey="fuel" stackId="a" fill={theme === 'dark' ? '#4ADE80' : '#16A34A'} radius={[0, 0, 0, 0]} maxBarSize={68} />
                <Bar dataKey="warmup" stackId="a" fill={theme === 'dark' ? '#FBBF24' : '#D97706'} maxBarSize={68} />
                <Bar dataKey="service" stackId="a" fill={theme === 'dark' ? '#38BDF8' : '#0284C7'} radius={[8, 8, 0, 0]} maxBarSize={68} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Editable Payback Assumptions */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-5">
        <h2 className="font-headline text-base font-bold text-light-on-surface dark:text-dark-on-surface mb-3">
          Параметри встановлення ({activeVehicle.name})
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Вартість ГБО (₴)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={activeVehicle.lpgInstallCost}
              onChange={(e) => handleVehicleNumber('lpgInstallCost', e.target.value)}
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/50"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Реєстрація / ТСЦ (₴)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={activeVehicle.lpgRegistrationCost}
              onChange={(e) => handleVehicleNumber('lpgRegistrationCost', e.target.value)}
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/50"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Одометр при монтажі
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={activeVehicle.lpgInstallOdometer}
              onChange={(e) => handleVehicleNumber('lpgInstallOdometer', e.target.value)}
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/50"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Пробіг / місяць (км)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={activeVehicle.monthlyKm}
              onChange={(e) => handleVehicleNumber('monthlyKm', e.target.value)}
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/50"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Прогрів А-95 (л/100)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={activeVehicle.lpgWarmupPetrolPer100}
              onChange={(e) => handleVehicleNumber('lpgWarmupPetrolPer100', e.target.value)}
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/50"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
