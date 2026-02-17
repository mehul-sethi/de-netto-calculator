# Germany Brutto -> Netto Calculator (Tax Class 1)

Small full-stack app using **Node + Express + React**.

You can:
- enter gross annual salary
- set your own income-tax ranges (including linear progressive ranges)
- set your own health insurance `Zusatzbeitrag`
- calculate annual and monthly netto with a transparent breakdown

## Screenshots

![Calculator UI - Input Form](docs/images/screenshot-2026-02-17-10-09-22.png)
![Calculator UI - Results Breakdown](docs/images/screenshot-2026-02-17-10-09-44.png)

## Stack

- Backend: `Express` (`/server`)
- Frontend: `React + Vite` (`/client`)

## Run locally

```bash
npm run install:all
npm run dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:4000`

## API endpoints

- `GET /api/defaults` -> returns defaults (tax class, rates, brackets)
- `POST /api/calculate` -> calculates netto

Example request:

```json
{
  "grossAnnual": 60000,
  "additionalHealthRate": 2.9,
  "isChildless": false,
  "includeSolidarity": true,
  "taxBrackets": [
    {
      "label": "Basic allowance",
      "lower": 0,
      "upper": 12348,
      "type": "flat",
      "rate": 0
    },
    {
      "label": "Progressive zone 1",
      "lower": 12348,
      "upper": 17443,
      "type": "progressive",
      "startRate": 14,
      "endRate": 24
    },
    {
      "label": "Progressive zone 2",
      "lower": 17443,
      "upper": 69878,
      "type": "progressive",
      "startRate": 24,
      "endRate": 42
    },
    {
      "label": "Proportional zone",
      "lower": 69878,
      "upper": 277825,
      "type": "flat",
      "rate": 42
    },
    {
      "label": "Top tax zone",
      "lower": 277825,
      "upper": null,
      "type": "flat",
      "rate": 45
    }
  ]
}
```

## Notes on defaults (2026 reference)

The UI lets you override ranges and `Zusatzbeitrag`, but default values are prefilled based on official references:

- Income tax zone boundaries and rates from §32a EStG (2026 values):
  - `0%` up to `12,348`
  - progressive zone 1: `12,348` to `17,443` (`14%` to `24%`)
  - progressive zone 2: `17,443` to `69,878` (`24%` to `42%`)
  - `42%` starts at `69,878`
  - `45%` starts at `277,826`
- Social insurance contribution ceilings (annual):
  - pension/unemployment: `101,400`
  - health/care: `69,750`
- Statutory average `Zusatzbeitrag` default in app: `2.9%` (you can change it)

### Sources

- EStG §32a: [https://www.gesetze-im-internet.de/estg/__32a.html](https://www.gesetze-im-internet.de/estg/__32a.html)
- Social contribution ceilings 2026 (BMAS): [https://www.bmas.de/DE/Service/Presse/Pressemitteilungen/2025/beitragsbemessungsgrenzen-und-rechengroessen-sozialversicherung-2026.html](https://www.bmas.de/DE/Service/Presse/Pressemitteilungen/2025/beitragsbemessungsgrenzen-und-rechengroessen-sozialversicherung-2026.html)
- Average Zusatzbeitrag 2026 (TK summary): [https://www.tk.de/firmenkunden/service/fachthemen/newsletter-bestellen/zusatzbeitrag-zur-krankenversicherung-steigt-2147138](https://www.tk.de/firmenkunden/service/fachthemen/newsletter-bestellen/zusatzbeitrag-zur-krankenversicherung-steigt-2147138)
- Solidarity surcharge threshold update reference (BMF): [https://www.bundesfinanzministerium.de/Content/DE/Pressemitteilungen/Finanzpolitik/2024/12/2024-12-20-steuerfortentwicklungsgesetz.html](https://www.bundesfinanzministerium.de/Content/DE/Pressemitteilungen/Finanzpolitik/2024/12/2024-12-20-steuerfortentwicklungsgesetz.html)

## Disclaimer

This tool is a transparent estimator for planning and quick comparison. Payroll reality can differ due to allowances, church tax, Bundesland specifics, tax office treatment, and payroll formula details.
