import { useCallback, useRef, useState } from "react";
import { Cell, Move, Player, SIZE, WinInfo, idx } from "../game";

/* 棋盘几何:viewBox 640,边距 40,格距 40 */
const M = 40;
const CELL = 40;
const VB = 640;
const pct = (i: number) => ((M + i * CELL) / VB) * 100;
const STONE_W = 5.8; // % of board

interface BoardProps {
  board: Cell[];
  history: Move[];
  win: WinInfo | null;
  turn: Player;
  interactive: boolean;
  showNumbers: boolean;
  onPlay: (r: number, c: number) => void;
}

const COLS = Array.from({ length: SIZE }, (_, i) => String.fromCharCode(65 + i));

export default function Board({ board, history, win, turn, interactive, showNumbers, onPlay }: BoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);

  const locate = useCallback((clientX: number, clientY: number): [number, number] | null => {
    const el = ref.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * VB;
    const y = ((clientY - rect.top) / rect.height) * VB;
    const c = Math.round((x - M) / CELL);
    const r = Math.round((y - M) / CELL);
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return null;
    if (Math.abs(x - (M + c * CELL)) > 19 || Math.abs(y - (M + r * CELL)) > 19) return null;
    return [r, c];
  }, []);

  const last = history.length > 0 ? history[history.length - 1] : null;

  const gridLines = [];
  for (let i = 0; i < SIZE; i++) {
    const v = M + i * CELL;
    gridLines.push(
      <line key={`v${i}`} x1={v} y1={M} x2={v} y2={VB - M} stroke="#6b431f" strokeOpacity={i === 0 || i === SIZE - 1 ? 0.9 : 0.62} strokeWidth={i === 0 || i === SIZE - 1 ? 2 : 1.2} />,
      <line key={`h${i}`} x1={M} y1={v} x2={VB - M} y2={v} stroke="#6b431f" strokeOpacity={i === 0 || i === SIZE - 1 ? 0.9 : 0.62} strokeWidth={i === 0 || i === SIZE - 1 ? 2 : 1.2} />,
    );
  }
  const stars: Array<[number, number]> = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]];

  return (
    <div className="wood-frame rounded-xl p-[2.6%] sm:p-[2.4%]">
      <div
        ref={ref}
        role="application"
        aria-label="五子棋棋盘"
        className="wood-surface relative aspect-square w-full touch-none overflow-hidden rounded-lg select-none"
        style={{ containerType: "inline-size", cursor: interactive ? "pointer" : "default" }}
        onPointerMove={(e) => interactive && setHover(locate(e.clientX, e.clientY))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          if (!interactive) return;
          const p = locate(e.clientX, e.clientY);
          if (p) onPlay(p[0], p[1]);
        }}
      >
        {/* 网格 / 星位 / 坐标 */}
        <svg viewBox={`0 0 ${VB} ${VB}`} className="absolute inset-0 h-full w-full">
          {gridLines}
          {stars.map(([r, c]) => (
            <circle key={`s${r}-${c}`} cx={M + c * CELL} cy={M + r * CELL} r={4.6} fill="#5a381a" />
          ))}
          {COLS.map((ch, i) => (
            <text key={`bc${ch}`} x={M + i * CELL} y={VB - 14} textAnchor="middle" fontSize={15} fontWeight={600} fill="rgba(74,42,10,0.8)" fontFamily="var(--font-body)">
              {ch}
            </text>
          ))}
          {Array.from({ length: SIZE }, (_, i) => (
            <text key={`rl${i}`} x={17} y={M + i * CELL + 5} textAnchor="middle" fontSize={15} fontWeight={600} fill="rgba(74,42,10,0.8)" fontFamily="var(--font-body)">
              {SIZE - i}
            </text>
          ))}
        </svg>

        {/* 落子涟漪 */}
        {last && !win && (
          <div
            key={`rip${history.length}`}
            className="ripple"
            style={{ left: `${pct(last.c)}%`, top: `${pct(last.r)}%`, color: last.p === 1 ? "rgba(30,34,44,0.7)" : "#e0447f" }}
          />
        )}

        {/* 棋子 */}
        {history.map((m, i) => {
          const isLast = i === history.length - 1;
          const inWin = win?.cells.includes(idx(m.r, m.c)) ?? false;
          return (
            <div
              key={i}
              className={[
                "stone aspect-square",
                m.p === 1 ? "stone-black" : "stone-pink",
                isLast && !win ? "stone-drop" : "",
                inWin ? "stone-win" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{
                left: `${pct(m.c)}%`,
                top: `${pct(m.r)}%`,
                width: `${STONE_W}%`,
                color: m.p === 1 ? "#ffd27a" : "#ff9ec7",
              }}
            >
              {showNumbers && (
                <span className={`stone-num ${m.p === 1 ? "stone-num-on-black" : "stone-num-on-pink"}`}>{i + 1}</span>
              )}
              {isLast && !win && !showNumbers && (
                <span className="last-dot" style={{ background: m.p === 1 ? "#ffd27a" : "#7e0f47" }} />
              )}
            </div>
          );
        })}

        {/* 悬停预览 */}
        {interactive && hover && board[idx(hover[0], hover[1])] === 0 && (
          <div
            className={`stone stone-ghost aspect-square ${turn === 1 ? "stone-black" : "stone-pink"}`}
            style={{ left: `${pct(hover[1])}%`, top: `${pct(hover[0])}%`, width: `${STONE_W}%` }}
          />
        )}

        {/* 胜利连线 */}
        {win && (
          <svg viewBox={`0 0 ${VB} ${VB}`} className="pointer-events-none absolute inset-0 h-full w-full">
            <line
              className="win-line"
              x1={M + win.a[1] * CELL}
              y1={M + win.a[0] * CELL}
              x2={M + win.b[1] * CELL}
              y2={M + win.b[0] * CELL}
              pathLength={1}
              stroke={win.player === 1 ? "#ffd27a" : "#ff7ab8"}
              strokeWidth={5.5}
              strokeLinecap="round"
              opacity={0.92}
              style={{ color: win.player === 1 ? "#ffd27a" : "#ff7ab8" }}
            />
          </svg>
        )}
      </div>
    </div>
  );
}
