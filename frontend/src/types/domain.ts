export interface Car {
  plate: string;
  vin: string;
  model: string;
}

export interface CatalogMaterial {
  name: string;
  price: number;
  nrs: string[];
}

export type HistoryRecordKind = "work" | "advance";

export interface HistoryRecord {
  id: string;
  kind: HistoryRecordKind;
  date: string;
  time: string;
  employees: string[];
  workName: string;
  hasKosyak: boolean;
  amount: number;
  model: string;
  plate: string;
  vin: string;
  materialCount: number;
  kosyakAmount: number;
}
