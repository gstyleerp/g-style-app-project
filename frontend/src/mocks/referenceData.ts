import type { Car, CatalogMaterial, HistoryRecord } from "../types/domain";

// Демонстрационные данные из макета; бэкенд пока их не отдаёт.
export const cars: Car[] = [
  { plate: "VIO333", vin: "JTMAB3FV10D000333", model: "Toyota Rav 4" },
  { plate: "VIO334", vin: "JTMAB3FV10D000334", model: "Toyota Rav 4" },
  { plate: "VIO335", vin: "JTMAB3FV10D000335", model: "Toyota Rav 4" },
  { plate: "AA 1234 BB", vin: "WVWZZZ1JZXW000001", model: "Volkswagen Golf" },
];

export const models: string[] = [
  ...new Set([
    ...cars.map((car) => car.model),
    "Toyota Camry",
    "BMW X5",
    "Mercedes-Benz E-Class",
  ]),
];

export const employees = ["Иванов", "Петров", "Сидоров", "Иван"];

export const works = [
  "Антигравийка",
  "Антидождь",
  "Виниловые цветные плёнки",
  "Мойка",
  "Комплексная мойка",
];

export const washWorks = ["Мойка", "Комплексная мойка"];

export const washGroups = ["Антигравийные плёнки", "Детейлинг", "Виниловые плёнки"];

export const currencies = ["MDL", "EUR", "USD"];

export const catalog: CatalogMaterial[] = [
  { name: "Плёнка матовая", price: 450, nrs: ["1", "2", "3"] },
  { name: "Антигравийная плёнка", price: 700, nrs: ["1", "2"] },
  { name: "Шампунь", price: 80, nrs: ["1", "4"] },
  { name: "Микрофибра", price: 45, nrs: ["1", "2"] },
  { name: "Очиститель", price: 120, nrs: ["2", "3"] },
];

export const initialMonthlyTotal = 45000;

interface SampleWork {
  date: string;
  time: string;
  employees: string[];
  plate: string;
  workName: string;
  hasKosyak: boolean;
  amount: number;
  materialCount: number;
  kosyakAmount: number;
}

const sampleWorks: SampleWork[] = [
  { date: "11.12.2026", time: "10:05", employees: ["Иванов"], plate: "VIO333", workName: "Антигравийка", hasKosyak: false, amount: 7500, materialCount: 3, kosyakAmount: 0 },
  { date: "11.12.2026", time: "11:17", employees: ["Иванов"], plate: "VIO334", workName: "Антидождь", hasKosyak: true, amount: 6500, materialCount: 2, kosyakAmount: 850 },
  { date: "11.12.2026", time: "12:29", employees: ["Иванов"], plate: "VIO335", workName: "Мойка", hasKosyak: false, amount: 850, materialCount: 1, kosyakAmount: 0 },
  { date: "12.12.2026", time: "10:05", employees: ["Иванов", "Петров", "Сидоров"], plate: "VIO333", workName: "Антигравийка", hasKosyak: false, amount: 7500, materialCount: 3, kosyakAmount: 0 },
  { date: "12.12.2026", time: "12:29", employees: ["Иванов"], plate: "VIO335", workName: "Мойка", hasKosyak: false, amount: 850, materialCount: 1, kosyakAmount: 0 },
  { date: "14.12.2026", time: "10:05", employees: ["Иванов"], plate: "VIO333", workName: "Антигравийка", hasKosyak: true, amount: 7500, materialCount: 3, kosyakAmount: 850 },
  { date: "14.12.2026", time: "12:29", employees: ["Иванов"], plate: "VIO334", workName: "Антидождь", hasKosyak: false, amount: 6500, materialCount: 2, kosyakAmount: 0 },
  { date: "14.12.2026", time: "13:41", employees: ["Иванов"], plate: "VIO335", workName: "Мойка", hasKosyak: false, amount: 850, materialCount: 1, kosyakAmount: 0 },
];

export const initialHistory: HistoryRecord[] = [
  ...sampleWorks.map<HistoryRecord>((work, index) => {
    const car = cars.find((c) => c.plate === work.plate);
    return {
      id: `mock-work-${index}`,
      kind: "work",
      date: work.date,
      time: work.time,
      employees: work.employees,
      workName: work.workName,
      hasKosyak: work.hasKosyak,
      amount: work.amount,
      model: car?.model ?? "",
      plate: work.plate,
      vin: car?.vin ?? "",
      materialCount: work.materialCount,
      kosyakAmount: work.kosyakAmount,
    };
  }),
  {
    id: "mock-advance-0",
    kind: "advance",
    date: "14.12.2026",
    time: "15:45",
    employees: ["Иванов"],
    workName: "Аванс",
    hasKosyak: false,
    amount: 850,
    model: "",
    plate: "",
    vin: "",
    materialCount: 2,
    kosyakAmount: 0,
  },
];
