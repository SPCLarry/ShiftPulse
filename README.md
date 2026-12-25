# ShiftPulse — Local-First Income, Bonus & Savings Projector PWA

A personal, offline-ready **Progressive Web App (PWA)** for real paystub PDF ingestion, shift-level overtime & tax projections, tiered April profit-sharing bonus forecasting, recurring expense budgeting, and side-by-side **What-If** scenarios — with **100% local device storage** and zero cloud accounts.

## Key Capabilities
- **Smart PDF Paystub Ingestion (Single or Multi-Stub)**: Drop single paychecks or combined multi-page Paycor PDFs (like `AllPayStubs.pdf`). ShiftPulse extracts every earning, hour, tax, PTO balance, and deduction locally in the browser, **automatically deduplicates** already-imported stubs (by DD Receipt # and composite period fingerprint), and reports exact counts of unique stubs imported vs duplicates skipped.
- **Exact Tax & Withholding Engine**: Calibrated to 2026 IRS Pub 15-T percentage withholding, Missouri state withholding (+ additional per-paycheck withholding), Social Security (6.2% with annual wage cap), Medicare (1.45% + additional over $200k), plus pre-tax/post-tax deductions (401(k), medical/dental/vision, HSA).
- **Per-Day Shift & Overtime Projector**: Full Sun–Sat shift controls with automatic **30-minute unpaid lunch deduction**, **1.5× daily OT (>8 hrs/day)**, and **1.5× weekly OT (>40 ST hrs/week)**. Project over **Monthly**, **Annual**, or **Custom Date Ranges** (blending real imported paystubs with future projected shifts).
- **Side-by-Side What-If Scenario Lab**: Instantly compare scenarios like *"10-hour shifts instead of 12s"*, *"+$1.00/hr raise"*, or *"Add Friday 7h OT"* and see exact changes to take-home pay, taxes, monthly savings, and savings rate.
- **Tiered April Bonus Projector**: Models the stepping annual bonus tiers (**2026: 50%**, **2027: 75%**, **2028: 100%**, **2029+: 125%** of base pay × total hours worked including OT at 1.0×), supplemental bonus taxation (22% Fed + 4.7% MO + FICA), partial-year 2026 hours from real stubs, and a global **Include Bonus** toggle.
- **Recurring Expenses & Savings Goals**: Track weekly/bi-weekly/monthly/quarterly/annual bills, visualize savings rates and break-even hours per week, and estimate months-to-goal for custom savings targets.
- **Cross-Device Backup Transfer**: Export everything to a `.shiftpulse.json` file (or copy JSON) and import it on another phone/laptop to cleanly populate and overwrite local data.
- **Advanced Testing Controls**: Includes **Clear Imported Paystubs Only** and **Reset All Local Data** in **Settings → Advanced & Testing Tools**.

## Why a GitHub Pages PWA Works Great Across Devices
- **Installs like a native app** on Android Chrome, iOS Safari, and Desktop Chrome/Edge with full offline support (even the PDF parser runs 100% offline!).
- **Zero-touch automatic updates**: Push any tweak to `main` and GitHub Actions tests, builds, and publishes automatically in ~45 seconds.

## One-Time GitHub Setup (3 Minutes)
1. Create a new GitHub repository (e.g., `shiftpulse`).
2. Push this folder to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial ShiftPulse income projector PWA"
   git branch -M main
   git remote add origin https://github.com/<YOUR-USERNAME>/shiftpulse.git
   git push -u origin main
   ```
3. In your GitHub repo, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. Wait ~1 minute for **Deploy ShiftPulse PWA to GitHub Pages** to turn green, then open `https://<YOUR-USERNAME>.github.io/shiftpulse/` on your phone or computer.
5. On Android Chrome, tap **⋮ → Add to Home screen → Install app**.

## Local Development & Tests
```bash
npm install
npm run dev      # Start local dev server
npm test         # Run PDF parser, tax, OT, bonus & backup tests
npm run build    # Type-check and build production PWA bundle
npm run preview  # Preview production PWA locally
```
