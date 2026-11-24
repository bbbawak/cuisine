import { useCallback, useMemo, useRef, useState } from 'react';
import { checkReading, readinessCriteria, type Criteria } from '../../../shared/readiness';
import { runCookTool, type CookSnapshot } from '../../../shared/cook-tools';
import { checkAdvance } from '../../../shared/live-tools';
import type { VoiceEffect, VoiceMode } from '../../../shared/hands-free';
import type { CookExtras } from '@/lib/cookSync';
import type { ShowChefAnswer } from '@/features/voice/ShowChef';
import { speakEnglish } from '@/lib/englishVoice';

// The cooking companion's session state. The app holds it, not the model: the step, the cook's own reports, the thermometer readings,
// the warnings and the mode. Every tool, spoken command and button goes through here, so they cannot disagree.
// A photo only ever adds an "image" observation. It never marks a step ready on its own (see shared/readiness.js).

export type Companion = CookExtras & { stepStartedAt: number };
export type CompanionEffect = VoiceEffect | { type: 'finish.ask' } | { type: 'speak'; text: string };
export type Advice = { id: string; steps: string[]; urgent: boolean };

const LIMITS = { observations: 60, temperatures: 30, warnings: 12, history: 60, adjustments: 12, substitutions: 12 };

export const emptyCompanion = (): Companion => ({ mode: 'guided', guidancePaused: false, observations: [], temperatures: [], substitutions: [], adjustments: [], warnings: [], history: [], stepStartedAt: Date.now() });

export function restoreCompanion(saved: Partial<Companion> | null | undefined): Companion {
  const base = emptyCompanion();
  if (!saved || typeof saved !== 'object') return base;
  const list = <T,>(value: unknown, max: number): T[] => (Array.isArray(value) ? (value.slice(-max) as T[]) : []);
  return {
    ...base,
    mode: saved.mode === 'ask' || saved.mode === 'coach' ? saved.mode : 'guided',
    guidancePaused: saved.guidancePaused === true,
    observations: list(saved.observations, LIMITS.observations),
    temperatures: list(saved.temperatures, LIMITS.temperatures),
    substitutions: list(saved.substitutions, LIMITS.substitutions),
    adjustments: list(saved.adjustments, LIMITS.adjustments),
    warnings: list(saved.warnings, LIMITS.warnings),
    history: list(saved.history, LIMITS.history),
    stepStartedAt: Number.isFinite(saved.stepStartedAt) ? Number(saved.stepStartedAt) : base.stepStartedAt,
  };
}

type Ingredient = { name: string; amount?: string | number; unit?: string; note?: string };
type Inputs = {
  recipe: { id: string; title: string; ingredients?: Ingredient[]; steps?: string[]; substitutions?: string[]; readiness?: unknown[] } | null;
  shownSteps: string[];
  step: number;
  stepIngredients: Ingredient[];
  timers: { id: string; label: string; seconds: number; running: boolean; step: number; manual?: boolean }[];
  cancelTimer: (id: string) => void;
  setStep: (step: number) => void;
  askFinish: () => void;
};

export function useCookCompanion(inputs: Inputs) {
  const [companion, setCompanionState] = useState<Companion>(emptyCompanion);
  const ref = useRef(companion);
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [showOpen, setShowOpen] = useState(false);
  const [showSubject, setShowSubject] = useState('');
  const [expandKey, setExpandKey] = useState(0);
  const photo = useRef<{ summary: string; verdict: string } | null>(null);
  const latest = useRef(inputs);
  latest.current = inputs;
  const stepRef = useRef(inputs.step);
  stepRef.current = inputs.step;

  // Always read-modify-write through the ref, so two tool calls in the same moment both see each other's change.
  const update = useCallback((change: (value: Companion) => Companion) => {
    ref.current = change(ref.current);
    setCompanionState(ref.current);
  }, []);
  const replace = useCallback((value: Companion) => { ref.current = value; setCompanionState(value); photo.current = null; setAdvice(null); setShowOpen(false); }, []);
  const log = (value: Companion, type: string, step: number): Companion => ({ ...value, history: [...value.history, { type, step, at: Date.now() }].slice(-LIMITS.history) });

  const addObservations = useCallback((entries: { id: string; option: string }[], source: 'user' | 'image') => {
    const step = stepRef.current;
    update((value) => log({ ...value, observations: [...value.observations, ...entries.map((entry) => ({ id: entry.id, option: entry.option, step, at: Date.now(), source }))].slice(-LIMITS.observations) }, source === 'image' ? 'photo' : 'observe', step));
  }, [update]);

  const addTemperature = useCallback((c: number) => {
    const step = stepRef.current;
    update((value) => log({ ...value, temperatures: [...value.temperatures, { c, step, at: Date.now() }].slice(-LIMITS.temperatures) }, 'temperature', step));
  }, [update]);

  const setMode = useCallback((mode: VoiceMode) => update((value) => (value.mode === mode ? value : log({ ...value, mode }, 'mode', stepRef.current))), [update]);
  const setPaused = useCallback((paused: boolean) => update((value) => (value.guidancePaused === paused ? value : log({ ...value, guidancePaused: paused }, paused ? 'pause' : 'resume', stepRef.current))), [update]);

  const apply = useCallback((effect: CompanionEffect) => {
    if (effect.type === 'observe') addObservations(effect.entries, 'user');
    else if (effect.type === 'temperature') addTemperature(effect.c);
    else if (effect.type === 'hazard') update((value) => log({ ...value, warnings: [...value.warnings, { id: effect.id, step: stepRef.current, at: Date.now() }].slice(-LIMITS.warnings) }, 'warning', stepRef.current));
    else if (effect.type === 'advice') { setAdvice({ id: effect.id, steps: effect.steps, urgent: effect.urgent }); update((value) => ({ ...value, adjustments: [...value.adjustments, effect.id].slice(-LIMITS.adjustments) })); }
    else if (effect.type === 'show') { setShowSubject(effect.subject || ''); setShowOpen(true); setExpandKey((n) => n + 1); }
    else if (effect.type === 'timer.cancel') latest.current.cancelTimer(effect.id);
    else if (effect.type === 'guidance') setPaused(effect.paused);
    else if (effect.type === 'mode') setMode(effect.value);
    else if (effect.type === 'finish.ask') latest.current.askFinish();
    else if (effect.type === 'speak') {
      const text = String(effect.text || '').trim();
      if (text) {
        // On-screen step stays the truth; TTS repeats it so “repeat that” is not a silent no-op.
        setAdvice({ id: 'repeat-step', steps: [text], urgent: false });
        void speakEnglish(text);
      }
    }
  }, [addObservations, addTemperature, setMode, setPaused, update]);

  const criteria: Criteria | null = useMemo(() => (inputs.recipe ? readinessCriteria(inputs.recipe, inputs.step) : null), [inputs.recipe, inputs.step]);
  const stepEvidence = useMemo(() => ({
    observations: companion.observations.filter((item) => item.step === inputs.step),
    temperatures: companion.temperatures.filter((item) => item.step === inputs.step),
  }), [companion.observations, companion.temperatures, inputs.step]);
  const timerFinished = inputs.timers.some((item) => item.step === inputs.step && !item.manual && item.seconds <= 0);

  const snapshot = useCallback((): CookSnapshot => {
    const now = latest.current;
    const state = ref.current;
    const step = stepRef.current;
    return {
      now: Date.now(),
      recipe: now.recipe ? { title: now.recipe.title, ingredients: now.recipe.ingredients, steps: now.shownSteps, substitutions: now.recipe.substitutions } : undefined,
      step, mode: state.mode, paused: state.guidancePaused,
      timers: now.timers.map((item) => ({ id: item.id, label: item.label, seconds: item.seconds, running: item.running })),
      stepIngredients: now.stepIngredients,
      criteria: now.recipe ? readinessCriteria(now.recipe, step) : null,
      evidence: { observations: state.observations.filter((item) => item.step === step), temperatures: state.temperatures.filter((item) => item.step === step), warnings: state.warnings.map((item) => item.id) },
      elapsedSeconds: Math.max(0, Math.round((Date.now() - state.stepStartedAt) / 1000)),
      timerFinished: now.timers.some((item) => item.step === step && !item.manual && item.seconds <= 0),
      photo: photo.current,
    };
  }, []);

  // The device side of the live voice tools. Every tool answers from the snapshot above and changes things only through `apply`.
  const cooking = useMemo(() => ({
    advance: (direction: 'next' | 'back', fromStep?: number) => {
      const total = latest.current.shownSteps.length;
      const out = checkAdvance({ direction, fromStep, step: stepRef.current, total });
      if (!out.ok) return { ok: false, error: out.error, step: out.step, total: out.total };
      stepRef.current = out.target;
      latest.current.setStep(out.target);
      return { ok: true, step: out.target + 1, total, text: latest.current.shownSteps[out.target] };
    },
    run: (name: string, args: Record<string, unknown>) => {
      const { effects, ...result } = runCookTool(name, args, snapshot());
      for (const effect of (effects || []) as CompanionEffect[]) apply(effect);
      return result as { ok: boolean; [key: string]: unknown };
    },
  }), [apply, snapshot]);

  const answerCheck = useCallback((id: string, option: string) => addObservations([{ id, option }], 'user'), [addObservations]);
  const readTemperature = useCallback((value: number, unit: 'C' | 'F') => { const out = checkReading(value, unit); if (out.ok && typeof out.c === 'number') addTemperature(out.c); }, [addTemperature]);
  const photoResult = useCallback((answer: ShowChefAnswer) => {
    photo.current = { summary: [...answer.observed, ...answer.inferred].join(' ').slice(0, 600) || answer.answer.slice(0, 600), verdict: answer.verdict?.label || '' };
    if (answer.entries?.length) addObservations(answer.entries.map((entry) => ({ id: entry.id, option: entry.option })), 'image');
    else update((value) => log(value, 'photo', stepRef.current));
  }, [addObservations, update]);
  const startStepClock = useCallback(() => update((value) => ({ ...value, stepStartedAt: Date.now() })), [update]);

  return { companion, replace, apply, criteria, stepEvidence, timerFinished, cooking, snapshot, answerCheck, readTemperature, photoResult, setMode, setPaused, startStepClock, advice, dismissAdvice: () => setAdvice(null), showOpen, setShowOpen, showSubject, expandKey, requestShow: () => { setShowOpen(true); setExpandKey((n) => n + 1); } };
}
