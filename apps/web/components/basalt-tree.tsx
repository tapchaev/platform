import type { BranchId } from "../lib/branches";
import type { BranchEntry } from "./branch-atlas";
import styles from "./branch-atlas.module.css";

type Point = readonly [number, number];

const viewWidth = 820;
const viewHeight = 500;
const trunk: Point = [414, 374];

const nodes = {
  architect: [420, 42],
  mlops: [657, 116],
  ml: [438, 132],
  data: [236, 112],
  backend: [324, 196],
  devops: [667, 228],
  frontend: [95, 206],
  python: [156, 306],
  golang: [340, 306],
  linux: [273, 432],
  networks: [567, 432],
} satisfies Record<string, Point>;

type TreeBranchId = keyof typeof nodes;

export function isTreeBranch(id: BranchId): id is TreeBranchId {
  return Object.hasOwn(nodes, id);
}

function dependencyPath([fromX, fromY]: Point, [toX, toY]: Point) {
  const midY = (fromY + toY) / 2;
  return `M${fromX} ${fromY} C${fromX} ${midY} ${toX} ${midY} ${toX} ${toY}`;
}

function root(end: Point) {
  const [x, y] = end;
  return `M414 393 C${(414 + x) / 2} 390 ${x} ${y - 31} ${x} ${y - 18}`;
}

function canopy(anchors: readonly Point[]) {
  return anchors.flatMap(([x, y], index) =>
    Array.from({ length: 6 }, (_, i) => {
      const direction = i % 2 === 0 ? 1 : -1;
      const spread = 22 + ((i * 13 + index * 17) % 70);
      const tipX = Math.max(19, Math.min(viewWidth - 19, x + direction * spread));
      const tipY = Math.max(56, y - 16 + (i * 19 + index * 11) % 68);
      const baseX = x + (trunk[0] - x) * ((i + 1) / 28);
      const baseY = y + 26 + i * 4;
      const jointX = (2 * tipX + baseX) / 3;
      const jointY = (2 * tipY + baseY) / 3;
      const forkX = Math.max(16, Math.min(viewWidth - 16, jointX + direction * (20 + i * 2)));
      return {
        d: `M${baseX} ${baseY} Q${jointX} ${baseY - 3} ${tipX} ${tipY} M${jointX} ${jointY} q${direction * 17} -2 ${forkX - jointX} -15`,
        tipX,
        tipY,
        heavy: i % 3 === 0,
      };
    }),
  );
}

function isFoundation(id: BranchId) {
  return id === "linux" || id === "networks";
}

export function BasaltTree({ entries }: { entries: readonly BranchEntry[] }) {
  const treeEntries = entries.flatMap((entry) =>
    isTreeBranch(entry.branch.id) ? [{ ...entry, treeId: entry.branch.id }] : [],
  );
  const roots = treeEntries.filter(({ treeId }) => isFoundation(treeId));
  const upperBranches = treeEntries.filter(({ treeId }) => !isFoundation(treeId));
  const twigs = canopy(upperBranches.map(({ treeId }) => nodes[treeId]));
  const completed = new Set(entries.filter(({ state }) => state.kind === "completed").map(({ branch }) => branch.id));

  return (
    <figure className={styles.tree}>
      <div className={styles.illustration}>
        <svg className={styles.art} viewBox={`0 0 ${viewWidth} ${viewHeight}`} aria-hidden="true">
          <path className={styles.ridge} d="M22 386 96 365l50 6 65-32 64 32 68-14 40 14m97-3 57-18 54 14 46-33 42 17 42-9 77 29M17 461l129-7 92 8 103-8 76 8 83-7 104 5 102-8 97 5M118 480h118m298 0h151" />
          <path className={styles.ground} d="M56 433c102-9 174-48 293-53 191-9 318 36 416 46-137 16-243 23-385 18-158 7-265-4-324-11Z" />
          <path className={styles.crownMass} d="M48 291c7-30 27-43 50-54-12-29 1-59 35-63 7-34 40-59 80-50 13-38 59-60 103-50 39-66 105-53 132-29 41-15 93 3 114 33 51-14 103 12 111 53 73 8 85 43 70 72 26 19 39 61 11 77-37 25-92 24-141 21-33 23-88 46-141 24-24 28-83 29-112 9-35 22-97 17-123-5-67 19-146 11-172-15-28 3-44-11-17-23Z" />
          <g className={styles.twigs}>
            {twigs.map(({ d, tipX, tipY, heavy }, index) => (
              <g key={index}>
                <path d={d} strokeWidth={heavy ? 1.5 : 1} />
                <circle cx={tipX} cy={tipY} r={heavy ? 1.5 : 1} />
              </g>
            ))}
          </g>
          <path className={styles.trunk} d="M339 414c30-16 60-10 55-49-6-34-12-59-38-79 35 12 49 29 59 56 6-27 19-43 45-65-17 28-22 52-20 79 4 30 19 37 53 51-44 4-62-4-76-11-23 13-53 20-78 18Z" />
          <path className={styles.bark} d="M365 406c53-13 48-38 39-65m24-14c-11 38-1 67 44 76m-52-54c-3 32 5 37 13 43m-22-29c5 12 1 19-9 27" />
          {roots.map(({ treeId, state }) => (
            <path
              key={treeId}
              className={styles.limb}
              data-state={state.kind}
              pathLength={state.kind === "available" ? 1 : undefined}
              d={root(nodes[treeId])}
            />
          ))}
          {upperBranches.flatMap(({ branch, treeId, state }) =>
            branch.prerequisiteGroups.flatMap(({ anyOf }, groupIndex) =>
              anyOf.filter(isTreeBranch).map((id) => (
                <path
                  key={`${id}-${branch.id}-${groupIndex}`}
                  className={`${styles.limb} ${styles.dependency}`}
                  data-state={completed.has(id) ? state.kind : "locked"}
                  d={dependencyPath(nodes[id], nodes[treeId])}
                />
              )),
            ),
          )}
        </svg>
        <nav className={styles.treeNodes} aria-label="Ветки дерева">
          {treeEntries.map(({ branch, treeId, state, href, mapNumber }) => {
            const [x, y] = nodes[treeId];
            return (
              <a
                key={branch.id}
                href={href}
                className={styles.treeNode}
                data-state={state.kind}
                data-compact={mapNumber ? "" : undefined}
                style={{ left: `${100 * x / viewWidth}%`, top: `${100 * y / viewHeight}%` }}
                aria-label={`${mapNumber ? `${mapNumber}, ` : ""}${branch.title}. ${state.label}`}
              >
                <span className={styles.nodeMark} aria-hidden="true" />
                {mapNumber && <span className={styles.nodeNumber} aria-hidden="true">{mapNumber}</span>}
                <span className={styles.nodeTitle}>{branch.title}</span>
              </a>
            );
          })}
        </nav>
      </div>
      <figcaption className={styles.legend}>
        <a className={styles.numberKey} href="#directions">Номера в списке</a>
        <span><span className={styles.statusMark} data-state="available" aria-hidden="true" /> Доступна</span>
        <span><span className={styles.statusMark} data-state="locked" aria-hidden="true" /> Скоро</span>
      </figcaption>
    </figure>
  );
}
