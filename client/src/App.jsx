import { useEffect, useMemo, useState } from "react";

const euro = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2
});

const numberOrEmpty = (value) => (value === null || value === undefined ? "" : String(value));

const parseFreeTextNumber = (rawValue) => {
  const value = String(rawValue ?? "").trim();
  if (!value) {
    return NaN;
  }

  let sanitized = value.replace(/[^\d,.-]/g, "");
  const hasComma = sanitized.includes(",");
  const hasDot = sanitized.includes(".");

  if (hasComma && hasDot) {
    const lastComma = sanitized.lastIndexOf(",");
    const lastDot = sanitized.lastIndexOf(".");
    const decimalSeparator = lastComma > lastDot ? "," : ".";
    const thousandsSeparator = decimalSeparator === "," ? "." : ",";

    sanitized = sanitized.replaceAll(thousandsSeparator, "");
    if (decimalSeparator === ",") {
      sanitized = sanitized.replace(",", ".");
    }
  } else if (hasComma) {
    const commaParts = sanitized.split(",");
    if (commaParts.length === 2 && commaParts[1].length > 0 && commaParts[1].length <= 2) {
      sanitized = sanitized.replace(",", ".");
    } else {
      sanitized = sanitized.replaceAll(",", "");
    }
  } else if (hasDot) {
    const dotParts = sanitized.split(".");
    if (!(dotParts.length === 2 && dotParts[1].length > 0 && dotParts[1].length <= 2)) {
      sanitized = sanitized.replaceAll(".", "");
    }
  }

  const parsed = Number(sanitized);
  return Number.isFinite(parsed) ? parsed : NaN;
};

const formatRateText = (row) => {
  if (row.configuredRate) {
    return row.configuredRate;
  }

  if (row.type === "progressive" || row.type === "linear") {
    return `${row.startRate}% -> ${row.endRate}%`;
  }

  return `${row.rate}%`;
};

export default function App() {
  const [loadingDefaults, setLoadingDefaults] = useState(true);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const [grossAnnual, setGrossAnnual] = useState("60000");
  const [monetaryBenefitsAnnual, setMonetaryBenefitsAnnual] = useState("0");
  const [additionalHealthRate, setAdditionalHealthRate] = useState(2.9);
  const [isChildless, setIsChildless] = useState(false);
  const [includeSolidarity, setIncludeSolidarity] = useState(true);
  const [includeChurchTax, setIncludeChurchTax] = useState(false);
  const [churchTaxRate, setChurchTaxRate] = useState(9);
  const [taxBrackets, setTaxBrackets] = useState([]);
  const [defaultBrackets, setDefaultBrackets] = useState([]);

  useEffect(() => {
    async function loadDefaults() {
      try {
        const response = await fetch("/api/defaults");
        if (!response.ok) {
          throw new Error("Could not load defaults from API.");
        }

        const defaults = await response.json();
        setGrossAnnual("60000");
        setMonetaryBenefitsAnnual(String(defaults.monetaryBenefitsAnnual ?? 0));
        setAdditionalHealthRate(defaults.additionalHealthRate);
        setIsChildless(defaults.isChildless);
        setIncludeSolidarity(defaults.includeSolidarity);
        setIncludeChurchTax(Boolean(defaults.includeChurchTax));
        setChurchTaxRate(defaults.churchTaxRate ?? 9);
        setTaxBrackets(defaults.taxBrackets);
        setDefaultBrackets(defaults.taxBrackets);
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Failed to load defaults");
      } finally {
        setLoadingDefaults(false);
      }
    }

    loadDefaults();
  }, []);

  const hasOpenEndedBracket = useMemo(
    () => taxBrackets.some((bracket) => bracket.upper === null || bracket.upper === ""),
    [taxBrackets]
  );

  function updateBracket(index, key, value) {
    setTaxBrackets((prev) =>
      prev.map((bracket, rowIndex) => {
        if (rowIndex !== index) {
          return bracket;
        }

        if (key === "type") {
          if (value === "progressive") {
            return {
              ...bracket,
              type: "progressive",
              startRate: bracket.startRate ?? bracket.rate ?? 14,
              endRate: bracket.endRate ?? 42,
              rate: undefined,
              upper: bracket.upper === null ? bracket.lower + 10000 : bracket.upper
            };
          }

          return {
            ...bracket,
            type: "flat",
            rate: bracket.rate ?? bracket.startRate ?? 42,
            startRate: undefined,
            endRate: undefined
          };
        }

        if (["lower", "upper", "rate", "startRate", "endRate"].includes(key)) {
          if (key === "upper" && value === "") {
            return { ...bracket, upper: null };
          }

          const parsed = Number(value);
          return { ...bracket, [key]: Number.isFinite(parsed) ? parsed : value };
        }

        return { ...bracket, [key]: value };
      })
    );
  }

  function addBracket() {
    const maxLower = taxBrackets.reduce(
      (maxValue, bracket) => Math.max(maxValue, Number(bracket.lower) || 0),
      0
    );

    setTaxBrackets((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        label: "Custom bracket",
        lower: maxLower + 10000,
        upper: null,
        type: "flat",
        rate: 45
      }
    ]);
  }

  function removeBracket(index) {
    setTaxBrackets((prev) => prev.filter((_, rowIndex) => rowIndex !== index));
  }

  function resetBrackets() {
    setTaxBrackets(defaultBrackets);
  }

  async function calculate(event) {
    event.preventDefault();
    setError("");
    setIsCalculating(true);

    try {
      const parsedGrossAnnual = parseFreeTextNumber(grossAnnual);
      const rawMonetaryBenefits = String(monetaryBenefitsAnnual ?? "").trim();
      const parsedMonetaryBenefitsAnnual =
        rawMonetaryBenefits === "" ? 0 : parseFreeTextNumber(rawMonetaryBenefits);
      const parsedChurchTaxRate = Number(churchTaxRate);

      if (!Number.isFinite(parsedGrossAnnual) || parsedGrossAnnual <= 0) {
        throw new Error("Please enter a valid gross annual salary.");
      }

      if (!Number.isFinite(parsedMonetaryBenefitsAnnual) || parsedMonetaryBenefitsAnnual < 0) {
        throw new Error("Please enter a valid monetary benefit amount.");
      }

      if (includeChurchTax && (!Number.isFinite(parsedChurchTaxRate) || parsedChurchTaxRate < 0)) {
        throw new Error("Please enter a valid church tax rate.");
      }

      const response = await fetch("/api/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grossAnnual: parsedGrossAnnual,
          monetaryBenefitsAnnual: parsedMonetaryBenefitsAnnual,
          additionalHealthRate: Number(additionalHealthRate),
          isChildless,
          includeSolidarity,
          includeChurchTax,
          churchTaxRate: parsedChurchTaxRate,
          taxBrackets
        })
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Calculation failed.");
      }

      setResult(payload);
    } catch (requestError) {
      setResult(null);
      setError(requestError instanceof Error ? requestError.message : "Calculation failed");
    } finally {
      setIsCalculating(false);
    }
  }

  if (loadingDefaults) {
    return (
      <div className="app-shell">
        <div className="card">Loading calculator...</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="hero">
        <p className="eyebrow">Germany · Tax Class 1</p>
        <h1>Brutto to Netto Calculator</h1>
        <p>
          Configure your own income-tax ranges and choose your health insurance
          <strong> Zusatzbeitrag</strong>.
        </p>
      </header>

      <main className="grid-layout">
        <section className="card">
          <h2>Inputs</h2>
          <form onSubmit={calculate} className="form-stack">
            <label>
              Gross annual salary (EUR)
              <input
                type="text"
                inputMode="decimal"
                value={grossAnnual}
                onChange={(event) => setGrossAnnual(event.target.value)}
                placeholder="60000"
                required
              />
            </label>

            <label>
              Monetary benefit annual (EUR)
              <input
                type="text"
                inputMode="decimal"
                value={monetaryBenefitsAnnual}
                onChange={(event) => setMonetaryBenefitsAnnual(event.target.value)}
                placeholder="0"
              />
            </label>

            <label>
              Zusatzbeitrag (%)
              <input
                type="number"
                min="0"
                max="10"
                step="0.1"
                value={additionalHealthRate}
                onChange={(event) => setAdditionalHealthRate(event.target.value)}
                required
              />
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={isChildless}
                onChange={(event) => setIsChildless(event.target.checked)}
              />
              Apply childless care insurance surcharge (+0.6%)
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={includeSolidarity}
                onChange={(event) => setIncludeSolidarity(event.target.checked)}
              />
              Include solidarity surcharge
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={includeChurchTax}
                onChange={(event) => setIncludeChurchTax(event.target.checked)}
              />
              Include church tax
            </label>

            {includeChurchTax && (
              <label>
                Church tax rate (%)
                <input
                  type="number"
                  min="0"
                  max="9"
                  step="1"
                  value={churchTaxRate}
                  onChange={(event) => setChurchTaxRate(event.target.value)}
                  required
                />
              </label>
            )}

            <button type="submit" disabled={isCalculating}>
              {isCalculating ? "Calculating..." : "Calculate Netto"}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="section-header">
            <h2>Tax Brackets</h2>
            <div className="button-row">
              <button type="button" className="secondary" onClick={addBracket}>
                Add bracket
              </button>
              <button type="button" className="ghost" onClick={resetBrackets}>
                Reset defaults
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Lower</th>
                  <th>Upper</th>
                  <th>Type</th>
                  <th>Rate</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {taxBrackets.map((row, index) => (
                  <tr key={row.id || `${row.lower}-${row.upper}-${index}`}>
                    <td>
                      <input
                        value={row.label || ""}
                        onChange={(event) => updateBracket(index, "label", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={numberOrEmpty(row.lower)}
                        onChange={(event) => updateBracket(index, "lower", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        placeholder="No cap"
                        value={numberOrEmpty(row.upper)}
                        onChange={(event) => updateBracket(index, "upper", event.target.value)}
                      />
                    </td>
                    <td>
                      <select
                        value={row.type}
                        onChange={(event) => updateBracket(index, "type", event.target.value)}
                      >
                        <option value="flat">Flat</option>
                        <option value="progressive">Progressive</option>
                      </select>
                    </td>
                    <td>
                      {row.type === "flat" ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          value={numberOrEmpty(row.rate)}
                          onChange={(event) => updateBracket(index, "rate", event.target.value)}
                        />
                      ) : (
                        <div className="linear-rate">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={numberOrEmpty(row.startRate)}
                            onChange={(event) =>
                              updateBracket(index, "startRate", event.target.value)
                            }
                          />
                          <span>to</span>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={numberOrEmpty(row.endRate)}
                            onChange={(event) => updateBracket(index, "endRate", event.target.value)}
                          />
                        </div>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => removeBracket(index)}
                        disabled={taxBrackets.length === 1}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!hasOpenEndedBracket && (
            <p className="hint">
              Tip: Usually your last bracket should have no upper cap. Leave the upper field empty.
            </p>
          )}
          <p className="hint">
            Progressive formula used per bracket: tax = x * startRate + ((endRate - startRate) /
            (2 * width)) * x^2, where x is the taxable amount inside that bracket.
          </p>
        </section>
      </main>

      {error && <p className="error">{error}</p>}

      {result && (
        <section className="card results">
          <h2>Result</h2>
          <div className="result-grid">
            <article>
              <p>Net annual</p>
              <strong>{euro.format(result.totals.netAnnual)}</strong>
            </article>
            <article>
              <p>Net monthly</p>
              <strong>{euro.format(result.totals.netMonthly)}</strong>
            </article>
            <article>
              <p>Tax total</p>
              <strong>{euro.format(result.totals.taxTotal)}</strong>
            </article>
            <article>
              <p>Social contributions</p>
              <strong>{euro.format(result.totals.socialContributions)}</strong>
            </article>
          </div>

          <div className="result-table-wrap">
            <table className="result-table">
              <thead>
                <tr>
                  <th>Result</th>
                  <th>Month</th>
                  <th>Year</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Gross</td>
                  <td>{euro.format(result.totals.assessableGrossMonthly)}</td>
                  <td>{euro.format(result.totals.assessableGrossAnnual)}</td>
                </tr>
                <tr>
                  <td>Monetary benefit</td>
                  <td>{euro.format(result.totals.monetaryBenefitsMonthly)}</td>
                  <td>{euro.format(result.totals.monetaryBenefitsAnnual)}</td>
                </tr>
                <tr className="section-row">
                  <td colSpan={3}>Tax</td>
                </tr>
                <tr>
                  <td>Solidarity surcharge</td>
                  <td>{euro.format(result.totals.solidaritySurcharge / 12)}</td>
                  <td>{euro.format(result.totals.solidaritySurcharge)}</td>
                </tr>
                <tr>
                  <td>Church tax</td>
                  <td>{euro.format(result.totals.churchTax / 12)}</td>
                  <td>{euro.format(result.totals.churchTax)}</td>
                </tr>
                <tr>
                  <td>Income tax</td>
                  <td>{euro.format(result.totals.incomeTax / 12)}</td>
                  <td>{euro.format(result.totals.incomeTax)}</td>
                </tr>
                <tr className="total-row">
                  <td>Tax total</td>
                  <td>{euro.format(result.totals.taxTotal / 12)}</td>
                  <td>{euro.format(result.totals.taxTotal)}</td>
                </tr>
                <tr className="section-row">
                  <td colSpan={3}>Social security contributions</td>
                </tr>
                <tr>
                  <td>Pension insurance</td>
                  <td>{euro.format(result.socialBreakdown.pension / 12)}</td>
                  <td>{euro.format(result.socialBreakdown.pension)}</td>
                </tr>
                <tr>
                  <td>Unemployment insurance</td>
                  <td>{euro.format(result.socialBreakdown.unemployment / 12)}</td>
                  <td>{euro.format(result.socialBreakdown.unemployment)}</td>
                </tr>
                <tr>
                  <td>Health insurance</td>
                  <td>{euro.format(result.socialBreakdown.health / 12)}</td>
                  <td>{euro.format(result.socialBreakdown.health)}</td>
                </tr>
                <tr>
                  <td>Long-term care insurance</td>
                  <td>{euro.format(result.socialBreakdown.care / 12)}</td>
                  <td>{euro.format(result.socialBreakdown.care)}</td>
                </tr>
                <tr className="total-row">
                  <td>Social contributions</td>
                  <td>{euro.format(result.totals.socialContributions / 12)}</td>
                  <td>{euro.format(result.totals.socialContributions)}</td>
                </tr>
                <tr className="net-row">
                  <td>Net</td>
                  <td>{euro.format(result.totals.netMonthly)}</td>
                  <td>{euro.format(result.totals.netAnnual)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="breakdown-grid">
            <article>
              <h3>Tax by Bracket</h3>
              <ul>
                {result.taxBreakdown.map((item) => (
                  <li key={`${item.label}-${item.lower}`}>
                    {item.label} ({formatRateText(item)}): {euro.format(item.tax)}
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>
      )}
    </div>
  );
}
