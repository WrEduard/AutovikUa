import { useEffect, useState } from 'react';
import { Check, Fuel, Plus, Trash2 } from 'lucide-react';
import { useActiveStation, useAppStore } from '../../store/useAppStore';
import { StationPreset } from '../../types';
import { formatNum, parseDecimalInput } from '../../utils/calculations';
import { SheetModal } from './SheetModal';

const ACCENT_COLORS = [
  '#16A34A',
  '#1D4ED8',
  '#0284C7',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#059669',
  '#64748B',
];

export function StationSheet() {
  const data = useAppStore((s) => s.data);
  const activeStation = useActiveStation();
  const stationSheetOpen = useAppStore((s) => s.stationSheetOpen);
  const setStationSheetOpen = useAppStore((s) => s.setStationSheetOpen);
  const selectStation = useAppStore((s) => s.selectStation);
  const addStation = useAppStore((s) => s.addStation);
  const updateStation = useAppStore((s) => s.updateStation);
  const deleteStation = useAppStore((s) => s.deleteStation);

  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Local draft state for the active station editor: ZERO database requests until "Оновити" is clicked
  const [draftName, setDraftName] = useState(activeStation.name);
  const [draftNote, setDraftNote] = useState(activeStation.note);
  const [draftLpg, setDraftLpg] = useState(String(activeStation.instantDiscount.lpg));
  const [draftPetrol, setDraftPetrol] = useState(String(activeStation.instantDiscount.petrol));
  const [draftDiesel, setDraftDiesel] = useState(String(activeStation.instantDiscount.diesel));
  const [draftPct, setDraftPct] = useState(String(activeStation.percentDiscount));
  const [draftCashback, setDraftCashback] = useState(String(activeStation.cashbackPercent));
  const [draftLimit, setDraftLimit] = useState(String(activeStation.monthlyLimitLiters));

  useEffect(() => {
    setDraftName(activeStation.name);
    setDraftNote(activeStation.note);
    setDraftLpg(String(activeStation.instantDiscount.lpg));
    setDraftPetrol(String(activeStation.instantDiscount.petrol));
    setDraftDiesel(String(activeStation.instantDiscount.diesel));
    setDraftPct(String(activeStation.percentDiscount));
    setDraftCashback(String(activeStation.cashbackPercent));
    setDraftLimit(String(activeStation.monthlyLimitLiters));
  }, [activeStation, stationSheetOpen]);

  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [accentColor, setAccentColor] = useState(ACCENT_COLORS[1]);
  const [lpgDisc, setLpgDisc] = useState('0');
  const [petrolDisc, setPetrolDisc] = useState('0');
  const [dieselDisc, setDieselDisc] = useState('0');
  const [pctDisc, setPctDisc] = useState('0');
  const [cashback, setCashback] = useState('0');
  const [limitLiters, setLimitLiters] = useState('200');

  const resetCreateForm = () => {
    setName('');
    setNote('');
    setAccentColor(ACCENT_COLORS[1]);
    setLpgDisc('0');
    setPetrolDisc('0');
    setDieselDisc('0');
    setPctDisc('0');
    setCashback('0');
    setLimitLiters('200');
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const newStation: StationPreset = {
      id: `st-${Date.now()}`,
      name: trimmedName.slice(0, 80),
      accentColor,
      instantDiscount: {
        lpg: Math.max(0, parseDecimalInput(lpgDisc) ?? 0),
        petrol: Math.max(0, parseDecimalInput(petrolDisc) ?? 0),
        diesel: Math.max(0, parseDecimalInput(dieselDisc) ?? 0),
      },
      percentDiscount: Math.min(50, Math.max(0, parseDecimalInput(pctDisc) ?? 0)),
      cashbackPercent: Math.min(30, Math.max(0, parseDecimalInput(cashback) ?? 0)),
      monthlyLimitLiters: Math.max(0, Math.round(parseDecimalInput(limitLiters) ?? 200)),
      note: note.trim().slice(0, 300) || 'Власна АЗС',
    };

    addStation(newStation, true);
    resetCreateForm();
    setCreating(false);
  };

  const parseDraftNum = (raw: string, fallback: number, min = 0, max = Infinity): number => {
    if (raw.trim() === '') return 0;
    const parsed = parseDecimalInput(raw);
    if (parsed === null || !Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };

  const nextName = draftName.trim();
  const nextNote = draftNote.trim();
  const nextLpg = parseDraftNum(draftLpg, activeStation.instantDiscount.lpg, 0, 200);
  const nextPetrol = parseDraftNum(draftPetrol, activeStation.instantDiscount.petrol, 0, 200);
  const nextDiesel = parseDraftNum(draftDiesel, activeStation.instantDiscount.diesel, 0, 200);
  const nextPct = parseDraftNum(draftPct, activeStation.percentDiscount, 0, 50);
  const nextCashback = parseDraftNum(draftCashback, activeStation.cashbackPercent, 0, 30);
  const nextLimit = Math.round(parseDraftNum(draftLimit, activeStation.monthlyLimitLiters, 0, 10000));

  const hasChanges =
    nextName !== activeStation.name ||
    nextNote !== activeStation.note ||
    nextLpg !== activeStation.instantDiscount.lpg ||
    nextPetrol !== activeStation.instantDiscount.petrol ||
    nextDiesel !== activeStation.instantDiscount.diesel ||
    nextPct !== activeStation.percentDiscount ||
    nextCashback !== activeStation.cashbackPercent ||
    nextLimit !== activeStation.monthlyLimitLiters;

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextName || !hasChanges) return;

    updateStation(
      activeStation.id,
      {
        name: nextName.slice(0, 80),
        note: nextNote.slice(0, 300),
        instantDiscount: {
          lpg: nextLpg,
          petrol: nextPetrol,
          diesel: nextDiesel,
        },
        percentDiscount: nextPct,
        cashbackPercent: nextCashback,
        monthlyLimitLiters: nextLimit,
      },
      true
    );

    setDraftName(nextName.slice(0, 80));
    setDraftNote(nextNote.slice(0, 300));
    setDraftLpg(String(nextLpg));
    setDraftPetrol(String(nextPetrol));
    setDraftDiesel(String(nextDiesel));
    setDraftPct(String(nextPct));
    setDraftCashback(String(nextCashback));
    setDraftLimit(String(nextLimit));
    setStationSheetOpen(false);
  };

  return (
    <SheetModal
      open={stationSheetOpen}
      onClose={() => {
        setCreating(false);
        setConfirmDelete(false);
        setStationSheetOpen(false);
      }}
      title="АЗС та програма лояльності"
      subtitle="Зміни зберігаються в базу лише після натискання «Оновити»"
    >
      {!creating ? (
        <div className="flex flex-col gap-3">
          {data.stations.map((st) => {
            const active = st.id === activeStation.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  selectStation(st.id, true);
                }}
                className={`w-full text-left rounded-2xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                  active
                    ? 'border-2 border-emerald-brand dark:border-dark-primary bg-light-primary-container/30 dark:bg-dark-primary-container/30'
                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/50 dark:bg-dark-surface-container/50 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: st.accentColor }}
                  >
                    <Fuel className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-sm text-light-on-surface dark:text-dark-on-surface">
                        {st.name}
                      </span>
                      {active && <Check className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />}
                    </div>
                    <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {st.note}
                    </div>
                  </div>
                </div>

                <div className="text-right text-xs tabular-nums shrink-0">
                  <div className="font-bold text-light-primary dark:text-dark-primary">
                    Газ -{formatNum(st.instantDiscount.lpg, 1)} ₴
                  </div>
                  <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {st.cashbackPercent > 0 ? `Кешбек ${st.cashbackPercent}%` : `Ліміт ${st.monthlyLimitLiters} л`}
                  </div>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              resetCreateForm();
              setCreating(true);
            }}
            className="w-full min-h-[44px] rounded-xl border-2 border-dashed border-light-outline-variant dark:border-dark-outline-variant text-sm font-semibold text-light-primary dark:text-dark-primary flex items-center justify-center gap-2 hover:bg-light-primary-container/20 dark:hover:bg-dark-primary-container/20 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Додати свою АЗС</span>
          </button>

          {/* Draft editor for active station — commits to store & Firestore only on submit */}
          <form
            onSubmit={handleUpdate}
            className="mt-2 pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                Налаштувати {activeStation.name}
              </h3>
              {data.stations.length > 1 && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label={`Видалити ${activeStation.name}`}
                  className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg text-xs font-semibold text-coral-warn dark:text-dark-error hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/40 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Видалити</span>
                </button>
              )}
            </div>

            {confirmDelete && (
              <div className="rounded-xl bg-light-error-container/60 dark:bg-dark-error-container/40 p-3 flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-light-on-error-container dark:text-dark-on-error-container">
                  Видалити «{activeStation.name}» зі списку?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 min-h-[32px] rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
                  >
                    Ні
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteStation(activeStation.id);
                      setConfirmDelete(false);
                    }}
                    className="px-3 min-h-[32px] rounded-lg bg-coral-warn text-white text-xs font-semibold"
                  >
                    Видалити
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Назва
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={() => {
                    if (!draftName.trim()) {
                      setDraftName(activeStation.name);
                    }
                  }}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm font-medium text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Нотатка / картка
                </span>
                <input
                  type="text"
                  maxLength={300}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Газ (-₴/л)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftLpg}
                  onChange={(e) => setDraftLpg(e.target.value)}
                  onBlur={() => setDraftLpg(String(nextLpg))}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  А-95 (-₴/л)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftPetrol}
                  onChange={(e) => setDraftPetrol(e.target.value)}
                  onBlur={() => setDraftPetrol(String(nextPetrol))}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ДП (-₴/л)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftDiesel}
                  onChange={(e) => setDraftDiesel(e.target.value)}
                  onBlur={() => setDraftDiesel(String(nextDiesel))}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Знижка (%)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftPct}
                  onChange={(e) => setDraftPct(e.target.value)}
                  onBlur={() => setDraftPct(String(nextPct))}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Кешбек (%)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draftCashback}
                  onChange={(e) => setDraftCashback(e.target.value)}
                  onBlur={() => setDraftCashback(String(nextCashback))}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Ліміт (л/міс.)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draftLimit}
                  onChange={(e) => setDraftLimit(e.target.value)}
                  onBlur={() => setDraftLimit(String(nextLimit))}
                  className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={!hasChanges || !nextName}
              className="w-full min-h-[44px] mt-1 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-bold disabled:opacity-45 disabled:cursor-not-allowed transition-opacity"
            >
              Оновити
            </button>
          </form>
        </div>
      ) : (
        <form onSubmit={handleCreate} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Назва АЗС
            </span>
            <input
              type="text"
              maxLength={80}
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Наприклад: KLO, AMIC, Авантаж 7"
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Програма лояльності / нотатка
            </span>
            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Наприклад: Картка лояльності + кешбек банку"
              className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Колір мітки
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {ACCENT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAccentColor(color)}
                  aria-label={`Обрати колір ${color}`}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-transform ${
                    accentColor === color ? 'ring-2 ring-offset-2 ring-light-on-surface dark:ring-dark-on-surface scale-105' : ''
                  }`}
                  style={{ backgroundColor: color }}
                >
                  {accentColor === color && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Газ (-₴/л)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={lpgDisc}
                onChange={(e) => setLpgDisc(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                А-95 (-₴/л)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={petrolDisc}
                onChange={(e) => setPetrolDisc(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ДП (-₴/л)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={dieselDisc}
                onChange={(e) => setDieselDisc(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Знижка (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={pctDisc}
                onChange={(e) => setPctDisc(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Кешбек (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={cashback}
                onChange={(e) => setCashback(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ліміт (л/міс.)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={limitLiters}
                onChange={(e) => setLimitLiters(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-1">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="min-h-[44px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Скасувати
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-bold"
            >
              Додати АЗС
            </button>
          </div>
        </form>
      )}
    </SheetModal>
  );
}
