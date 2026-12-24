# kpi.nekudev.com

**EN** · [UA](#українською)

A minimal bilingual (Ukrainian / English) study site for the first year of the KP-6X groups at Igor Sikorsky Kyiv Polytechnic Institute: C programming, algorithms and data structures, linear algebra, calculus, discrete mathematics, professional Ukrainian, and a healthy-lifestyle course.

Every topic gives the idea in one sentence, a minimal example, common mistakes, one interactive tool or exercise, and sources.

- C runs in the browser: real clang compiled to WebAssembly ([YoWASP](https://yowasp.org/)), with stdin, `math.h`, `string.h`, `stdlib.h`, and exercises checked against hidden tests.
- Tools: flowchart maker (ISO 5807), memory/pointer visualizer, sorting and data-structure visualizers, matrix calculator with steps, formula editor, function plotter, derivative/limit helper, truth tables, Karnaugh maps, Venn diagrams, graph algorithms, Ukrainian spelling drills, document templates, flashcards.
- Works without an account (progress stays in the browser). Optional sign-in with Google or GitHub syncs progress. Works offline after the first visit.
- cwat, a pixel kitten, grows as you learn. You can hide it.

## Run locally

Requires Node 22+ and pnpm 9.

```sh
pnpm install
pnpm dev          # site at http://localhost:4321
pnpm api:dev      # optional: API at :8799 with a mock login provider
pnpm test         # unit tests (tools, exercises, every C program in the content)
pnpm build        # static site in dist/ + search index + service worker
```

## Add a topic

1. Create `content/uk/<subject>/<slug>.mdx` and `content/en/<subject>/<slug>.mdx` with the same slug and `order`.
2. Frontmatter: `title`, `idea` (one sentence), `order`, `sources` (at least one link); optional `term`, `lecture`.
3. Sections: example → (rules) → "Try it" (`<Run code={...} />`, `<Tool id="…" />` or `<Practice ids={[...]} />`) → common mistakes.
4. `pnpm test` compiles and runs every complete C program in the content; add numeric checks for maths examples to `tests/unit/content-<subject>.test.ts`.

Subjects are listed in `src/data/subjects.ts`, tools in `src/data/tools.ts`, exercises in `src/data/exercises.ts`.

## Deploy

```sh
scripts/deploy.sh staging               # build, upload, switch, health check; rolls back by itself on failure
scripts/deploy.sh production
scripts/deploy.sh rollback production   # back to the previous release (static files and API)
```

Needs `rsync`, `ssh` and `DEPLOY_HOST` (in the environment or in the git-ignored `.env.deploy`); on Windows run it from WSL. With `PW_CHANNEL=chrome` the PDF cheat sheets are printed by the installed Chrome.

## Layout

```
content/<lang>/<subject>/*.mdx   topics
docs/<lang>/*.mdx                cheat sheets, glossary, lab report guide
src/components/tools/            interactive tools (Svelte)
src/tools/                       tool logic (pure TypeScript, unit-tested)
api/                             small Hono + SQLite API (accounts, sync)
brand/                           Aseprite sources and scripts for the logo and the kitten
deploy/                          Docker compose, Caddy, Cloudflare Tunnel config
```

## License and credits

Code: MIT. Texts: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The explanations are written from scratch. Their choice of topics and order follows the lectures of the corresponding KPI courses, which are credited on each page. No lecture files are included.

---

## Українською

Мінімалістичний двомовний сайт для навчання на першому курсі груп КП-6Х КПІ ім. Ігоря Сікорського: програмування мовою C, алгоритми і структури даних, лінійна алгебра, математичний аналіз, дискретна математика, українська мова за професійним спрямуванням та основи здорового способу життя.

Кожна тема: ідея одним реченням, мінімальний приклад, типові помилки, один інтерактивний інструмент або вправа, джерела.

- C запускається просто в браузері: справжній clang, скомпільований у WebAssembly, зі stdin, `math.h`, `string.h`, `stdlib.h`. Вправи перевіряються на прихованих тестах.
- Інструменти: блок-схеми (ДСТУ ISO 5807), візуалізація пам’яті й вказівників, сортувань і структур даних, матричний калькулятор із кроками, редактор формул, графіки функцій, похідні й границі, таблиці істинності, карти Карно, діаграми Венна, алгоритми на графах, тренажер правопису, шаблони документів, картки.
- Працює без акаунта (прогрес зберігається в браузері). Вхід через Google або GitHub синхронізує прогрес. Після першого відвідування працює офлайн.
- Піксельне кошеня cwat росте разом із вашими знаннями. Його можна сховати.

Запуск локально, додавання теми й ліцензія — див. англійську частину вище. Код — MIT, тексти — CC BY-SA 4.0. Пояснення написані з нуля; добір і порядок тем відповідають лекціям курсів КПІ, на які є посилання на кожній сторінці. Файлів лекцій у репозиторії немає.
