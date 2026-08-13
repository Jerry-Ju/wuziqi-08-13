import { useEffect, useMemo, useState, type ReactNode } from "react";
import Board from "./components/Board";
import {
  CELLS,
  Cell,
  Move,
  Player,
  WinInfo,
  aiMove,
  coordName,
  idx,
  replayBoard,
  winRun,
} from "./game";
import { setSfxEnabled, sfx } from "./audio";

type Mode = "pvp" | "ai";
type Status = "playing" | "win" | "draw";
interface Scores {
  b: number;
  w: number;
  d: number;
}

const SCORE_KEY = "liuguang-yi-scores-v1";

function loadScores(): Scores {
  try {
    const raw = localStorage.getItem(SCORE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Scores>;
      return { b: p.b ?? 0, w: p.w ?? 0, d: p.d ?? 0 };
    }
  } catch {
    /* ignore */
  }
  return { b: 0, w: 0, d: 0 };
}

const fmtTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const MOTES = [
  { left: "7%", size: 5, dur: 19, delay: 0, op: 0.5 },
  { left: "21%", size: 3, dur: 24, delay: 4, op: 0.35 },
  { left: "37%", size: 4, dur: 17, delay: 9, op: 0.42 },
  { left: "55%", size: 3, dur: 26, delay: 2, op: 0.3 },
  { left: "71%", size: 6, dur: 21, delay: 7, op: 0.48 },
  { left: "85%", size: 4, dur: 18, delay: 12, op: 0.4 },
  { left: "94%", size: 3, dur: 23, delay: 5, op: 0.32 },
];

/* ---------- inline icons ---------- */
function Icon({ name, className = "h-4 w-4" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}
const PATHS = {
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  restart: (
    <>
      <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
      <path d="M21 3v5h-5" />
    </>
  ),
  soundOn: (
    <>
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </>
  ),
  soundOff: (
    <>
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="m22 9-6 6M16 9l6 6" />
    </>
  ),
  hash: <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />,
  trophy: (
    <>
      <path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0z" />
      <path d="M7 6H4a3 3 0 0 0 3 5M17 6h3a3 3 0 0 1-3 5" />
    </>
  ),
  tie: (
    <>
      <circle cx="9" cy="12" r="5.5" />
      <circle cx="15" cy="12" r="5.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
} as const;

function Logo() {
  return (
    <svg viewBox="0 0 44 44" className="h-10 w-10 sm:h-11 sm:w-11" aria-hidden>
      <defs>
        <radialGradient id="lg-b" cx="34%" cy="28%" r="75%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.75)" />
          <stop offset="35%" stopColor="rgba(150,170,200,0.25)" />
          <stop offset="100%" stopColor="rgba(10,14,22,0.9)" />
        </radialGradient>
        <radialGradient id="lg-p" cx="34%" cy="28%" r="75%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.95)" />
          <stop offset="35%" stopColor="rgba(255,170,205,0.6)" />
          <stop offset="100%" stopColor="rgba(190,40,115,0.65)" />
        </radialGradient>
      </defs>
      <circle cx="17" cy="17" r="12.5" fill="url(#lg-b)" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      <circle cx="28" cy="28" r="12.5" fill="url(#lg-p)" stroke="rgba(255,255,255,0.55)" strokeWidth="1" />
    </svg>
  );
}

/* ---------- small pieces ---------- */
function MiniStone({ p, className = "h-10 w-10" }: { p: Player; className?: string }) {
  return <div className={`mini-stone ${p === 1 ? "stone-black" : "stone-pink"} ${className}`} />;
}

function Chip({ icon, children }: { icon: keyof typeof PATHS; children: ReactNode }) {
  return (
    <span className="tnum inline-flex items-center gap-1.5 rounded-md border border-amber/15 bg-black/30 px-2.5 py-1.5 text-xs font-medium text-cream/85">
      <Icon name={icon} className="h-3.5 w-3.5 text-amber" />
      {children}
    </span>
  );
}

export default function App() {
  const [mode, setMode] = useState<Mode>("pvp");
  const [history, setHistory] = useState<Move[]>([]);
  const [status, setStatus] = useState<Status>("playing");
  const [win, setWin] = useState<WinInfo | null>(null);
  const [thinking, setThinking] = useState(false);
  const [scores, setScores] = useState<Scores>(loadScores);
  const [soundOn, setSoundOn] = useState(true);
  const [showNumbers, setShowNumbers] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [overlayDismissed, setOverlayDismissed] = useState(false);

  const board: Cell[] = useMemo(() => replayBoard(history), [history]);
  const turn: Player = history.length % 2 === 0 ? 1 : 2;
  const isAiTurn = mode === "ai" && turn === 2;
  const interactive = status === "playing" && !thinking && !isAiTurn;

  const nameOf = (p: Player) => (p === 1 ? "墨璃" : "粉璃");
  const subOf = (p: Player) =>
    p === 1 ? (mode === "ai" ? "玩家 · 执黑先行" : "黑方 · 先行") : mode === "ai" ? "电脑 · 执白后行" : "白方 · 后行";

  /* ------- effects ------- */
  useEffect(() => {
    setSfxEnabled(soundOn);
  }, [soundOn]);

  useEffect(() => {
    try {
      localStorage.setItem(SCORE_KEY, JSON.stringify(scores));
    } catch {
      /* ignore */
    }
  }, [scores]);

  const started = history.length > 0;
  useEffect(() => {
    if (status !== "playing" || !started) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [status, started]);

  /* ------- 落子 ------- */
  const commit = (r: number, c: number, p: Player) => {
    if (status !== "playing" || board[idx(r, c)] !== 0) return;
    const nb = board.slice();
    nb[idx(r, c)] = p;
    const nh = [...history, { r, c, p }];
    setHistory(nh);
    sfx.place(nh.length, p === 2);
    const run = winRun(nb, r, c);
    if (run) {
      setStatus("win");
      setWin(run);
      setOverlayDismissed(false);
      setScores((s) => ({ ...s, [p === 1 ? "b" : "w"]: (p === 1 ? s.b : s.w) + 1 }));
      window.setTimeout(() => sfx.win(), 260);
    } else if (nh.length === CELLS) {
      setStatus("draw");
      setOverlayDismissed(false);
      setScores((s) => ({ ...s, d: s.d + 1 }));
      window.setTimeout(() => sfx.draw(), 220);
    }
  };

  const play = (r: number, c: number) => {
    if (!interactive) return;
    commit(r, c, turn);
  };

  /* ------- AI ------- */
  useEffect(() => {
    if (!(mode === "ai" && status === "playing" && turn === 2)) return;
    setThinking(true);
    const t = window.setTimeout(() => {
      const [r, c] = aiMove(board, 2);
      setThinking(false);
      commit(r, c, 2);
    }, 480 + Math.random() * 420);
    return () => {
      window.clearTimeout(t);
      setThinking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, turn, history]);

  /* ------- 操作 ------- */
  const restart = () => {
    setHistory([]);
    setStatus("playing");
    setWin(null);
    setThinking(false);
    setElapsed(0);
    setOverlayDismissed(false);
    sfx.ui();
  };

  const changeMode = (m: Mode) => {
    if (m === mode) return;
    setMode(m);
    restart();
  };

  const undo = () => {
    if (status !== "playing" || thinking || history.length === 0) return;
    const k = mode === "ai" ? Math.min(history.length, 2) : 1;
    setHistory(history.slice(0, history.length - k));
    sfx.undo();
  };

  const undoDisabled = status !== "playing" || thinking || history.length === 0;

  /* ------- 文案 ------- */
  const statusLabel =
    status === "win"
      ? "对局结果"
      : status === "draw"
        ? "对局结果"
        : thinking
          ? "电脑思考中"
          : "轮到落子";
  const statusMain =
    status === "win"
      ? `${nameOf(win!.player)} 获胜`
      : status === "draw"
        ? "平局收枰"
        : thinking
          ? "粉璃 · 运筹"
          : `${nameOf(turn)} 落子`;

  const logEntries = useMemo(
    () => history.map((m, i) => ({ m, n: i + 1 })).reverse(),
    [history],
  );

  return (
    <div className="scene-bg relative min-h-dvh overflow-hidden">
      {/* 环境背景 */}
      <div className="glow-blob glow-a" style={{ width: 580, height: 580, left: -170, top: -150 }} />
      <div className="glow-blob glow-b" style={{ width: 640, height: 640, right: -190, bottom: -220 }} />
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {MOTES.map((mt, i) => (
          <span
            key={i}
            className="mote"
            style={{
              left: mt.left,
              width: mt.size,
              height: mt.size,
              opacity: mt.op,
              animationDuration: `${mt.dur}s`,
              animationDelay: `${mt.delay}s`,
            }}
          />
        ))}
      </div>
      <div className="noise-layer" />

      <div className="relative z-10 mx-auto max-w-[1180px] px-4 py-5 sm:px-6 lg:py-7">
        {/* 顶栏 */}
        <header className="rise flex items-center justify-between gap-4 pb-5 lg:pb-7">
          <div className="flex items-center gap-3">
            <Logo />
            <div>
              <h1 className="title-shimmer font-disp text-[26px] leading-tight tracking-wide sm:text-3xl">
                琉光弈
              </h1>
              <p className="text-[11px] tracking-[0.28em] text-creamdim sm:text-xs">
                玻璃棋子 · 五连制胜
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="icon-btn flex h-9 w-9 items-center justify-center rounded-lg"
              data-on={String(showNumbers)}
              title={showNumbers ? "关闭手数显示" : "显示手数"}
              aria-label="切换手数显示"
              onClick={() => {
                setShowNumbers((v) => !v);
                sfx.ui();
              }}
            >
              <Icon name="hash" />
            </button>
            <button
              className="icon-btn flex h-9 w-9 items-center justify-center rounded-lg"
              data-on={String(soundOn)}
              title={soundOn ? "关闭音效" : "开启音效"}
              aria-label="切换音效"
              onClick={() => {
                setSoundOn((v) => {
                  setSfxEnabled(!v);
                  if (!v) sfx.ui();
                  return !v;
                });
              }}
            >
              <Icon name={soundOn ? "soundOn" : "soundOff"} />
            </button>
          </div>
        </header>

        <main className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-8">
          {/* 棋盘区 */}
          <section className="rise" style={{ animationDelay: "0.08s" }}>
            <div className="mx-auto mb-4 flex w-full max-w-[620px] items-end justify-between gap-3 lg:max-w-[min(100%,calc(100dvh-235px))]">
              <div>
                <p className="mb-0.5 text-[11px] font-medium tracking-[0.3em] text-creamdim">
                  {statusLabel}
                </p>
                <h2 className="font-disp flex items-center gap-3 text-[26px] leading-none text-cream sm:text-3xl">
                  {status === "playing" && (
                    <span
                      className="turn-dot inline-block h-3 w-3 rounded-full"
                      style={{
                        background:
                          turn === 1
                            ? "radial-gradient(circle at 35% 30%, #cfd8e6, #181d26 70%)"
                            : "radial-gradient(circle at 35% 30%, #ffe3f0, #e0447f 75%)",
                        boxShadow: turn === 1 ? "0 0 10px rgba(160,180,210,0.5)" : "0 0 12px rgba(244,114,166,0.65)",
                      }}
                    />
                  )}
                  {statusMain}
                  {thinking && (
                    <span className="flex translate-y-[-2px] gap-1">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="think-dot inline-block h-1.5 w-1.5 rounded-full bg-rose"
                          style={{ animationDelay: `${i * 0.16}s` }}
                        />
                      ))}
                    </span>
                  )}
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Chip icon="hash">第 {history.length} 手</Chip>
                <Chip icon="clock">{fmtTime(elapsed)}</Chip>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[620px] lg:max-w-[min(100%,calc(100dvh-235px))]">
              <Board
                board={board}
                history={history}
                win={win}
                turn={turn}
                interactive={interactive}
                showNumbers={showNumbers}
                onPlay={play}
              />
              <p className="mt-3 text-center text-xs leading-relaxed text-creamdim">
                点击交叉点落子 · 黑先白后 · 横竖斜先成五连者胜
                <span className="mx-1.5 text-amber/60">|</span>
                纵列 A–O · 横行 1–15
              </p>
            </div>
          </section>

          {/* 侧栏 */}
          <aside className="rise flex flex-col gap-4" style={{ animationDelay: "0.16s" }}>
            {/* 模式切换 */}
            <div className="seg flex rounded-lg p-1">
              {(
                [
                  ["pvp", "双人对弈"],
                  ["ai", "人机对弈"],
                ] as Array<[Mode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  className="seg-item flex-1 rounded-md px-3 py-2 text-sm font-semibold"
                  data-active={String(mode === m)}
                  onClick={() => changeMode(m)}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 双方棋手 */}
            {([1, 2] as Player[]).map((p) => {
              const active = status === "playing" && turn === p;
              const count = history.filter((m) => m.p === p).length;
              const lastMove = [...history].reverse().find((m) => m.p === p);
              const isThinking = thinking && p === 2;
              return (
                <div
                  key={p}
                  className="player-card rounded-lg border border-white/[0.07] bg-white/[0.03] px-4 py-3.5"
                  data-active={String(active)}
                  data-player={String(p)}
                >
                  <div className="flex items-center gap-3.5">
                    <MiniStone p={p} className="h-11 w-11 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="font-disp text-xl text-cream">{nameOf(p)}</span>
                        <span className="text-[11px] text-creamdim">{subOf(p)}</span>
                      </div>
                      <div className="mt-0.5 h-4 text-xs">
                        {isThinking ? (
                          <span className="flex items-center gap-1 text-rose">
                            思考中
                            {[0, 1, 2].map((i) => (
                              <span
                                key={i}
                                className="think-dot inline-block h-1 w-1 rounded-full bg-rose"
                                style={{ animationDelay: `${i * 0.16}s` }}
                              />
                            ))}
                          </span>
                        ) : active ? (
                          <span className={p === 1 ? "text-amberbright" : "text-rosebright"}>
                            ● 等待落子
                          </span>
                        ) : (
                          <span className="text-creamdim/70">
                            {status === "win" && win?.player === p ? "本局胜者" : "待命"}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="tnum font-disp text-2xl leading-none text-cream">{count}</div>
                      <div className="mt-1 text-[10px] tracking-wider text-creamdim">
                        {lastMove ? `落于 ${coordName(lastMove.r, lastMove.c)}` : "尚未落子"}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* 战绩 */}
            <div className="panel-card rounded-lg px-4 py-3.5">
              <p className="mb-2.5 text-[11px] font-medium tracking-[0.25em] text-creamdim">
                战绩 · 本机存档
              </p>
              <div className="grid grid-cols-3 items-center gap-2 text-center">
                <div>
                  <div className="tnum font-disp text-[26px] leading-none text-amberbright">
                    {scores.b}
                  </div>
                  <div className="mt-1 text-[11px] text-creamdim">墨璃胜</div>
                </div>
                <div className="border-x border-white/[0.06]">
                  <div className="tnum font-disp text-[26px] leading-none text-cream/70">
                    {scores.d}
                  </div>
                  <div className="mt-1 text-[11px] text-creamdim">平局</div>
                </div>
                <div>
                  <div className="tnum font-disp text-[26px] leading-none text-rosebright">
                    {scores.w}
                  </div>
                  <div className="mt-1 text-[11px] text-creamdim">粉璃胜</div>
                </div>
              </div>
            </div>

            {/* 操作 */}
            <div className="flex gap-2.5">
              <button className="btn-ghost flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold" disabled={undoDisabled} onClick={undo}>
                <Icon name="undo" />
                悔棋
              </button>
              <button className="btn-primary flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold" onClick={restart}>
                <Icon name="restart" className="h-4 w-4" />
                重新开局
              </button>
            </div>

            {/* 棋谱 */}
            <div className="panel-card rounded-lg px-4 py-3.5">
              <p className="mb-2 text-[11px] font-medium tracking-[0.25em] text-creamdim">
                棋谱 · 最新在前
              </p>
              {logEntries.length === 0 ? (
                <p className="py-3 text-center text-xs text-creamdim/70">
                  尚无棋着 — {mode === "ai" ? "你执墨璃,请先行" : "墨璃先行"}
                </p>
              ) : (
                <div className="log-scroll max-h-[168px] overflow-y-auto pr-1">
                  {logEntries.map(({ m, n }) => (
                    <div
                      key={n}
                      className={`grid grid-cols-[2.4rem_1.1rem_1fr] items-center border-b border-white/[0.05] py-[5px] text-[13px] last:border-b-0 ${
                        n === history.length ? "text-amberbright" : "text-cream/80"
                      }`}
                    >
                      <span className="tnum text-creamdim">#{n}</span>
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{
                          background:
                            m.p === 1
                              ? "radial-gradient(circle at 35% 30%, #aab6c8, #10141c 75%)"
                              : "radial-gradient(circle at 35% 30%, #ffd7e8, #e0447f 78%)",
                          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.35)",
                        }}
                      />
                      <span className="tnum font-medium">
                        {nameOf(m.p)} · {coordName(m.r, m.c)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </main>
      </div>

      {/* 终局浮层 */}
      {status !== "playing" && !overlayDismissed && (
        <div
          className="overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setOverlayDismissed(true)}
        >
          <div
            className="glass-card card-in w-full max-w-md rounded-xl px-8 py-9 text-center"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {status === "win" ? (
              <>
                <div className="relative mx-auto mb-5 h-20 w-20">
                  <MiniStone p={win!.player} className="h-20 w-20" />
                  <span className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-b from-amberbright to-amber text-bark-950 shadow-lg">
                    <Icon name="trophy" className="h-4.5 w-4.5" />
                  </span>
                </div>
                <h2 className="font-disp text-4xl text-cream">
                  {nameOf(win!.player)}
                  <span className={win!.player === 1 ? "text-amberbright" : "text-rosebright"}> 获胜</span>
                </h2>
                <p className="mt-2 text-sm text-creamdim">
                  第 {history.length} 手五连贯通 · 用时 {fmtTime(elapsed)}
                  {mode === "ai" && win!.player === 2 ? " · 电脑略胜一筹" : mode === "ai" ? " · 恭喜拿下电脑" : ""}
                </p>
              </>
            ) : (
              <>
                <div className="mx-auto mb-5 flex w-max items-center">
                  <MiniStone p={1} className="h-14 w-14" />
                  <MiniStone p={2} className="-ml-4 h-14 w-14" />
                </div>
                <h2 className="font-disp text-4xl text-cream">平局收枰</h2>
                <p className="mt-2 text-sm text-creamdim">
                  棋盘已满 · 用时 {fmtTime(elapsed)} · 势均力敌
                </p>
              </>
            )}
            <div className="mt-7 flex justify-center gap-3">
              <button className="btn-ghost rounded-lg px-5 py-2.5 text-sm font-semibold" onClick={() => setOverlayDismissed(true)}>
                回看棋局
              </button>
              <button className="btn-primary rounded-lg px-6 py-2.5 text-sm font-bold" onClick={restart}>
                再来一局
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
