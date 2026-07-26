"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";

type GameStatus = "welcome" | "playing" | "finished" | "gameover";
type DifficultyId = "easy" | "brave" | "expert";
type MissReason = "miss" | "timeout" | "timing";

type Pad = {
  x: number;
  y: number;
  size: number;
  tilt: number;
};

type Splash = {
  x: number;
  y: number;
  id: number;
};

type Note = [
  frequency: number,
  delay: number,
  duration: number,
  volume?: number,
  wave?: OscillatorType,
];

const COURSE: Pad[] = [
  { x: 50, y: 76, size: 96, tilt: -7 },
  { x: 25, y: 68, size: 82, tilt: 8 },
  { x: 67, y: 60, size: 90, tilt: -4 },
  { x: 39, y: 52, size: 84, tilt: 6 },
  { x: 74, y: 44, size: 88, tilt: -8 },
  { x: 48, y: 36, size: 84, tilt: 5 },
  { x: 22, y: 28, size: 80, tilt: -5 },
  { x: 61, y: 21, size: 88, tilt: 7 },
  { x: 50, y: 13, size: 104, tilt: -3 },
];

const TOTAL_JUMPS = COURSE.length - 1;
const CHEERS = ["好棒！", "跳得真准！", "呱呱厉害！", "追上它啦！"];

const DIFFICULTIES = {
  easy: {
    id: "easy",
    label: "轻松",
    shortLabel: "轻松模式",
    symbol: "●",
    note: "荷叶慢慢动",
    hearts: 4,
    turnMs: 6500,
    aimMs: 3000,
    successWidth: 46,
    move: 20,
    moveDuration: 3.4,
    padScale: 1.08,
  },
  brave: {
    id: "brave",
    label: "勇气",
    shortLabel: "勇气挑战",
    symbol: "★",
    note: "速度刚刚好",
    hearts: 3,
    turnMs: 4300,
    aimMs: 2200,
    successWidth: 30,
    move: 36,
    moveDuration: 2.45,
    padScale: 0.92,
  },
  expert: {
    id: "expert",
    label: "高手",
    shortLabel: "跳跳高手",
    symbol: "◆",
    note: "又快又灵活",
    hearts: 2,
    turnMs: 3000,
    aimMs: 1500,
    successWidth: 18,
    move: 50,
    moveDuration: 1.8,
    padScale: 0.78,
  },
} as const;

type AudioWindow = typeof window & {
  webkitAudioContext?: typeof AudioContext;
};

function Frog({
  jumping = false,
  mascot = false,
}: {
  jumping?: boolean;
  mascot?: boolean;
}) {
  return (
    <div
      className={`frog ${jumping ? "frog--jumping" : ""} ${
        mascot ? "frog--mascot" : ""
      }`}
      aria-hidden="true"
    >
      <div className="frog-shadow" />
      <div className="frog-figure">
        <span className="frog-leg frog-leg--left" />
        <span className="frog-leg frog-leg--right" />
        <span className="frog-arm frog-arm--left" />
        <span className="frog-arm frog-arm--right" />
        <div className="frog-body">
          <span className="frog-belly" />
          <span className="frog-eye frog-eye--left">
            <span className="frog-pupil" />
          </span>
          <span className="frog-eye frog-eye--right">
            <span className="frog-pupil" />
          </span>
          <span className="frog-cheek frog-cheek--left" />
          <span className="frog-cheek frog-cheek--right" />
          <span className="frog-mouth" />
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [status, setStatus] = useState<GameStatus>("welcome");
  const [difficulty, setDifficulty] = useState<DifficultyId>("brave");
  const [step, setStep] = useState(0);
  const [stars, setStars] = useState(0);
  const [hearts, setHearts] = useState(DIFFICULTIES.brave.hearts);
  const [timeLeft, setTimeLeft] = useState(100);
  const [aimPosition, setAimPosition] = useState(0);
  const [jumping, setJumping] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [cheer, setCheer] = useState("");
  const [round, setRound] = useState(0);
  const [turnKey, setTurnKey] = useState(0);
  const [splash, setSplash] = useState<Splash | null>(null);

  const audioRef = useRef<AudioContext | null>(null);
  const musicTimerRef = useRef<number | null>(null);
  const musicNodesRef = useRef<OscillatorNode[]>([]);
  const countdownRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const heartsRef = useRef(DIFFICULTIES.brave.hearts);
  const aimPositionRef = useRef(0);
  const recoveringRef = useRef(false);

  const selectedDifficulty = DIFFICULTIES[difficulty];

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  const later = useCallback((fn: () => void, delay: number) => {
    const timer = window.setTimeout(fn, delay);
    timersRef.current.push(timer);
  }, []);

  const stopCountdown = useCallback(() => {
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const getAudio = useCallback(() => {
    const AudioContextClass =
      window.AudioContext || (window as AudioWindow).webkitAudioContext;
    if (!AudioContextClass) return null;

    if (!audioRef.current || audioRef.current.state === "closed") {
      audioRef.current = new AudioContextClass();
    }
    void audioRef.current.resume();
    return audioRef.current;
  }, []);

  const playNotes = useCallback(
    (notes: Note[]) => {
      if (!soundOn) return;
      const audio = getAudio();
      if (!audio) return;

      notes.forEach(
        ([frequency, delay, duration, volume = 0.16, wave = "sine"]) => {
          const oscillator = audio.createOscillator();
          const gain = audio.createGain();
          const startsAt = audio.currentTime + delay;
          const endsAt = startsAt + duration;

          oscillator.type = wave;
          oscillator.frequency.setValueAtTime(frequency, startsAt);
          gain.gain.setValueAtTime(0.0001, startsAt);
          gain.gain.exponentialRampToValueAtTime(volume, startsAt + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, endsAt);
          oscillator.connect(gain);
          gain.connect(audio.destination);
          oscillator.start(startsAt);
          oscillator.stop(endsAt + 0.03);
        },
      );
    },
    [getAudio, soundOn],
  );

  const stopMusic = useCallback(() => {
    if (musicTimerRef.current !== null) {
      window.clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
    }
    musicNodesRef.current.forEach((node) => {
      try {
        node.stop();
      } catch {
        // The note may already have ended.
      }
    });
    musicNodesRef.current = [];
  }, []);

  const scheduleMusicLoop = useCallback(() => {
    if (!soundOn) return;
    const audio = getAudio();
    if (!audio) return;

    const melody: Note[] = [
      [523.25, 0, 0.24, 0.035, "triangle"],
      [659.25, 0.45, 0.24, 0.035, "triangle"],
      [783.99, 0.9, 0.3, 0.04, "triangle"],
      [659.25, 1.38, 0.2, 0.03, "triangle"],
      [587.33, 2.05, 0.24, 0.035, "triangle"],
      [698.46, 2.5, 0.24, 0.035, "triangle"],
      [880, 2.95, 0.3, 0.04, "triangle"],
      [698.46, 3.43, 0.2, 0.03, "triangle"],
      [659.25, 4.1, 0.24, 0.035, "triangle"],
      [783.99, 4.55, 0.24, 0.035, "triangle"],
      [987.77, 5, 0.32, 0.04, "triangle"],
      [783.99, 5.52, 0.34, 0.032, "triangle"],
      [261.63, 0, 0.5, 0.014, "sine"],
      [293.66, 2.05, 0.5, 0.014, "sine"],
      [329.63, 4.1, 0.5, 0.014, "sine"],
    ];

    melody.forEach(([frequency, delay, duration, volume, wave]) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const startsAt = audio.currentTime + delay;
      const endsAt = startsAt + duration;

      oscillator.type = wave ?? "triangle";
      oscillator.frequency.setValueAtTime(frequency, startsAt);
      gain.gain.setValueAtTime(0.0001, startsAt);
      gain.gain.exponentialRampToValueAtTime(volume ?? 0.03, startsAt + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, endsAt);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(startsAt);
      oscillator.stop(endsAt + 0.03);
      musicNodesRef.current.push(oscillator);
      oscillator.addEventListener(
        "ended",
        () => {
          musicNodesRef.current = musicNodesRef.current.filter(
            (node) => node !== oscillator,
          );
        },
        { once: true },
      );
    });
  }, [getAudio, soundOn]);

  const startMusic = useCallback(() => {
    if (!soundOn || musicTimerRef.current !== null) return;
    scheduleMusicLoop();
    musicTimerRef.current = window.setInterval(scheduleMusicLoop, 6150);
  }, [scheduleMusicLoop, soundOn]);

  const startGame = useCallback(() => {
    clearTimers();
    stopCountdown();
    const startingHearts = DIFFICULTIES[difficulty].hearts;

    recoveringRef.current = true;
    heartsRef.current = startingHearts;
    setRound((value) => value + 1);
    setStep(0);
    setStars(0);
    setHearts(startingHearts);
    setTimeLeft(100);
    setAimPosition(0);
    aimPositionRef.current = 0;
    setJumping(false);
    setRecovering(true);
    setSplash(null);
    setCheer("准备——开始！");
    setTurnKey((value) => value + 1);
    setStatus("playing");
    playNotes([
      [523, 0, 0.12],
      [659, 0.12, 0.14],
      [784, 0.26, 0.18],
    ]);

    later(() => {
      recoveringRef.current = false;
      setRecovering(false);
      setCheer("");
      setTurnKey((value) => value + 1);
    }, 950);
  }, [clearTimers, difficulty, later, playNotes, stopCountdown]);

  const registerMiss = useCallback(
    (reason: MissReason, point?: { x: number; y: number }) => {
      if (
        status !== "playing" ||
        jumping ||
        recoveringRef.current ||
        step >= TOTAL_JUMPS
      ) {
        return;
      }

      clearTimers();
      stopCountdown();
      recoveringRef.current = true;
      setRecovering(true);
      setTimeLeft(0);

      const nextHearts = Math.max(0, heartsRef.current - 1);
      heartsRef.current = nextHearts;
      setHearts(nextHearts);
      const missMessage =
        reason === "timeout"
          ? "时间到，扑通！"
          : reason === "timing"
            ? aimPositionRef.current < 50
              ? "太早啦，扑通！"
              : "太晚啦，扑通！"
            : "扑通！差一点！";
      setCheer(missMessage);

      const target = COURSE[step + 1];
      setSplash({
        x: point?.x ?? target.x,
        y: point?.y ?? target.y,
        id: Date.now(),
      });
      playNotes([
        [294, 0, 0.16, 0.12, "sine"],
        [220, 0.14, 0.24, 0.1, "sine"],
      ]);

      later(() => setSplash(null), 650);
      later(() => {
        recoveringRef.current = false;
        setRecovering(false);

        if (nextHearts === 0) {
          setStatus("gameover");
          setCheer("");
          playNotes([
            [392, 0, 0.16, 0.1],
            [330, 0.16, 0.2, 0.1],
            [262, 0.36, 0.28, 0.09],
          ]);
          return;
        }

        setTimeLeft(100);
        setAimPosition(0);
        aimPositionRef.current = 0;
        setCheer("");
        setTurnKey((value) => value + 1);
      }, 920);
    },
    [
      clearTimers,
      jumping,
      later,
      playNotes,
      status,
      step,
      stopCountdown,
    ],
  );

  const jumpToNextPad = useCallback(() => {
    if (
      status !== "playing" ||
      jumping ||
      recoveringRef.current ||
      step >= TOTAL_JUMPS
    ) {
      return;
    }

    clearTimers();
    stopCountdown();
    const nextStep = step + 1;
    setCheer("");
    setJumping(true);
    setTimeLeft(100);
    setAimPosition(0);
    aimPositionRef.current = 0;
    setStep(nextStep);
    playNotes([
      [330, 0, 0.13],
      [494, 0.12, 0.17],
      [659, 0.28, 0.14, 0.1],
    ]);

    later(() => {
      setJumping(false);
      setStars(nextStep);
      setCheer(
        nextStep === TOTAL_JUMPS
          ? "到家啦！"
          : CHEERS[(nextStep - 1) % CHEERS.length],
      );
      setTurnKey((value) => value + 1);
    }, 620);

    if (nextStep === TOTAL_JUMPS) {
      later(() => {
        setStatus("finished");
        playNotes([
          [523, 0, 0.14],
          [659, 0.14, 0.14],
          [784, 0.28, 0.18],
          [1047, 0.48, 0.28],
        ]);
      }, 1120);
    } else {
      later(() => setCheer(""), 1450);
    }
  }, [
    clearTimers,
    jumping,
    later,
    playNotes,
    status,
    step,
    stopCountdown,
  ]);

  const attemptJump = useCallback(() => {
    if (
      status !== "playing" ||
      jumping ||
      recoveringRef.current ||
      step >= TOTAL_JUMPS
    ) {
      return;
    }

    const successHalfWidth = selectedDifficulty.successWidth / 2;
    const lowerBound = 50 - successHalfWidth;
    const upperBound = 50 + successHalfWidth;
    const position = aimPositionRef.current;

    if (position >= lowerBound && position <= upperBound) {
      jumpToNextPad();
    } else {
      registerMiss("timing");
    }
  }, [
    jumping,
    jumpToNextPad,
    registerMiss,
    selectedDifficulty.successWidth,
    status,
    step,
  ]);

  const handlePondPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      const rect = event.currentTarget.getBoundingClientRect();
      registerMiss("miss", {
        x: ((event.clientX - rect.left) / rect.width) * 100,
        y: ((event.clientY - rect.top) / rect.height) * 100,
      });
    },
    [registerMiss],
  );

  useEffect(() => {
    stopCountdown();
    if (
      status !== "playing" ||
      jumping ||
      recovering ||
      step >= TOTAL_JUMPS
    ) {
      return;
    }

    const duration = DIFFICULTIES[difficulty].turnMs;
    const aimDuration = DIFFICULTIES[difficulty].aimMs;
    const startedAt = performance.now();
    setTimeLeft(100);
    setAimPosition(0);
    aimPositionRef.current = 0;

    countdownRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      const aimPhase = (elapsed % aimDuration) / aimDuration;
      const nextAimPosition =
        aimPhase <= 0.5 ? aimPhase * 200 : (1 - aimPhase) * 200;
      setTimeLeft(remaining);
      setAimPosition(nextAimPosition);
      aimPositionRef.current = nextAimPosition;

      if (remaining <= 0) {
        stopCountdown();
        registerMiss("timeout");
      }
    }, 50);

    return stopCountdown;
  }, [
    difficulty,
    jumping,
    recovering,
    registerMiss,
    status,
    step,
    stopCountdown,
    turnKey,
  ]);

  useEffect(() => {
    if (status === "playing" && soundOn) {
      startMusic();
    } else {
      stopMusic();
    }
    return stopMusic;
  }, [soundOn, startMusic, status, stopMusic]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      if ((event.target as HTMLElement | null)?.tagName === "BUTTON") return;
      event.preventDefault();
      if (status === "playing") {
        attemptJump();
      } else {
        startGame();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [attemptJump, startGame, status]);

  useEffect(
    () => () => {
      clearTimers();
      stopCountdown();
      stopMusic();
      void audioRef.current?.close();
    },
    [clearTimers, stopCountdown, stopMusic],
  );

  const frogPad = COURSE[step];
  const frogPosition = {
    "--frog-x": `${frogPad.x}%`,
    "--frog-y": `${frogPad.y}%`,
  } as CSSProperties;

  const timerStyle = {
    "--timer-left": `${timeLeft}%`,
  } as CSSProperties;
  const aimStyle = {
    "--aim-position": `${aimPosition}%`,
    "--success-width": `${selectedDifficulty.successWidth}%`,
    "--success-start": `${50 - selectedDifficulty.successWidth / 2}%`,
  } as CSSProperties;

  return (
    <main className="game-shell">
      <div className="sky-decoration sky-decoration--one" />
      <div className="sky-decoration sky-decoration--two" />

      <section
        className="game-card"
        aria-label="青蛙跳跳跳游戏"
        data-round={round}
      >
        <header className="game-header">
          <div className="score-pill" aria-label={`已经收集 ${stars} 颗星星`}>
            <span className="score-star">★</span>
            <span>{stars}</span>
            <span className="score-total">/ {TOTAL_JUMPS}</span>
          </div>

          <div className="title-lockup">
            <span className="title-kicker">小呱的荷叶挑战</span>
            <h1>青蛙跳跳跳</h1>
          </div>

          <button
            className={`sound-button ${soundOn ? "sound-button--playing" : ""}`}
            type="button"
            onClick={() => setSoundOn((value) => !value)}
            aria-label={soundOn ? "关闭背景音乐和音效" : "打开背景音乐和音效"}
            aria-pressed={soundOn}
          >
            <span aria-hidden="true">{soundOn ? "♫" : "×"}</span>
          </button>
        </header>

        <div className="pond" onPointerDown={handlePondPointerDown}>
          <div className="pond-glow pond-glow--one" />
          <div className="pond-glow pond-glow--two" />
          <div className="water-ring water-ring--one" />
          <div className="water-ring water-ring--two" />

          <div className="reeds reeds--left" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="reeds reeds--right" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>

          {status === "playing" && (
            <div className="challenge-hud">
              <div
                className="lives-pill"
                aria-label={`还剩 ${hearts} 颗爱心`}
              >
                {Array.from(
                  { length: selectedDifficulty.hearts },
                  (_, index) => (
                    <span
                      className={index < hearts ? "heart heart--full" : "heart"}
                      key={index}
                    >
                      ♥
                    </span>
                  ),
                )}
              </div>

              <div className="timer-panel">
                <div className="timer-label">
                  <span>{selectedDifficulty.shortLabel}</span>
                  <strong>{timeLeft < 28 ? "快！" : "瞄准星星"}</strong>
                </div>
                <div
                  className="timer-track"
                  role="progressbar"
                  aria-label="本次跳跃剩余时间"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(timeLeft)}
                >
                  <span
                    className={`timer-fill ${
                      timeLeft < 28 ? "timer-fill--danger" : ""
                    }`}
                    style={timerStyle}
                  />
                </div>
              </div>
            </div>
          )}

          {COURSE.map((pad, index) => {
            const isTarget = status === "playing" && index === step + 1;
            const isVisited = index <= step;
            const targetSize = isTarget
              ? Math.max(
                  56,
                  pad.size * selectedDifficulty.padScale - step * 1.4,
                )
              : pad.size;
            const targetMove = selectedDifficulty.move + step * 1.8;
            const moveDuration = Math.max(
              1.25,
              selectedDifficulty.moveDuration - step * 0.07,
            );
            const padStyle = {
              "--pad-x": `${pad.x}%`,
              "--pad-y": `${pad.y}%`,
              "--pad-size": `${targetSize}px`,
              "--pad-tilt": `${pad.tilt}deg`,
              "--pad-counter-tilt": `${pad.tilt * -1}deg`,
              "--move-x": `${targetMove}px`,
              "--move-y": `${Math.max(8, targetMove * 0.28)}px`,
              "--move-duration": `${moveDuration}s`,
            } as CSSProperties;

            if (isTarget) {
              return (
                <button
                  className={`lily-pad lily-pad--target ${
                    recovering ? "lily-pad--paused" : ""
                  }`}
                  style={padStyle}
                  key={`${index}-${turnKey}`}
                  type="button"
                  disabled={recovering || jumping}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    attemptJump();
                  }}
                  aria-label={`尝试跳向第 ${index} 片移动的发光荷叶`}
                >
                  <span className="lily-pad__leaf" />
                  <span className="target-halo" />
                  <span className="target-star" aria-hidden="true">
                    ★
                  </span>
                </button>
              );
            }

            return (
              <div
                className={`lily-pad ${
                  isVisited ? "lily-pad--visited" : "lily-pad--waiting"
                }`}
                style={padStyle}
                key={index}
                aria-hidden="true"
              >
                <span className="lily-pad__leaf" />
                {(index === 3 || index === 6 || index === 8) && (
                  <span className="lily-flower">✿</span>
                )}
              </div>
            );
          })}

          <span className="butterfly butterfly--one" aria-hidden="true">
            ʚɞ
          </span>
          <span className="butterfly butterfly--two" aria-hidden="true">
            ʚɞ
          </span>
          <span className="water-spark water-spark--one" aria-hidden="true">
            ✦
          </span>
          <span className="water-spark water-spark--two" aria-hidden="true">
            ✦
          </span>
          <span className="water-spark water-spark--three" aria-hidden="true">
            ✦
          </span>

          {splash && (
            <div
              className="splash"
              key={splash.id}
              style={
                {
                  "--splash-x": `${splash.x}%`,
                  "--splash-y": `${splash.y}%`,
                } as CSSProperties
              }
              aria-hidden="true"
            >
              <span />
              <i />
              <i />
              <b>扑通</b>
            </div>
          )}

          <div
            className={`frog-position ${jumping ? "frog-position--moving" : ""}`}
            style={frogPosition}
          >
            {cheer && status === "playing" && (
              <div className="cheer-bubble" role="status" aria-live="polite">
                {cheer}
              </div>
            )}
            <Frog jumping={jumping} />
          </div>

          {status === "playing" && (
            <div
              className="jump-console"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="aim-panel">
                <div className="aim-instruction">
                  <span>光点进绿色</span>
                  <strong>再按跳！</strong>
                </div>
                <div
                  className="aim-track"
                  style={aimStyle}
                  aria-label="跳跃时机指示器"
                >
                  <span className="aim-success-zone" />
                  <i className="aim-marker" />
                </div>
              </div>
              <button
                className="jump-button"
                type="button"
                disabled={jumping || recovering}
                onClick={attemptJump}
                aria-label="现在跳跃"
              >
                跳！
              </button>
            </div>
          )}
        </div>

        {status === "welcome" && (
          <div className="game-overlay">
            <div
              className="welcome-card welcome-card--challenge"
              role="dialog"
              aria-modal="true"
              aria-labelledby="welcome-title"
            >
              <div className="mascot-wrap mascot-wrap--compact">
                <span className="mascot-spark mascot-spark--one">✦</span>
                <span className="mascot-spark mascot-spark--two">✦</span>
                <Frog mascot />
              </div>
              <p className="eyebrow">选一个挑战</p>
              <h2 id="welcome-title">追上移动的荷叶！</h2>
              <p className="welcome-copy welcome-copy--compact">
                等光点进入绿色再按“跳！”；太早、太晚或超时都会落水。
                爱心用完，本局结束。
              </p>

              <div className="difficulty-grid" aria-label="选择游戏难度">
                {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((id) => {
                  const option = DIFFICULTIES[id];
                  const selected = difficulty === id;
                  return (
                    <button
                      className={`difficulty-button difficulty-button--${id} ${
                        selected ? "difficulty-button--selected" : ""
                      }`}
                      type="button"
                      key={id}
                      onClick={() => setDifficulty(id)}
                      aria-pressed={selected}
                    >
                      <span className="difficulty-symbol" aria-hidden="true">
                        {option.symbol}
                      </span>
                      <strong>{option.label}</strong>
                      <small>{option.note}</small>
                    </button>
                  );
                })}
              </div>

              <button
                className="primary-button"
                type="button"
                onClick={startGame}
              >
                <span>开始挑战</span>
                <span className="button-arrow" aria-hidden="true">
                  →
                </span>
              </button>
              <p className="keyboard-hint">♫ 点击开始后会播放背景音乐</p>
            </div>
          </div>
        )}

        {status === "finished" && (
          <div className="game-overlay game-overlay--celebration">
            <div
              className="finish-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="finish-title"
            >
              <div className="confetti" aria-hidden="true">
                {Array.from({ length: 16 }, (_, index) => (
                  <i
                    key={index}
                    style={
                      {
                        "--confetti-x": `${5 + index * 6}%`,
                        "--confetti-hue": `${index * 43}deg`,
                        "--confetti-delay": `${index * -0.14}s`,
                        "--confetti-duration": `${2.2 + index * 0.06}s`,
                        "--confetti-tilt": `${index * 23}deg`,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
              <div className="finish-badge" aria-hidden="true">
                <span>★</span>
              </div>
              <p className="eyebrow">{selectedDifficulty.shortLabel}完成</p>
              <h2 id="finish-title">太棒啦！</h2>
              <p className="finish-copy">
                小呱追上了所有荷叶，还收集了 8 颗星星！
              </p>
              <div className="finish-stars" aria-label="八颗星星">
                {Array.from({ length: TOTAL_JUMPS }, (_, index) => (
                  <span key={index}>★</span>
                ))}
              </div>
              <button
                className="primary-button"
                type="button"
                onClick={startGame}
              >
                <span>再玩一次</span>
                <span className="button-arrow" aria-hidden="true">
                  ↻
                </span>
              </button>
            </div>
          </div>
        )}

        {status === "gameover" && (
          <div className="game-overlay game-overlay--gameover">
            <div
              className="finish-card gameover-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="gameover-title"
            >
              <div className="rest-moon" aria-hidden="true">
                <Frog mascot />
              </div>
              <p className="eyebrow">本局结束</p>
              <h2 id="gameover-title">挑战失败</h2>
              <p className="finish-copy">
                爱心用完啦，但已经追到 {stars} 颗星星了。再试一次一定行。
              </p>
              <div className="round-score" aria-label={`本轮得到 ${stars} 颗星`}>
                <span>★</span>
                <strong>{stars}</strong>
              </div>
              <button
                className="primary-button"
                type="button"
                onClick={startGame}
              >
                <span>再试一次</span>
                <span className="button-arrow" aria-hidden="true">
                  ↻
                </span>
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
