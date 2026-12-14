import Link from "next/link";
import { getBranchState, type Branch, type BranchId, type BranchProgress, type BranchState } from "../lib/branches";
import type { readProgress } from "../lib/db/progress";
import { BasaltTree, isTreeBranch } from "./basalt-tree";
import styles from "./branch-atlas.module.css";

export type BranchEntry = Readonly<{ branch: Branch; state: BranchState; href: string; mapNumber?: string }>;

function BranchStatus({ state }: { state: BranchState }) {
  const progress = state.kind === "in_progress" ? state.percent : state.kind === "completed" ? 100 : null;

  return (
    <span className={styles.status} data-state={state.kind}>
      <span className={styles.statusMark} aria-hidden="true" />
      {state.label}
      {progress !== null && <> · {progress.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}%</>}
    </span>
  );
}

function BranchDetail({ entry, entriesById }: {
  entry: BranchEntry;
  entriesById: ReadonlyMap<BranchId, BranchEntry>;
}) {
  const { branch, state, href } = entry;
  const prerequisites = state.kind === "locked" && state.reason === "prerequisites"
    ? state.unmetGroups
    : branch.prerequisiteGroups;
  const progress = state.kind === "in_progress" ? state.percent : state.kind === "completed" ? 100 : null;

  return (
    <article
      className={styles.detail}
      id={`branch-${branch.id}`}
      aria-labelledby={`title-${branch.id}`}
      tabIndex={-1}
    >
      <div className={styles.detailHeading}>
        <h3 id={`title-${branch.id}`}>{branch.title}</h3>
        <BranchStatus state={state} />
      </div>
      {state.kind === "locked" && state.reason === "no_content" && <p>Материалы направления пока не опубликованы.</p>}
      {state.kind !== "locked" && (
        <>
          {branch.id === "linux" && <p>Первая ветка пути: работа в терминале, устройство Linux и заявки клиентов.</p>}
          <p><a className={styles.detailLink} href={href}>Посмотреть программу {branch.title}</a></p>
        </>
      )}
      {progress !== null && <progress aria-label={`Прогресс направления ${branch.title}`} max={100} value={progress} />}
      {prerequisites.length === 0 ? <p className={styles.requirement}>Предварительная подготовка не нужна.</p> : (
        <>
          <h4>Что пройти перед началом</h4>
          <ul className={styles.requirements}>
            {prerequisites.map(({ anyOf }) => (
              <li key={anyOf.join("/")}>
                {anyOf.map((id, index) => {
                  const target = entriesById.get(id);
                  return <span key={id}>{index > 0 && " или "}<a href={target?.href ?? `#branch-${id}`}>{target?.branch.title ?? id}</a></span>;
                })}
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

type Motivation = Awaited<ReturnType<typeof readProgress>>["motivation"];

function PersonalAchievements({ motivation }: { motivation: Motivation }) {
  const { rank, streak, badges } = motivation;

  return (
    <section className={styles.achievements} aria-labelledby="achievement-title">
      <h2 id="achievement-title">Личные достижения</h2>
      <dl className={styles.achievementStats}>
        <div>
          <dt>Ранг инженера</dt>
          <dd className={styles.achievementValue}>{rank.title}</dd>
          <dd>{rank.nextRankXp === undefined
            ? "Высший ранг"
            : `Следующий ранг при ${rank.nextRankXp.toLocaleString("ru-RU")} XP`}</dd>
        </div>
        <div>
          <dt>Активных дней в серии</dt>
          <dd className={styles.achievementValue}>{streak.days.toLocaleString("ru-RU")}</dd>
          <dd>{streak.activeToday ? "Сегодняшний день засчитан" : "Сегодня новых завершённых шагов пока нет"}</dd>
        </div>
        <div>
          <dt>Броня серии</dt>
          <dd className={styles.achievementValue}>{streak.armor} / 1</dd>
          <dd>Покрывает один пропущенный день</dd>
        </div>
      </dl>
      <p className={styles.achievementHint}>
        День засчитывается по московскому времени после первого нового завершённого шага.
        За каждые 7 активных дней в серии выдаётся одна броня. В запасе можно держать одну броню, она расходуется автоматически.
      </p>
      <h3>Бейджи за пройденные уроки ({badges.length})</h3>
      {badges.length > 0 ? (
        <ul className={styles.lessonBadges}>
          {badges.map(({ lessonId, title }) => <li key={lessonId}>{title}</li>)}
        </ul>
      ) : <p className={styles.achievementHint}>Первый бейдж появится после прохождения всех шагов урока.</p>}
    </section>
  );
}

export function BranchAtlas({ branches, progress, account }: {
  branches: readonly Branch[];
  progress?: BranchProgress;
  account?: { xp: number; motivation: Motivation; signOut: () => Promise<void> };
}) {
  let compactIndex = 0;
  const entries: BranchEntry[] = branches.map((branch) => {
    const state = getBranchState(branch, progress);
    return {
      branch,
      state,
      href: state.kind === "locked" ? `#branch-${branch.id}` : `/branches/${branch.id}`,
      mapNumber: isTreeBranch(branch.id) && !["linux", "networks", "architect"].includes(branch.id)
        ? String(++compactIndex).padStart(2, "0")
        : undefined,
    };
  });
  const entriesById = new Map(entries.map((entry) => [entry.branch.id, entry]));
  const primaryEntry = entries.find(({ state }) => state.kind === "in_progress")
    ?? entries.find(({ state }) => state.kind === "available");

  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.wordmark} href="/" aria-label="CYBER.OBARG — Древо Инженера">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M10 19V8m0 8-7-5V7m7 6 7-5V4m-7 6L6 6V3m4 7 3-5V1" />
            </svg>
            CYBER.OBARG
          </Link>
          <div className={styles.headerActions}>
            <a className={styles.headerLink} href="#directions">Все направления</a>
            {account ? (
              <>
                <span className={styles.xp}>{account.xp.toLocaleString("ru-RU")} XP</span>
                <form action={account.signOut}>
                  <button className={styles.headerLink} type="submit">Выйти</button>
                </form>
              </>
            ) : <Link className={styles.headerLink} href="/login">Войти</Link>}
          </div>
        </div>
      </header>
      <main className={styles.shell}>
        <section className={styles.hero} aria-labelledby="atlas-title">
          <div className={styles.intro}>
            <h1 id="atlas-title"><span>Древо</span>{" "}<span>Инженера</span></h1>
            <p>Карта инженерных навыков. От Linux и сетей до архитектуры систем.</p>
            {primaryEntry && (
              <a className={styles.startLink} href={primaryEntry.href}>
                {primaryEntry.state.kind === "in_progress" ? "Продолжить" : "Начать с"} {primaryEntry.branch.title}
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M2.5 8h10m-4-4 4 4-4 4" />
                </svg>
              </a>
            )}
          </div>
          <BasaltTree entries={entries} />
        </section>
        {account && <PersonalAchievements motivation={account.motivation} />}
        <div className={styles.explore}>
          <section aria-labelledby="branch-map">
            <h2 id="branch-map">Карта направления</h2>
            <div className={styles.details}>
              {entries.map((entry) => <BranchDetail key={entry.branch.id} entry={entry} entriesById={entriesById} />)}
            </div>
          </section>
          <nav aria-labelledby="directions">
            <h2 id="directions" tabIndex={-1}>Направления</h2>
            <ul className={styles.branchList}>
              {entries.map(({ branch, state, href, mapNumber }) => (
                <li key={branch.id}>
                  <a href={href}>
                    <span>
                      {mapNumber && <span className={styles.listNumber}>{mapNumber}</span>}
                      {branch.title}
                    </span>
                    <BranchStatus state={state} />
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </main>
    </>
  );
}
