import { useEffect, useRef, useState } from 'react';
import { ProjectZomboidEngine } from './game/engine';
import { BEST_KEY, HudSnapshot, WEAPONS, formatScore, readStore } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'MENU',
  hp: 100,
  maxHp: 100,
  stamina: 100,
  wave: 1,
  remaining: 0,
  waveBreak: 0,
  score: 0,
  bestScore: parseInt(readStore(BEST_KEY, '0'), 10) || 0,
  isNewRecord: false,
  kills: 0,
  comboMult: 1,
  comboMax: 1,
  comboTimer: 0,
  weaponIdx: 0,
  weapons: WEAPONS.map((w) => ({
    id: w.id,
    key: w.key,
    name: w.name,
    ammo: w.mag,
    reserve: w.reserveInit,
    unlocked: w.unlockedAtWave === 1,
    unlockedAtWave: w.unlockedAtWave,
  })),
  buffs: [],
  muted: false,
  camMode: 'ISO',
  banner: { title: '', sub: '', visible: false },
  touchMode: false,
};

function MuteSvg({ muted }: { muted: boolean }) {
  return muted ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <line x1="23" y1="9" x2="17" y2="15" />
      <line x1="17" y1="9" x2="23" y2="15" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ProjectZomboidEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const mount = mountRef.current;
    const overlay = overlayRef.current;
    if (!mount || !overlay) return;

    const engine = new ProjectZomboidEngine(mount, overlay, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const hpPct = Math.max(0, Math.min(1, hud.hp / hud.maxHp));
  const hpGradient =
    hpPct > 0.55
      ? 'linear-gradient(90deg, #059669, #10b981)'
      : hpPct > 0.28
        ? 'linear-gradient(90deg, #d97706, #f59e0b)'
        : 'linear-gradient(90deg, #dc2626, #ef4444)';
  const hpLabel = hpPct > 0.55 ? 'HEALTH' : hpPct > 0.28 ? 'HURT' : 'CRITICAL';

  const iconBtnCls =
    'inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded border border-slate-400/35 bg-[rgba(12,16,21,0.82)] text-slate-200 transition hover:border-amber-500/80 hover:bg-slate-800 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c131d]">
      {/* Isolated WebGL Three.js Container */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" aria-label="Project Zomboid 3D game arena" />

      {/* Lightweight 2D Projection Canvas (popups, reload bar, vignette, touch sticks) */}
      <canvas ref={overlayRef} className="pointer-events-none fixed inset-0 z-10" />

      {/* Menu Mute Button */}
      {hud.phase === 'MENU' && (
        <div className="fixed top-4 right-4 z-50">
          <button
            type="button"
            className={iconBtnCls}
            title="Toggle Sound (M)"
            aria-label="Toggle Sound"
            onClick={() => engineRef.current?.toggleMute()}
          >
            <MuteSvg muted={hud.muted} />
          </button>
        </div>
      )}

      {/* Active Gameplay HUD (low-occlusion, pointer-events: none wrapper, no backdrop-filter) */}
      {(hud.phase === 'PLAYING' || hud.phase === 'PAUSED') && (
        <div
          className="pointer-events-none fixed inset-0 z-20"
          style={{
            padding:
              'max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            {/* Top-Left: Health / Stamina / Active Buffs */}
            <div className="flex min-w-[132px] flex-col gap-1.5 sm:min-w-[172px]">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between text-[11px] font-bold tracking-[0.08em] text-slate-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                  <span>{hpLabel}</span>
                  <span className="tabular">
                    {Math.ceil(hud.hp)}/{hud.maxHp}
                  </span>
                </div>
                <div className="h-[10px] w-[132px] overflow-hidden rounded-[3px] border border-slate-400/40 bg-[rgba(12,16,21,0.82)] shadow-md sm:w-[176px]">
                  <div
                    className="h-full transition-[width] duration-100 ease-linear"
                    style={{ width: `${hpPct * 100}%`, background: hpGradient }}
                  />
                </div>
              </div>
              <div className="h-[5px] w-[104px] overflow-hidden rounded-[3px] border border-slate-400/25 bg-[rgba(12,16,21,0.82)] sm:w-[140px]">
                <div
                  className="h-full transition-[width] duration-100 ease-linear"
                  style={{
                    width: `${Math.max(0, Math.min(100, hud.stamina))}%`,
                    background: 'linear-gradient(90deg, #94a3b8, #e2e8f0)',
                  }}
                />
              </div>
              {hud.buffs.length > 0 && (
                <div className="mt-0.5 flex flex-wrap gap-1.5">
                  {hud.buffs.map((b) => (
                    <span
                      key={b.id}
                      className="tabular rounded-[3px] border bg-[rgba(12,16,21,0.86)] px-1.5 py-0.5 text-[10px] font-bold tracking-[0.06em]"
                      style={{ color: b.color, borderColor: b.border }}
                    >
                      {b.label} {b.time.toFixed(1)}s
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Top-Center: Wave Readout */}
            <div className="text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              <div className="font-display text-[15px] leading-none tracking-[0.14em] text-amber-400 sm:text-[18px]">
                WAVE {String(hud.wave).padStart(2, '0')}
              </div>
              <div className="tabular mt-1 text-[11px] tracking-[0.08em] text-slate-200/90">
                {hud.waveBreak > 0 ? `NEXT IN ${Math.ceil(hud.waveBreak)}S` : `${hud.remaining} INFECTED`}
              </div>
            </div>

            {/* Top-Right: Score + Best + Controls */}
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-start gap-2.5">
                <div className="text-right drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                  <div className="tabular text-[19px] leading-none font-extrabold tracking-[0.04em] text-slate-50 sm:text-[26px]">
                    {formatScore(hud.score)}
                  </div>
                  <div className="tabular mt-0.5 text-[10px] tracking-[0.08em] text-slate-300/85">
                    BEST {formatScore(hud.bestScore)}
                  </div>
                </div>
                <div className="pointer-events-auto flex gap-1.5">
                  <button
                    type="button"
                    className={`${iconBtnCls} px-1 text-[10px] font-bold tracking-wider`}
                    title="Camera Angle (C)"
                    aria-label="Switch Camera Angle"
                    onClick={() => engineRef.current?.cycleCamera()}
                  >
                    {hud.camMode}
                  </button>
                  <button
                    type="button"
                    className={iconBtnCls}
                    title="Pause (P / Esc)"
                    aria-label="Pause Game"
                    onClick={() => {
                      if (hud.phase === 'PLAYING') engineRef.current?.setPhase('PAUSED');
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className={iconBtnCls}
                    title="Toggle Sound (M)"
                    aria-label="Toggle Sound"
                    onClick={() => engineRef.current?.toggleMute()}
                  >
                    <MuteSvg muted={hud.muted} />
                  </button>
                </div>
              </div>
              {hud.comboMult > 1 && hud.comboTimer > 0 && (
                <div className="font-display inline-flex items-center rounded-[3px] border border-amber-500/70 bg-amber-600/25 px-2 py-0.5 text-[12px] tracking-[0.06em] text-amber-300 shadow">
                  x{hud.comboMult} COMBO
                </div>
              )}
            </div>
          </div>

          {/* Bottom-Center: Compact Weapon Hotbar */}
          <div
            className="pointer-events-auto fixed left-1/2 flex -translate-x-1/2 gap-1.5"
            style={{ bottom: 'max(10px, env(safe-area-inset-bottom))' }}
          >
            {hud.weapons.map((w, idx) => {
              const active = idx === hud.weaponIdx;
              const locked = !w.unlocked;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hud.phase === 'PLAYING') engineRef.current?.selectWeapon(idx);
                  }}
                  className={`flex min-w-[58px] cursor-pointer flex-col gap-0.5 rounded border px-2 py-1 text-left transition sm:min-w-[74px] ${
                    active
                      ? '-translate-y-0.5 border-amber-400 bg-slate-800/95 text-slate-50 shadow-lg'
                      : locked
                        ? 'cursor-default border-slate-400/20 bg-[rgba(12,16,21,0.72)] text-slate-400/50'
                        : 'border-slate-400/30 bg-[rgba(12,16,21,0.84)] text-slate-300 hover:border-amber-500/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-[9px] font-bold tracking-[0.08em]">
                    <span className="opacity-75">{w.key}</span>
                    <span className="hidden sm:inline">{w.name}</span>
                  </div>
                  <div className="tabular text-[11px] leading-tight font-bold whitespace-nowrap">
                    {locked ? `W${w.unlockedAtWave}` : `${w.ammo}/${w.reserve === Infinity ? '∞' : w.reserve}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Center Dynamic Wave / Event Banner */}
      <div
        className={`pointer-events-none fixed left-1/2 top-[20%] z-25 -translate-x-1/2 text-center transition-all duration-300 ${
          hud.banner.visible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
        }`}
        aria-live="polite"
      >
        <div className="font-display text-[clamp(24px,4.4vw,40px)] leading-tight tracking-[0.16em] text-amber-400 drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]">
          {hud.banner.title}
        </div>
        {hud.banner.sub && (
          <div className="mt-1 text-[clamp(11px,1.8vw,13px)] font-semibold tracking-[0.16em] text-slate-200 uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
            {hud.banner.sub}
          </div>
        )}
      </div>

      {/* Mobile Touch Controls */}
      {hud.touchMode && hud.phase === 'PLAYING' && (
        <div
          className="fixed right-4 z-30 flex flex-col items-end gap-2.5"
          style={{ bottom: 'max(62px, calc(env(safe-area-inset-bottom) + 54px))' }}
        >
          <div className="flex gap-2.5">
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                engineRef.current?.triggerReload();
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                engineRef.current?.triggerReload();
              }}
              className="flex h-[56px] w-[56px] items-center justify-center rounded-full border border-slate-200/40 bg-[rgba(15,23,42,0.82)] text-[10px] font-extrabold tracking-wider text-slate-50 shadow-lg active:scale-95"
            >
              RLD
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                engineRef.current?.triggerShove();
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                engineRef.current?.triggerShove();
              }}
              className="flex h-[56px] w-[56px] items-center justify-center rounded-full border border-slate-200/40 bg-[rgba(15,23,42,0.82)] text-[10px] font-extrabold tracking-wider text-slate-50 shadow-lg active:scale-95"
            >
              SHOVE
            </button>
          </div>
          <button
            type="button"
            onTouchStart={(e) => {
              e.preventDefault();
              engineRef.current?.triggerDash();
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              engineRef.current?.triggerDash();
            }}
            className="flex h-[64px] w-[64px] items-center justify-center rounded-full border-2 border-amber-400/80 bg-[rgba(217,119,6,0.45)] text-[10px] font-extrabold tracking-wider text-white shadow-lg active:scale-95"
          >
            DASH
          </button>
        </div>
      )}

      {/* Title Screen over live orbiting 3D crossroads */}
      {hud.phase === 'MENU' && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-center p-6"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(12,19,29,0.28) 0%, rgba(8,12,18,0.68) 70%, rgba(5,7,11,0.9) 100%)',
          }}
        >
          <div className="flex max-w-[580px] flex-col items-center gap-4 text-center">
            <div className="text-[11px] font-bold tracking-[0.3em] text-amber-400 uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              Knox County Quarantine · 3D
            </div>

            {/* Bespoke inline SVG Title Lockup */}
            <svg viewBox="0 0 600 132" className="w-[min(92vw,520px)] drop-shadow-[0_8px_28px_rgba(0,0,0,0.95)]" aria-label="Project Zomboid">
              <defs>
                <linearGradient id="pzSteel" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#cbd5e1" />
                </linearGradient>
                <linearGradient id="pzBlood" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f87171" />
                  <stop offset="100%" stopColor="#b91c1c" />
                </linearGradient>
              </defs>
              <line x1="120" y1="16" x2="480" y2="16" stroke="rgba(245,158,11,0.55)" strokeWidth="2" />
              <text
                x="300"
                y="62"
                textAnchor="middle"
                fill="url(#pzSteel)"
                fontFamily="Arial Black, Impact, system-ui, sans-serif"
                fontSize="50"
                fontWeight="900"
                letterSpacing="7"
              >
                PROJECT
              </text>
              <text
                x="300"
                y="116"
                textAnchor="middle"
                fill="url(#pzBlood)"
                fontFamily="Arial Black, Impact, system-ui, sans-serif"
                fontSize="58"
                fontWeight="900"
                letterSpacing="8"
              >
                ZOMBOID
              </text>
            </svg>

            <div className="flex flex-wrap items-center justify-center gap-2.5 text-[12px] tracking-[0.08em] text-slate-200/85">
              <span className="tabular">BEST {formatScore(hud.bestScore)}</span>
              <span aria-hidden="true">·</span>
              <span>5 Infected Types</span>
              <span aria-hidden="true">·</span>
              <span>4 Weapons</span>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.startNewGame()}
              className="font-display mt-2 cursor-pointer rounded border border-red-300/50 bg-gradient-to-b from-red-500 to-red-700 px-10 py-3.5 text-[16px] tracking-[0.16em] text-white shadow-[0_8px_24px_rgba(185,28,28,0.5)] transition hover:-translate-y-0.5 hover:from-red-400 hover:to-red-600 active:scale-95"
            >
              PLAY
            </button>

            <div className="mt-2 max-w-[500px] text-[12px] leading-relaxed text-slate-300/85">
              <strong className="text-slate-50">WASD</strong> Move · <strong className="text-slate-50">Mouse</strong> Aim &amp; Shoot ·{' '}
              <strong className="text-slate-50">E / RMB</strong> Shove · <strong className="text-slate-50">Space</strong> Dash ·{' '}
              <strong className="text-slate-50">R</strong> Reload · <strong className="text-slate-50">1–4</strong> Weapons ·{' '}
              <strong className="text-slate-50">C</strong> Camera
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay (solid rgba, zero backdrop-filter over WebGL) */}
      {hud.phase === 'PAUSED' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[rgba(7,10,15,0.78)] p-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="text-[11px] font-bold tracking-[0.3em] text-amber-400 uppercase">Tactical Hold</div>
            <h2 className="font-display text-[clamp(32px,6vw,52px)] leading-none tracking-[0.06em] text-slate-50">
              PAUSED
            </h2>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('PLAYING')}
                className="font-display cursor-pointer rounded border border-red-300/50 bg-gradient-to-b from-red-500 to-red-700 px-8 py-3 text-[14px] tracking-[0.14em] text-white shadow-lg transition hover:-translate-y-0.5 active:scale-95"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="cursor-pointer rounded border border-slate-400/35 bg-slate-900/90 px-6 py-3 text-[13px] font-bold tracking-[0.1em] text-slate-200 transition hover:border-amber-500/70 hover:bg-slate-800 active:scale-95"
              >
                RESTART
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('MENU')}
                className="cursor-pointer rounded border border-slate-400/35 bg-slate-900/90 px-6 py-3 text-[13px] font-bold tracking-[0.1em] text-slate-200 transition hover:border-amber-500/70 hover:bg-slate-800 active:scale-95"
              >
                MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'GAMEOVER' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[rgba(7,10,15,0.82)] p-6">
          <div className="flex flex-col items-center gap-4 text-center">
            {hud.isNewRecord && (
              <div className="text-[11px] font-extrabold tracking-[0.22em] text-amber-400 uppercase">
                New Personal Record
              </div>
            )}
            <div className="text-[11px] font-bold tracking-[0.3em] text-amber-400 uppercase">Overrun</div>
            <h2 className="font-display text-[clamp(34px,6.8vw,58px)] leading-none tracking-[0.04em] text-slate-50">
              YOU <span className="text-red-500">DIED</span>
            </h2>

            <div className="my-1 grid grid-cols-2 gap-x-7 gap-y-3 border-y border-slate-400/25 bg-[rgba(12,16,21,0.82)] px-6 py-4">
              <div className="min-w-[116px] text-center">
                <div className="text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">Score</div>
                <div className="tabular mt-0.5 text-[22px] font-extrabold text-amber-400">
                  {formatScore(hud.score)}
                </div>
              </div>
              <div className="min-w-[116px] text-center">
                <div className="text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">Best</div>
                <div className="tabular mt-0.5 text-[22px] font-extrabold text-slate-50">
                  {formatScore(hud.bestScore)}
                </div>
              </div>
              <div className="min-w-[116px] text-center">
                <div className="text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">Wave</div>
                <div className="tabular mt-0.5 text-[22px] font-extrabold text-slate-50">
                  {String(hud.wave).padStart(2, '0')}
                </div>
              </div>
              <div className="min-w-[116px] text-center">
                <div className="text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">
                  Kills / Max Combo
                </div>
                <div className="tabular mt-0.5 text-[22px] font-extrabold text-slate-50">
                  {hud.kills} / x{hud.comboMax}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="font-display cursor-pointer rounded border border-red-300/50 bg-gradient-to-b from-red-500 to-red-700 px-8 py-3 text-[14px] tracking-[0.14em] text-white shadow-lg transition hover:-translate-y-0.5 active:scale-95"
              >
                PLAY AGAIN
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('MENU')}
                className="cursor-pointer rounded border border-slate-400/35 bg-slate-900/90 px-6 py-3 text-[13px] font-bold tracking-[0.1em] text-slate-200 transition hover:border-amber-500/70 hover:bg-slate-800 active:scale-95"
              >
                MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Required Watermark */}
      <div
        className="pointer-events-none fixed z-[95] font-mono text-[11px] font-bold tracking-[0.22em] text-slate-200/40 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
        style={{
          right: 'max(14px, env(safe-area-inset-right))',
          bottom: 'max(10px, env(safe-area-inset-bottom))',
        }}
      >
        EL-DEJOS
      </div>
    </div>
  );
}
