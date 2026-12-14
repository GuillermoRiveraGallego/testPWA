import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { sfx } from '../../audio/sfx';
import { petEvents } from '../../character/petEvents';
import { petPose } from '../../character/petPose';
import { usePetState, usePetVitals } from '../../game/pet/usePet';
import { useGameAction } from '../../game/useGameAction';
import { burst, dot, star } from '../../ui/particles';

/** Bolitas de espuma necesarias para pasar a aclarar. */
const FOAM_TARGET = 14;
/** Cada cuánto (ms) se frota o cae agua mientras se arrastra una herramienta. */
const STROKE_MS = 45;
/** La herramienta va un poco por encima del dedo para que se vea. */
const LIFT_PX = 46;

type Stage = 'soap' | 'rinse' | 'busy';

function SoapArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="46" cy="14" r="7" fill="#fff" stroke="#9BD8F5" strokeWidth="2.5" />
      <circle cx="54" cy="26" r="4" fill="#fff" stroke="#9BD8F5" strokeWidth="2" />
      <rect
        x="8"
        y="22"
        width="44"
        height="30"
        rx="12"
        fill="#FF9EC4"
        stroke="#D94C86"
        strokeWidth="3"
      />
      <rect x="14" y="27" width="32" height="10" rx="5" fill="#FFC6DD" />
      <path d="M18 44h20" stroke="#D94C86" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

function ShowerArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M44 6c6 0 10 4 10 10v6"
        fill="none"
        stroke="#7C8AA8"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M14 30c0-10 8-16 18-16s18 6 18 16z"
        fill="#7CD3F7"
        stroke="#1E8FBF"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <rect x="12" y="29" width="40" height="6" rx="3" fill="#1E8FBF" />
      {[18, 26, 34, 42].map((x, i) => (
        <path key={x} d={`M${x} ${42 + (i % 2) * 4}l-1.5 5a1.8 1.8 0 0 0 3 0z`} fill="#3DB6EE" />
      ))}
    </svg>
  );
}

interface ToolProps {
  label: string;
  hint: string;
  art: (className: string) => ReactNode;
  color: string;
  shadow: string;
  active: boolean;
  disabled: boolean;
  onStroke: (x: number, y: number) => void;
  onEnd?: () => void;
  onTap: () => void;
}

/** Herramienta del baño: se arrastra sobre la mascota o se toca para usarla sola. */
function DraggableTool({
  label,
  hint,
  art,
  color,
  shadow,
  active,
  disabled,
  onStroke,
  onEnd,
  onTap,
}: ToolProps) {
  const ghostRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    dragging: boolean;
    lastStroke: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const place = (x: number, y: number) => {
    const ghost = ghostRef.current;
    if (ghost)
      ghost.style.transform = `translate(${x}px, ${y - LIFT_PX}px) translate(-50%, -50%) rotate(-12deg)`;
  };

  const handleDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dragging: false,
      lastStroke: 0,
    };
  };
  const handleMove = (event: PointerEvent<HTMLButtonElement>) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    if (!current.dragging) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return;
      current.dragging = true;
      setDragging(true);
    }
    place(event.clientX, event.clientY);
    const now = performance.now();
    if (now - current.lastStroke >= STROKE_MS) {
      current.lastStroke = now;
      onStroke(event.clientX, event.clientY - LIFT_PX);
    }
  };
  const handleUp = (event: PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    if (current.dragging) {
      setDragging(false);
      onEnd?.();
    } else if (!cancelled) {
      onTap();
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label={`${label}: ${hint}`}
        disabled={disabled}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={(event) => handleUp(event, false)}
        onPointerCancel={(event) => handleUp(event, true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onTap();
          }
        }}
        style={{
          background: active ? color : undefined,
          boxShadow: `0 4px 0 ${active ? shadow : 'rgba(120,96,140,0.14)'}`,
        }}
        className={`font-rounded flex h-[74px] flex-1 touch-none items-center justify-center gap-2 rounded-[22px] text-sm font-black transition select-none active:translate-y-[2px] disabled:opacity-40 ${
          active ? 'text-white' : 'bg-white text-stone-500'
        } ${dragging ? 'opacity-40' : ''}`}
      >
        {art('size-12 drop-shadow-[0_2px_0_rgba(0,0,0,0.12)]')}
        <span className="text-left leading-tight">
          {label}
          <span
            className={`block text-[11px] font-extrabold ${active ? 'text-white/85' : 'text-stone-400'}`}
          >
            {hint}
          </span>
        </span>
      </button>
      <div
        ref={ghostRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-[66] size-20 drop-shadow-[0_8px_8px_rgba(30,90,140,0.25)]"
        style={{ visibility: dragging ? 'visible' : 'hidden' }}
      >
        {art('size-20')}
      </div>
    </>
  );
}

/** Baño: enjabonar hasta cubrirla de espuma, aclarar con la ducha y ¡limpia! */
export function BathroomPanel() {
  const { snapshot } = usePetState();
  const vitals = usePetVitals();
  const act = useGameAction();
  const [stage, setStage] = useState<Stage>('soap');
  const [foam, setFoam] = useState(0);
  const stageRef = useRef<Stage>('soap');
  const lastSound = useRef(0);
  /** Temporizadores del jabón y la ducha automáticos (se cancelan al salir del baño). */
  const timers = useRef(new Set<number>());
  const sleeping = vitals?.sleeping ?? false;
  const name = snapshot?.pet.name ?? 'tu mascota';

  const changeStage = useCallback((next: Stage) => {
    stageRef.current = next;
    setStage(next);
  }, []);

  const finish = useCallback(async () => {
    changeStage('busy');
    const outcome = await act({ type: 'wash' }, ['already_clean']);
    const reason = outcome.ok ? null : outcome.reason;
    if (outcome.ok || reason === 'already_clean') {
      sfx.play('sparkle');
      petEvents.emit({ type: 'celebrate' });
      const rewarded = outcome.ok && outcome.result.data.rewarded === true;
      petEvents.emit({
        type: 'say',
        text:
          reason === 'already_clean'
            ? '¡Ya estaba limpia!'
            : rewarded
              ? '¡Qué limpita!'
              : '¡Qué gustito!',
      });
      if (petPose.ready) {
        burst(petPose.center.x, petPose.center.y, {
          html: star('#FFE27A'),
          count: 14,
          size: 18,
          spread: 360,
          distance: [50, 130],
          duration: [700, 1100],
        });
      }
    }
    window.setTimeout(() => changeStage('soap'), 900);
  }, [act, changeStage]);

  // La escena informa de la espuma: con bastante, toca aclarar; sin espuma tras aclarar, ¡limpia!
  useEffect(
    () =>
      petEvents.subscribe((event) => {
        if (event.type !== 'foam') return;
        setFoam(event.count);
        if (stageRef.current === 'soap' && event.count >= FOAM_TARGET) {
          changeStage('rinse');
          petEvents.emit({ type: 'say', text: '¡Ahora la ducha!' });
        } else if (stageRef.current === 'rinse' && event.count === 0) {
          void finish();
        }
      }),
    [changeStage, finish],
  );

  // Al salir del baño se cancelan los automáticos y se va la espuma.
  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const timer of running) window.clearInterval(timer);
      running.clear();
      petEvents.emit({ type: 'foam-clear' });
    };
  }, []);

  /** Repite `stroke` cada `ms` hasta que devuelva false (o se salga del baño). */
  const repeat = useCallback((stroke: (step: number) => boolean, ms: number) => {
    let step = 0;
    const timer = window.setInterval(() => {
      if (!stroke(step++)) {
        window.clearInterval(timer);
        timers.current.delete(timer);
      }
    }, ms);
    timers.current.add(timer);
  }, []);

  const soap = useCallback((x: number, y: number) => {
    petEvents.emit({ type: 'soap', x, y });
    burst(x, y, {
      html: dot('#7CC7F5', true),
      count: 1,
      size: 10 + Math.random() * 12,
      distance: [30, 80],
      spread: 70,
    });
    const now = performance.now();
    if (now - lastSound.current > 220) {
      lastSound.current = now;
      sfx.play('bubble');
    }
  }, []);

  const rinse = useCallback((x: number, y: number) => {
    const radius = Math.max(40, petPose.rx * 0.5);
    petEvents.emit({ type: 'rinse', x, y, radius });
    burst(x, y + 22, {
      html: dot('#3DB6EE'),
      count: 3,
      size: 7,
      angle: 90,
      spread: 30,
      distance: [70, 150],
      duration: [450, 700],
      className: 'fx-fall',
    });
    const now = performance.now();
    if (now - lastSound.current > 380) {
      lastSound.current = now;
      sfx.play('splash');
    }
  }, []);

  /**
   * Tocar el jabón: lo frota solo, repartido por todo el cuerpo (espiral de ángulo áureo), hasta
   * cubrirla de espuma.
   */
  const autoSoap = useCallback(() => {
    if (!petPose.ready || stageRef.current !== 'soap') return;
    repeat((step) => {
      const radius = Math.sqrt(((step % 24) + 0.5) / 24);
      const angle = step * 2.39996;
      soap(
        petPose.center.x + Math.cos(angle) * petPose.rx * 0.85 * radius,
        petPose.center.y + Math.sin(angle) * petPose.ry * 0.7 * radius + petPose.ry * 0.12,
      );
      return step < 71 && stageRef.current === 'soap';
    }, 60);
  }, [soap, repeat]);

  /** Tocar la ducha: la pasa sola de un lado a otro. */
  const autoRinse = useCallback(() => {
    if (!petPose.ready) return;
    const steps = 22;
    repeat((step) => {
      const t = step / (steps - 1);
      rinse(
        petPose.center.x + (t * 2 - 1) * petPose.rx * 1.05,
        petPose.center.y - petPose.ry * 1.05,
      );
      return step < steps - 1;
    }, 70);
  }, [rinse, repeat]);

  const progress = Math.min(1, foam / FOAM_TARGET);
  const message = sleeping
    ? 'Está durmiendo. Despiértala para bañarla.'
    : stage === 'rinse'
      ? '¡Ahora aclara la espuma con la ducha!'
      : stage === 'busy'
        ? '¡Lista!'
        : `Frota el jabón sobre ${name}`;

  return (
    <>
      <div className="pointer-events-none absolute top-11 left-3 z-20 max-w-[60%]">
        <div className="font-rounded rounded-2xl bg-white/90 px-3 py-1.5 text-xs font-extrabold text-stone-600 shadow-[0_3px_0_rgba(120,96,140,0.14)]">
          <p data-bath-stage={sleeping ? 'sleeping' : stage}>{message}</p>
          {!sleeping && stage === 'soap' && (
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-sky-100">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#9BE3FF,#3DB6EE)] transition-[width] duration-300"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="absolute inset-x-2 bottom-1 z-20 flex gap-2 rounded-[26px] bg-white/80 p-2 shadow-[0_4px_0_rgba(120,96,140,0.12)] backdrop-blur-sm">
        <DraggableTool
          label="Jabón"
          hint="Arrástralo o tócalo"
          art={(className) => <SoapArt className={className} />}
          color="linear-gradient(180deg,#FF9EC4,#FF6FA8)"
          shadow="#D94C86"
          active={stage === 'soap' && !sleeping}
          disabled={sleeping || stage === 'busy'}
          onStroke={soap}
          onTap={autoSoap}
        />
        <DraggableTool
          label="Ducha"
          hint={stage === 'rinse' ? '¡Ahora!' : 'Para aclarar'}
          art={(className) => <ShowerArt className={className} />}
          color="linear-gradient(180deg,#7CD3F7,#3DB6EE)"
          shadow="#1E8FBF"
          active={stage === 'rinse' && !sleeping}
          disabled={sleeping || stage === 'busy'}
          onStroke={rinse}
          onTap={autoRinse}
        />
      </div>
    </>
  );
}
