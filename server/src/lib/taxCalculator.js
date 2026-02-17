import {
  DEFAULT_TAX_BRACKETS_2026,
  SOCIAL_INSURANCE_2026,
  SOLIDARITY_2026
} from "../config/defaults.js";

const round = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const toNumber = (value) => (typeof value === "number" ? value : Number(value));

function validateBracket(bracket, index) {
  if (typeof bracket !== "object" || bracket === null) {
    throw new Error(`Bracket ${index + 1} must be an object.`);
  }

  const lower = toNumber(bracket.lower);
  const upper = bracket.upper === null || bracket.upper === "" ? null : toNumber(bracket.upper);

  if (!Number.isFinite(lower) || lower < 0) {
    throw new Error(`Bracket ${index + 1}: lower must be a non-negative number.`);
  }

  if (upper !== null && (!Number.isFinite(upper) || upper <= lower)) {
    throw new Error(`Bracket ${index + 1}: upper must be greater than lower or empty for no cap.`);
  }

  const type =
    bracket.type === "linear" || bracket.type === "progressive" ? "progressive" : "flat";

  if (type === "flat") {
    const rate = toNumber(bracket.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new Error(`Bracket ${index + 1}: flat rate must be between 0 and 100.`);
    }
  }

  if (type === "progressive") {
    const startRate = toNumber(bracket.startRate);
    const endRate = toNumber(bracket.endRate);

    if (!Number.isFinite(startRate) || !Number.isFinite(endRate)) {
      throw new Error(`Bracket ${index + 1}: progressive bracket needs start and end rates.`);
    }

    if (startRate < 0 || endRate < 0 || startRate > 100 || endRate > 100) {
      throw new Error(`Bracket ${index + 1}: progressive rates must be between 0 and 100.`);
    }

    if (upper === null) {
      throw new Error(`Bracket ${index + 1}: progressive brackets must have an upper bound.`);
    }
  }

  return {
    ...bracket,
    lower,
    upper,
    type
  };
}

function normalizeAndValidateBrackets(brackets = DEFAULT_TAX_BRACKETS_2026) {
  if (!Array.isArray(brackets) || brackets.length === 0) {
    throw new Error("At least one tax bracket is required.");
  }

  const normalized = brackets.map(validateBracket).sort((a, b) => a.lower - b.lower);

  let openEndedCount = 0;
  for (let i = 1; i < normalized.length; i += 1) {
    const previous = normalized[i - 1];
    const current = normalized[i];

    if (current.lower < previous.lower) {
      throw new Error("Brackets must be sorted by lower bound.");
    }

    if (previous.upper === null) {
      throw new Error("An open-ended bracket must be the last bracket.");
    }

    if (current.lower < previous.upper) {
      throw new Error(
        `Bracket overlap detected between "${previous.label ?? previous.lower}" and "${current.label ?? current.lower}".`
      );
    }
  }

  normalized.forEach((bracket) => {
    if (bracket.upper === null) {
      openEndedCount += 1;
    }
  });

  if (openEndedCount > 1) {
    throw new Error("Only one bracket can be open-ended.");
  }

  return normalized;
}

function calculateBracketTax({ taxableIncome, bracket }) {
  const upperBound = bracket.upper ?? Number.POSITIVE_INFINITY;

  if (taxableIncome <= bracket.lower) {
    return { taxablePart: 0, tax: 0, effectiveRateWithinBracket: 0 };
  }

  const taxablePart = Math.max(0, Math.min(taxableIncome, upperBound) - bracket.lower);

  if (taxablePart <= 0) {
    return { taxablePart: 0, tax: 0, effectiveRateWithinBracket: 0 };
  }

  if (bracket.type === "flat") {
    const rate = toNumber(bracket.rate) / 100;
    return {
      taxablePart,
      tax: taxablePart * rate,
      effectiveRateWithinBracket: rate * 100
    };
  }

  const segmentLength = upperBound - bracket.lower;
  const startRate = toNumber(bracket.startRate) / 100;
  const endRate = toNumber(bracket.endRate) / 100;
  const slope = (endRate - startRate) / segmentLength;

  const tax = taxablePart * startRate + (slope * taxablePart * taxablePart) / 2;
  const effectiveRateWithinBracket = taxablePart === 0 ? 0 : (tax / taxablePart) * 100;

  return {
    taxablePart,
    tax,
    effectiveRateWithinBracket
  };
}

function calculateSolidaritySurcharge(incomeTax) {
  if (incomeTax <= SOLIDARITY_2026.singleFreigrenze) {
    return 0;
  }

  const fullSolidarity = incomeTax * (SOLIDARITY_2026.fullRate / 100);
  const mitigatedSolidarity =
    (incomeTax - SOLIDARITY_2026.singleFreigrenze) * (SOLIDARITY_2026.mitigationRate / 100);

  return Math.min(fullSolidarity, mitigatedSolidarity);
}

export function calculateNetFromGross(input) {
  const grossAnnual = toNumber(input.grossAnnual);
  const monetaryBenefitsAnnual = toNumber(input.monetaryBenefitsAnnual ?? 0);
  const additionalHealthRate = toNumber(input.additionalHealthRate ?? 2.9);
  const isChildless = Boolean(input.isChildless);
  const includeSolidarity = input.includeSolidarity !== false;
  const includeChurchTax = Boolean(input.includeChurchTax);
  const churchTaxRate = toNumber(input.churchTaxRate ?? 9);

  if (!Number.isFinite(grossAnnual) || grossAnnual <= 0) {
    throw new Error("grossAnnual must be a positive number.");
  }

  if (!Number.isFinite(monetaryBenefitsAnnual) || monetaryBenefitsAnnual < 0) {
    throw new Error("monetaryBenefitsAnnual must be a non-negative number.");
  }

  if (!Number.isFinite(additionalHealthRate) || additionalHealthRate < 0 || additionalHealthRate > 10) {
    throw new Error("additionalHealthRate must be between 0 and 10.");
  }

  if (!Number.isFinite(churchTaxRate) || churchTaxRate < 0 || churchTaxRate > 100) {
    throw new Error("churchTaxRate must be between 0 and 100.");
  }

  const brackets = normalizeAndValidateBrackets(input.taxBrackets);
  const assessableGrossAnnual = grossAnnual + monetaryBenefitsAnnual;

  const pensionBase = Math.min(assessableGrossAnnual, SOCIAL_INSURANCE_2026.pensionAndUnemploymentCapAnnual);
  const healthBase = Math.min(assessableGrossAnnual, SOCIAL_INSURANCE_2026.healthAndCareCapAnnual);

  const pension = pensionBase * (SOCIAL_INSURANCE_2026.pensionEmployeeRate / 100);
  const unemployment = pensionBase * (SOCIAL_INSURANCE_2026.unemploymentEmployeeRate / 100);
  const health =
    healthBase *
    ((SOCIAL_INSURANCE_2026.healthBaseRate / 2 + additionalHealthRate / 2) / 100);
  const careRate =
    SOCIAL_INSURANCE_2026.careEmployeeBaseRate +
    (isChildless ? SOCIAL_INSURANCE_2026.careChildlessSurchargeRate : 0);
  const care = healthBase * (careRate / 100);

  const socialContributions = pension + unemployment + health + care;
  const taxableIncome = Math.max(0, assessableGrossAnnual - socialContributions);

  let incomeTax = 0;
  const taxBreakdown = brackets.map((bracket) => {
    const bracketResult = calculateBracketTax({ taxableIncome, bracket });
    incomeTax += bracketResult.tax;

    return {
      label: bracket.label ?? `${bracket.lower} - ${bracket.upper ?? "∞"}`,
      lower: bracket.lower,
      upper: bracket.upper,
      type: bracket.type,
      configuredRate:
        bracket.type === "flat"
          ? `${round(toNumber(bracket.rate))}%`
          : `${round(toNumber(bracket.startRate))}% -> ${round(toNumber(bracket.endRate))}%`,
      taxablePart: round(bracketResult.taxablePart),
      tax: round(bracketResult.tax),
      effectiveRateWithinBracket: round(bracketResult.effectiveRateWithinBracket)
    };
  });

  const solidaritySurcharge = includeSolidarity ? calculateSolidaritySurcharge(incomeTax) : 0;
  const churchTax = includeChurchTax ? incomeTax * (churchTaxRate / 100) : 0;
  const taxTotal = incomeTax + solidaritySurcharge + churchTax;

  const netAnnual = assessableGrossAnnual - socialContributions - taxTotal;

  return {
    assumptions: {
      taxClass: 1,
      additionalHealthRate: round(additionalHealthRate),
      includeSolidarity,
      includeChurchTax,
      churchTaxRate: round(churchTaxRate),
      isChildless,
      socialInsuranceCapsAnnual: {
        pensionAndUnemployment: SOCIAL_INSURANCE_2026.pensionAndUnemploymentCapAnnual,
        healthAndCare: SOCIAL_INSURANCE_2026.healthAndCareCapAnnual
      }
    },
    totals: {
      grossAnnual: round(grossAnnual),
      grossMonthly: round(grossAnnual / 12),
      monetaryBenefitsAnnual: round(monetaryBenefitsAnnual),
      monetaryBenefitsMonthly: round(monetaryBenefitsAnnual / 12),
      assessableGrossAnnual: round(assessableGrossAnnual),
      assessableGrossMonthly: round(assessableGrossAnnual / 12),
      socialContributions: round(socialContributions),
      taxableIncome: round(taxableIncome),
      incomeTax: round(incomeTax),
      solidaritySurcharge: round(solidaritySurcharge),
      churchTax: round(churchTax),
      taxTotal: round(taxTotal),
      netAnnual: round(netAnnual),
      netMonthly: round(netAnnual / 12)
    },
    socialBreakdown: {
      pension: round(pension),
      unemployment: round(unemployment),
      health: round(health),
      care: round(care)
    },
    taxBreakdown
  };
}

export function getDefaults() {
  return {
    taxClass: 1,
    monetaryBenefitsAnnual: 0,
    additionalHealthRate: 2.9,
    includeSolidarity: true,
    includeChurchTax: false,
    churchTaxRate: 9,
    isChildless: false,
    taxBrackets: DEFAULT_TAX_BRACKETS_2026,
    socialInsurance: SOCIAL_INSURANCE_2026,
    solidarity: SOLIDARITY_2026
  };
}
