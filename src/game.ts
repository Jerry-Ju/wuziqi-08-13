export type Player = 1 | 2; // 1 = 黑(墨璃)  2 = 白(粉璃)
export type Cell = 0 | Player;

export const SIZE = 15;
export const CELLS = SIZE * SIZE;

export interface Move {
  r: number;
  c: number;
  p: Player;
}

export interface WinInfo {
  player: Player;
  cells: number[];
  a: [number, number]; // 连线端点(行,列)
  b: [number, number];
}

export const idx = (r: number, c: number) => r * SIZE + c;
export const inBoard = (r: number, c: number) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

export const other = (p: Player): Player => (p === 1 ? 2 : 1);

export function replayBoard(history: Move[]): Cell[] {
  const b: Cell[] = Array(CELLS).fill(0);
  for (const m of history) b[idx(m.r, m.c)] = m.p;
  return b;
}

/** 标准坐标记号:列 A–O,行 15–1 */
export function coordName(r: number, c: number): string {
  return `${String.fromCharCode(65 + c)}${SIZE - r}`;
}

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** 返回按方向排序的完整连珠(≥5)以及两端坐标 */
export function winRun(board: Cell[], r: number, c: number): WinInfo | null {
  const p = board[idx(r, c)];
  if (!p) return null;
  for (const [dr, dc] of DIRS) {
    const line: Array<[number, number]> = [[r, c]];
    const ends: Array<[number, number]> = [];
    for (const s of [1, -1] as const) {
      let nr = r + dr * s;
      let nc = c + dc * s;
      while (inBoard(nr, nc) && board[idx(nr, nc)] === p) {
        if (s === 1) line.push([nr, nc]);
        else line.unshift([nr, nc]);
        nr += dr * s;
        nc += dc * s;
      }
      ends.push([nr, nc]);
    }
    if (line.length >= 5) {
      return {
        player: p,
        cells: line.map(([rr, cc]) => idx(rr, cc)),
        a: line[0],
        b: line[line.length - 1],
      };
    }
  }
  return null;
}

/* ---------------- AI ---------------- */

const WIN_SCORE = 10_000_000;

function shapeScore(n: number, open: number): number {
  if (n >= 5) return WIN_SCORE;
  if (open === 0) return 0;
  switch (n) {
    case 4:
      return open === 2 ? 1_000_000 : 60_000;
    case 3:
      return open === 2 ? 52_000 : 950;
    case 2:
      return open === 2 ? 720 : 95;
    default:
      return open === 2 ? 32 : 6;
  }
}

/** 假设 p 落在 (r,c),评估该点四方向棋型总分 */
function pointScore(board: Cell[], r: number, c: number, p: Player): number {
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let n = 1;
    let open = 0;
    for (const s of [1, -1] as const) {
      let nr = r + dr * s;
      let nc = c + dc * s;
      while (inBoard(nr, nc) && board[idx(nr, nc)] === p) {
        n++;
        nr += dr * s;
        nc += dc * s;
      }
      if (inBoard(nr, nc) && board[idx(nr, nc)] === 0) open++;
    }
    total += shapeScore(n, open);
  }
  return total;
}

function hasNeighbor(board: Cell[], r: number, c: number, dist: number): boolean {
  for (let dr = -dist; dr <= dist; dr++) {
    for (let dc = -dist; dc <= dist; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (inBoard(nr, nc) && board[idx(nr, nc)] !== 0) return true;
    }
  }
  return false;
}

/** 启发式选点:进攻 ×1.1 + 防守,胜/防冲四加权,中心微偏好 */
export function aiMove(board: Cell[], me: Player): [number, number] {
  const opp = other(me);
  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[idx(r, c)] === 0 && hasNeighbor(board, r, c, 2)) candidates.push([r, c]);
    }
  }
  const mid = (SIZE - 1) / 2;
  if (candidates.length === 0) return [mid, mid];

  let best: [number, number] = candidates[0];
  let bestScore = -Infinity;
  for (const [r, c] of candidates) {
    const atk = pointScore(board, r, c, me);
    const def = pointScore(board, r, c, opp);
    let s = atk * 1.1 + def;
    if (atk >= WIN_SCORE) s += 1e12; // 自己能成五连
    else if (def >= WIN_SCORE) s += 6e11; // 必须挡对方成五
    else if (atk >= 1_000_000) s += 4e11; // 自己冲四
    else if (def >= 1_000_000) s += 2.5e11; // 挡对方活四
    s += (14 - (Math.abs(r - mid) + Math.abs(c - mid))) * 2;
    s += Math.random() * 8;
    if (s > bestScore) {
      bestScore = s;
      best = [r, c];
    }
  }
  return best;
}
