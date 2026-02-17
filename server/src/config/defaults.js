export const DEFAULT_TAX_BRACKETS_2026 = [
  {
    id: "basic-allowance",
    label: "Basic allowance",
    lower: 0,
    upper: 12348,
    type: "flat",
    rate: 0
  },
  {
    id: "progressive-zone-1",
    label: "Progressive zone 1",
    lower: 12348,
    upper: 17443,
    type: "progressive",
    startRate: 14,
    endRate: 24
  },
  {
    id: "progressive-zone-2",
    label: "Progressive zone 2",
    lower: 17443,
    upper: 69878,
    type: "progressive",
    startRate: 24,
    endRate: 42
  },
  {
    id: "proportional-42",
    label: "Proportional zone",
    lower: 69878,
    upper: 277825,
    type: "flat",
    rate: 42
  },
  {
    id: "rich-tax-45",
    label: "Top tax zone",
    lower: 277825,
    upper: null,
    type: "flat",
    rate: 45
  }
];

export const SOCIAL_INSURANCE_2026 = {
  pensionEmployeeRate: 9.3,
  unemploymentEmployeeRate: 1.3,
  healthBaseRate: 14.6,
  careEmployeeBaseRate: 1.8,
  careChildlessSurchargeRate: 0.6,
  pensionAndUnemploymentCapAnnual: 101400,
  healthAndCareCapAnnual: 69750
};

export const SOLIDARITY_2026 = {
  singleFreigrenze: 20350,
  mitigationRate: 11.9,
  fullRate: 5.5
};
