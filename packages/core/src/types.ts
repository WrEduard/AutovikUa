export type FuelType = 'lpg' | 'petrol' | 'diesel';

export type AppTab = 'calculator' | 'refuels' | 'service' | 'payback';

export type CalcMode = 'theory' | 'reality' | 'compare';

export type HorizonKey = '100' | 'month' | 'year' | 'custom';

export type CostBase = 'fuel' | 'fuel_service';

export type ServiceCategory = 'lpg' | 'engine' | 'chassis' | 'other';

export interface FuelConfig {
  type: FuelType;
  label: string;
  shortLabel: string;
  enabled: boolean;
  pumpPrice: number; // грн/л
  plannedConsumption: number; // л/100 км (теорія / паспорт)
  manualActualConsumption: number; // л/100 км (якщо < 2 повних заправок)
  instantDiscount: number; // грн/л
  percentDiscount: number; // %
  cashbackPercent: number; // %
  useInstantDiscount: boolean;
  usePercentDiscount: boolean;
  useCashback: boolean;
  monthlyLimitLiters: number; // місячний ліміт АЗС зі знижкою
}

export interface StationPreset {
  id: string;
  name: string;
  accentColor: string;
  instantDiscount: Record<FuelType, number>;
  percentDiscount: number;
  cashbackPercent: number;
  monthlyLimitLiters: number;
  note: string;
}

export interface Vehicle {
  id: string;
  name: string;
  fuelSystemLabel: string;
  odometer: number; // км
  monthlyKm: number; // км/міс
  hasLpg: boolean;
  lpgInstallCost: number; // грн
  lpgRegistrationCost: number; // грн
  lpgInstallOdometer: number; // км
  lpgWarmupPetrolPer100: number; // л бензину на 100 км для прогріву ГБО
  lpgMaintenanceSurchargePerKm: number; // базова амортизація ТО ГБО (якщо мало записів сервісу)
  fuels: Record<FuelType, FuelConfig>;
}

export interface RefuelEntry {
  id: string;
  vehicleId: string;
  fuelType: FuelType;
  date: string; // YYYY-MM-DD
  odometer: number; // км
  liters: number;
  stationName: string;
  pumpPrice: number; // грн/л
  instantDiscount: number; // грн/л
  percentDiscount: number; // %
  cashbackPercent: number; // %
  fullTank: boolean;
  note?: string;
}

export interface ServiceEntry {
  id: string;
  vehicleId: string;
  category: ServiceCategory;
  title: string;
  date: string; // YYYY-MM-DD
  odometer: number; // км
  cost: number; // грн
  intervalKm?: number; // інтервал наступного ТО
  isLpgSpecific: boolean;
  note?: string;
}

export interface AppData {
  activeVehicleId: string;
  activeStationId: string;
  activeFuelForStationBadge: FuelType;
  calcMode: CalcMode;
  horizon: HorizonKey;
  customKm: number;
  costBase: CostBase;
  sensitivityPct: number; // -60..60 (% зміни ціни газу)
  includeWarmupInLpg: boolean;
  vehicles: Vehicle[];
  stations: StationPreset[];
  refuels: RefuelEntry[];
  services: ServiceEntry[];
}
