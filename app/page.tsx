"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

type GameStatus = "welcome" | "playing" | "finished";

type Pad = {
  x: number;
  y: number;
  size: number;
  tilt: number;
};

const COURSE: Pad[] = [
  { x: 50, y: 84, size: 96, tilt: -7 },
  { x: 25, y: 75, size: 82, tilt: 8 },
  { x: 67, y: 67, size: 90, tilt: -4 },
  { x: 39, y: 57, size: 84, tilt: 6 },
  { x: 74, y: 48, size: 88, tilt: -8 },
  { x: 48, y: 39, size: 84, tilt: 5 },
  { x: 22, y: 30, size: 80, tilt: -5 },
  { x: 61, y: 23, size: 88, tilt: 7 },
  { x: 50, y: 13, size: 104, tilt: -3 },
];

const TOTAL_JUMPS = COURSE.length - 1;
const CHEERS = ["好棒！", "跳得真高！", "呱呱厉害！", "再跳一个！"];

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
  const [step, setStep] = useState(0);
  const [stars, setStars] = useState(0);
  const [jumping, setJumping] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [cheer, setCheer] = useState("");
  const [round, setRound] = useState(0);
  const audioRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  const later = useCallback((fn: () => void, delay: number) => {
    const timer = window.setTimeout(fn, delay);
    timersRef.current.push(timer);
  }, []);

  const playNotes = useCallback(
    (notes: Array<[number, number, number]>) => {
      if (!soundOn) return;

      const AudioContextClass =
        window.AudioContext || (window as AudioWindow).webkitAudioContext;
      if (!AudioContextClass) return;

      const audio = audioRef.current ?? new AudioContextClass();
      audioRef.current = audio;
      void audio.resume();

      notes.forEach(([frequency, delay, duration]) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const startsAt = audio.currentTime + delay;
        const endsAt = startsAt + duration;

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, startsAt);
        gain.gain.setValueAtTime(0.0001, startsAt);
        gain.gain.exponentialRampToValueAtTime(0.16, startsAt + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, endsAt);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(startsAt);
        oscillator.stop(endsAt + 0.03);
      });
    },
    [soundOn],
  );

  const startGame = useCallback(() => {
    clearTimers();
    setRound((value) => value + 1);
    setStep(0);
    setStars(0);
    setJumping(false);
    setCheer("跟着星星走！");
    setStatus("playing");
    playNotes([
      [523, 0, 0.12],
      [659, 0.12, 0.14],
    ]);
    later(() => setCheer(""), 1500);
  }, [clearTimers, later, playNotes]);

  const jumpToNextPad = useCallback(() => {
    if (status !== "playing" || jumping || step >= TOTAL_JUMPS) return;

    clearTimers();
    const nextStep = step + 1;
    setCheer("");
    setJumping(true);
    setStep(nextStep);
    playNotes([
      [330, 0, 0.13],
      [494, 0.12, 0.17],
    ]);

    later(() => {
      setJumping(false);
      setStars(nextStep);
      setCheer(
        nextStep === TOTAL_JUMPS
          ? "到家啦！"
          : CHEERS[(nextStep - 1) % CHEERS.length],
      );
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
      }, 1050);
    } else {
      later(() => setCheer(""), 1500);
    }
  }, [
    clearTimers,
    jumping,
    later,
    playNotes,
    status,
    step,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      event.preventDefault();
      if (status === "playing") {
        jumpToNextPad();
      } else {
        startGame();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [jumpToNextPad, startGame, status]);

  useEffect(
    () => () => {
      clearTimers();
      void audioRef.current?.close();
    },
    [clearTimers],
  );

  const frogPad = COURSE[step];
  const frogPosition = {
    "--frog-x": `${frogPad.x}%`,
    "--frog-y": `${frogPad.y}%`,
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
            <span className="title-kicker">小呱的荷叶旅行</span>
            <h1>青蛙跳跳跳</h1>
          </div>

          <button
            className="sound-button"
            type="button"
            onClick={() => setSoundOn((value) => !value)}
            aria-label={soundOn ? "关闭声音" : "打开声音"}
            aria-pressed={soundOn}
          >
            <span aria-hidden="true">{soundOn ? "♪" : "×"}</span>
          </button>
        </header>

        <div className="pond">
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

          {COURSE.map((pad, index) => {
            const isTarget = status === "playing" && index === step + 1;
            const isVisited = index <= step;
            const padStyle = {
              "--pad-x": `${pad.x}%`,
              "--pad-y": `${pad.y}%`,
              "--pad-size": `${pad.size}px`,
              "--pad-tilt": `${pad.tilt}deg`,
              "--pad-counter-tilt": `${pad.tilt * -1}deg`,
            } as CSSProperties;

            if (isTarget) {
              return (
                <button
                  className="lily-pad lily-pad--target"
                  style={padStyle}
                  key={index}
                  type="button"
                  onClick={jumpToNextPad}
                  aria-label={`跳到第 ${index} 片发光的荷叶`}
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
            <p className="helper-text">
              <span className="helper-star">★</span>
              点亮晶晶的荷叶
            </p>
          )}
        </div>

        {status === "welcome" && (
          <div className="game-overlay">
            <div
              className="welcome-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="welcome-title"
            >
              <div className="mascot-wrap">
                <span className="mascot-spark mascot-spark--one">✦</span>
                <span className="mascot-spark mascot-spark--two">✦</span>
                <Frog mascot />
              </div>
              <p className="eyebrow">准备好了吗？</p>
              <h2 id="welcome-title">帮小呱跳回家！</h2>
              <p className="welcome-copy">
                找到发光的星星，
                <br />
                点一下荷叶就能跳过去。
              </p>
              <button
                className="primary-button"
                type="button"
                onClick={startGame}
              >
                <span>开始跳跳</span>
                <span className="button-arrow" aria-hidden="true">
                  →
                </span>
              </button>
              <p className="keyboard-hint">也可以按空格键</p>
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
              <p className="eyebrow">全部完成</p>
              <h2 id="finish-title">太棒啦！</h2>
              <p className="finish-copy">小呱安全到家，还收集了 8 颗星星！</p>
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
      </section>
    </main>
  );
}
