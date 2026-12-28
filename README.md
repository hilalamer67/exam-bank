# מאגר מבחנים וסיכומים לפי קורס

פרויקט במסגרת המשימה המרכזת בקורס מתודולוגיות פיתוח. סטאק: Web (React + TypeScript + Vite) ו-Supabase (Postgres, Auth, Storage).

- המסמך המלווה: [docs/companion-document.md](docs/companion-document.md)
- הטיוטה הראשונה (לפני AI): [docs/first-draft-before-ai.md](docs/first-draft-before-ai.md)
- ארכיטקטורה ו-API: [docs/architecture.md](docs/architecture.md)
- המצגת: [docs/presentation.pptx](docs/presentation.pptx)

## הרצה מקומית

```bash
npm install
cp .env.example .env.local      # למלא את הערכים מ-`supabase status`
supabase start                  # דורש Docker
npm run dev
```

הרשמה דורשת קוד הצטרפות. בסביבה המקומית הקוד הוא `local-dev-code` (מתוך `supabase/seed.sql`). בסביבה אמיתית קובעים אותו ידנית במסד הנתונים, לפי ההוראות בראש `supabase/migrations/20261225150000_join_code_signup.sql`, ולא שומרים אותו ב-repo.

## בדיקות ואיכות

| פקודה | מה היא עושה |
|---|---|
| `npm run lint` | Linter (oxlint) |
| `npm run typecheck` | בדיקת טיפוסים (TypeScript) |
| `npm test` | בדיקות יחידה (Vitest) |
| `npm run test:coverage` | בדיקות יחידה + דוח כיסוי ב-`coverage/` |
| `npm run test:integration` | בדיקות אינטגרציה מול Supabase מקומי (צריך `SUPABASE_URL`,‏ `SUPABASE_ANON_KEY` ו-`SUPABASE_SERVICE_ROLE_KEY`) |
| `npm run test:e2e` | המסלול המלא ב-Chrome מול Supabase מקומי (Playwright, אותם משתנים כמו באינטגרציה) |
| `npm run build` | build לייצור |

ה-CI (`.github/workflows/ci.yml`) מריץ את כל אלה בכל PR ובכל push ל-main.

## עבודה עם Git

- לא עובדים ישירות על `main` (הסכם בצוות; GitHub לא מאפשר לאכוף את זה ב-repo פרטי חינמי). branch לכל ישות בבקלוג, למשל `feat/S-07-open-file`.
- כל commit ו-PR מציינים את מזהה הישות בלוח הניהול.
- כל PR עובר Code Review של חבר צוות נוסף ו-CI ירוק לפני מיזוג.
- קוד שנוצר בעזרת AI מסומן בתווית `ai-assisted` ומקבל שורה בנספח ה-AI.
- לא שומרים מפתחות, סיסמאות או מידע אישי של משתתפי סקר ב-repo.

## הוספת מרצה או מתרגל לקורס
אין לזה מסך (ה-7). המרצה נרשם באתר כמו כל משתמש, ואז מריצים ב-SQL Editor של Supabase, עם המייל וקוד הקורס המתאימים:

```sql
with lecturer as (
  update public.profiles set role = 'lecturer'
  where id = (select id from auth.users where email = lower('EMAIL'))
  returning id
)
insert into public.course_lecturers (course_id, lecturer_id)
select c.id, l.id from public.courses c cross join lecturer l
where c.code = 'COURSE_CODE'
on conflict do nothing
returning *;
```

אם לא חזרה שורה, המייל או קוד הקורס לא נמצאו, או שהמרצה כבר רשום לקורס.
