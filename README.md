# מאגר מבחנים וסיכומים לפי קורס

פרויקט במסגרת המשימה המרכזת בקורס מתודולוגיות פיתוח. סטאק: Web (React + TypeScript + Vite) ו-Supabase (Postgres, Auth, Storage).

- המסמך המלווה: [docs/companion-document.md](docs/companion-document.md)
- הטיוטה הראשונה (לפני AI): [docs/first-draft-before-ai.md](docs/first-draft-before-ai.md)
- המשימה: [docs/assignment.pdf](docs/assignment.pdf)

## הרצה מקומית

```bash
npm install
cp .env.example .env.local      # למלא את הערכים מ-`supabase status`
supabase start                  # דורש Docker
npm run dev
```

## בדיקות ואיכות

| פקודה | מה היא עושה |
|---|---|
| `npm run lint` | Linter (oxlint) |
| `npm run typecheck` | בדיקת טיפוסים (TypeScript) |
| `npm test` | בדיקות יחידה (Vitest) |
| `npm run test:coverage` | בדיקות יחידה + דוח כיסוי ב-`coverage/` |
| `npm run test:integration` | בדיקות אינטגרציה מול Supabase מקומי (צריך `SUPABASE_URL` ו-`SUPABASE_ANON_KEY`) |
| `npm run build` | build לייצור |

ה-CI (`.github/workflows/ci.yml`) מריץ את כל אלה בכל PR ובכל push ל-main.

## עבודה עם Git

- `main` מוגן: עובדים ב-branch לכל ישות בבקלוג, למשל `feature/KEY-12-upload-file`.
- כל commit ו-PR מציינים את מזהה הישות בלוח הניהול.
- כל PR עובר Code Review של חבר צוות נוסף ו-CI ירוק לפני מיזוג.
- קוד שנוצר בעזרת AI מסומן בתווית `ai-assisted` ומקבל שורה בנספח ה-AI.
- לא שומרים מפתחות, סיסמאות או מידע אישי של משתתפי סקר ב-repo.
