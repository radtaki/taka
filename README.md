# Taka

A money tracker that stays simple, made for people with irregular income as well as salaried people.

- **One box for everything.** Type `lunch 250`, `uber 180 yesterday`, `groceries 1.2k` or `+25000 client payment`.
  The amount, note, date and category are picked up automatically. Tap a chip to change the category; the app
  remembers your choice for next time.
- **Say it.** Tap the mic and speak, in Bangla or English. One sentence can hold several entries:
  "দুপুরের খাবার ২৫০ টাকা রিকশা ৬০ টাকা". The browser does the listening (Chrome sends audio to Google), so voice needs internet.
- **Ask it.** "can I buy shoes for 2500?", "এই মাসে খাবারে কত খরচ?" get an answer in the same box.
- **Paste a bKash / Nagad / Rocket / bank SMS.** Cash out counts as moving your own money; only the fee is spending.
  The TrxID stops the same message being added twice. On Android the installed app also shows up in the Share menu.
- **Safe to spend each day.** Sets aside bills, instalments and dhar, and does not count money that hasn't arrived.
- **More:** accounts (count your cash to find forgotten spending), dhar, payments you are waiting for, regular bills,
  DPS and somiti, Eid and other goals, bazar prices per kilo, mobile money fees, the month as a banknote picture, zakat estimate.
- **Bangla or English**, own categories, search, CSV export, hidden amounts. Works offline and can be installed.
- **Income whenever it comes.** Add payments the day they land. Income tab shows this month, a 6-month average and best month.
- **Budget that fits how you get paid.**
  - *Same amount every month* (salary).
  - *Grows with what I earn* (freelance / business): a % of every payment becomes budget, optionally spread over
    2, 3 or 6 months, with an optional minimum and maximum. Each payment keeps the rule it was added with.
- **Savings** is one separate pot. Move money in or out; optional goal with progress.
- **Accounts (optional).** Track what's in Bank, bKash, Cash, etc. Expenses/income can be tagged to an account or left as "all money".
- Dashboard: budget left + per-day amount, spending money, savings, spending by category, 6-month income vs spending vs budget.
- Data lives in the browser (localStorage, key `simple-money.v1`). A safety copy is kept before a restore, sample data or
  erase; unreadable data is set aside, never overwritten; two open tabs stay in step. New fields are only ever added.

## Run

    npm install
    npm run dev          # local dev server
    npm test             # parser, money sums, saved data, translations
    npm run build        # static site in dist/ (GitHub Pages, Netlify, Vercel…)
    npm run build:single # one self-contained file: dist-single/index.html

## Code map

- `src/lib.js`: saving and loading, categories + keywords, budget math, totals, sample data.
- `src/parse.js`: reads typed or spoken sentences, questions and wallet messages.
- `src/plan.js`: bills, plans, goals, safe to spend, prices, fees, zakat, answers.
- `src/App.jsx`: the app shell and the Home, Spending, Income, Budget, Savings and Accounts screens.
- `src/quick.jsx` (quick add, mic, SMS), `src/tools.jsx` (More screens), `src/settings.jsx` (settings, edit, welcome).
- `src/i18n.js`, `src/bn.js`: English text is the key; add its Bangla to `bn.js` (a test checks none is missing).
- `public/sw.js`: offline support. It fetches the page without `?text=`, so shared messages never reach the server.
- `src/styles.css`: design tokens (light + dark) and layout.

App name lives in `APP_NAME` at the top of `src/App.jsx`.

## Look and motion

Built around the ৳ sign, styled like a banknote:
- `src/visuals.jsx`: the ৳ budget tank (liquid level = budget left), odometer numbers, guilloche rosette,
  savings coin stack, microprint line, the ৳ that draws itself on the welcome screen.
- `src/fx.js`: flying coins, coin rain for income, PAID / RECEIVED rubber stamps, coin burst when a savings goal is hit.
- Settings has a 123 / ১২৩ switch to show all numbers in Bangla digits.
- Everything respects the system "reduce motion" setting.
