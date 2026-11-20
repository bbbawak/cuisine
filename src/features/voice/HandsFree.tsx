import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { ChefVoiceMeter, type ChefVoiceState } from '@/kit/Premium';
import { useTheme } from '@/theme/ThemeProvider';
import {
  HELP_LINE, handleUtterance, initialVoiceState, normalize, parseVoiceCommand, speakable, spokenDuration,
  type VoiceContext, type VoiceEffect, type VoiceMode, type VoiceState,
} from '../../../shared/hands-free';
import { assessReadiness, type Criteria, type Evidence } from '../../../shared/readiness';
import { ReadinessPanel } from '@/features/voice/ReadinessPanel';
import { speakEnglish, stopEnglishVoice } from '@/lib/englishVoice';

// The voice layer sits on top of Cook Mode. It hears the cook, turns what it heard into one of a fixed set of commands
// (shared/hands-free.js), and asks Cook Mode to do the work. Every command also has a button on this card or on Cook Mode.

type SpeechResult = { transcript: string; confidence: number };
type Recognition = {
  continuous: boolean; interimResults: boolean; lang: string; maxAlternatives: number;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<SpeechResult> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

export type HandsFreeProps = {
  steps: string[];
  step: number;
  ingredients: VoiceContext['ingredients'];
  stepIngredients: VoiceContext['ingredients'];
  substitutions?: string[];
  pantry?: VoiceContext['pantry'];
  timers: { id: string; label: string; seconds: number; running: boolean }[];
  cue: { minutes: number; purpose?: string } | null;
  // The cooking companion: what this step needs, what the cook has reported, and what the app (not the model) knows about the session.
  recipe?: VoiceContext['recipe'];
  criteria?: Criteria | null;
  evidence?: Evidence;
  stepStartedAt?: number;
  timerFinished?: boolean;
  mode?: VoiceMode;
  guidancePaused?: boolean;
  // Raised when Chef (voice, a button or a tool) wants Show Chef: it opens the full card. It never opens a camera.
  expandKey?: number;
  onMode?: (mode: VoiceMode) => void;
  onGuidance?: (paused: boolean) => void;
  onEffect?: (effect: VoiceEffect) => void;
  onAnswerCheck?: (checkId: string, optionId: string) => void;
  onTemperature?: (value: number, unit: 'C' | 'F') => void;
  onShowChef?: () => void;
  onGoto: (step: number) => void;
  onAddTimer: (seconds: number, label: string) => void;
  onCancelTimer: (id: string | 'all') => void;
  onFinish: () => void;
  liveMic?: boolean;
  onCoach: (question?: string) => void;
  children?: React.ReactNode;
  onClose: () => void;
  onListeningChange?: (listening: boolean) => void;
};

type Phase = 'off' | 'starting' | 'listening' | 'speaking' | 'paused' | 'denied' | 'unsupported' | 'offline' | 'nomic' | 'error';
type Turn = { id: number; heard: string; said: string; status: string };

const PREFS = 'cuisine.handsFree';
type Prefs = { mode: VoiceMode; rate: number; consented: boolean; detail: 'short' | 'full' };
const defaults: Prefs = { mode: 'guided', rate: 1, consented: false, detail: 'full' };

function recognitionCtor(): RecognitionCtor | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return scope.SpeechRecognition || scope.webkitSpeechRecognition || null;
}

function canSpeak() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

const LABELS: Record<Phase, string> = {
  off: 'Microphone off',
  starting: 'Starting the microphone…',
  listening: 'Listening',
  speaking: 'Chef is speaking · say “pause” or “next step” to interrupt',
  paused: 'Voice guidance paused · timers are still running',
  denied: 'Microphone blocked · use the buttons or type a command',
  unsupported: 'This browser has no speech recognition · use the buttons or type a command',
  offline: 'Offline · speech recognition needs a connection · use the buttons or type a command',
  nomic: 'No microphone found · use the buttons or type a command',
  error: 'Speech recognition stopped · tap the microphone to try again',
};

function chefState(phase: Phase, thinking: boolean): ChefVoiceState {
  if (thinking) return 'thinking';
  if (phase === 'listening') return 'listening';
  if (phase === 'speaking') return 'speaking';
  if (phase === 'starting') return 'connecting';
  if (phase === 'paused') return 'paused';
  if (phase === 'denied' || phase === 'unsupported' || phase === 'offline' || phase === 'nomic' || phase === 'error') return 'error';
  return 'idle';
}

export function HandsFree(props: HandsFreeProps) {
  const { colors } = useTheme();
  const [prefs, setPrefs] = useState<Prefs>(defaults);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [phase, setPhase] = useState<Phase>(() => (Platform.OS === 'web' && !recognitionCtor() ? 'unsupported' : 'off'));
  const [interim, setInterim] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [typed, setTyped] = useState('');
  const [voice, setVoice] = useState<VoiceState>(() => initialVoiceState());
  const [askingConsent, setAskingConsent] = useState(false);
  const [coachOffer, setCoachOffer] = useState<string | null>(null);
  const scroller = useRef<ScrollView | null>(null);
  useEffect(() => { if (askingConsent) scroller.current?.scrollTo({ y: 0, animated: false }); }, [askingConsent]);
  const [speechOut, setSpeechOut] = useState(true);
  // Open for the first look and the consent, then small while cooking so the step stays the biggest thing on screen.
  const [expanded, setExpanded] = useState(true);

  const latest = useRef(props);
  latest.current = props;
  const voiceRef = useRef(voice);
  const prefsRef = useRef(prefs);
  const recognition = useRef<Recognition | null>(null);
  const wanted = useRef(false);
  const speaking = useRef('');
  const turnId = useRef(0);
  const restarts = useRef(0);
  const lastStep = useRef(props.step);
  const voiceMoved = useRef<number | null>(null);
  const previousSeconds = useRef<Record<string, number>>({});
  const pausedRef = useRef(false);
  const speechOutRef = useRef(true);

  useEffect(() => {
    AsyncStorage.getItem(PREFS).then((raw) => {
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as Partial<Prefs>;
        const next: Prefs = { mode: saved.mode === 'ask' ? 'ask' : saved.mode === 'coach' ? 'coach' : 'guided', rate: Math.min(1.5, Math.max(0.6, Number(saved.rate) || 1)), consented: saved.consented === true, detail: saved.detail === 'short' ? 'short' : 'full' };
        // A mode the session already holds (restored, or changed by voice) wins over the saved default.
        if (latest.current.mode) next.mode = latest.current.mode;
        setPrefs(next);
        prefsRef.current = next;
        const nextVoice = { ...voiceRef.current, mode: next.mode, rate: next.rate, detail: next.detail };
        voiceRef.current = nextVoice;
        setVoice(nextVoice);
      } catch { /* a damaged preference falls back to the defaults */ }
    }).catch(() => undefined).finally(() => setPrefsLoaded(true));
  }, []);

  const savePrefs = useCallback((patch: Partial<Prefs>) => {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    setPrefs(next);
    AsyncStorage.setItem(PREFS, JSON.stringify(next)).catch(() => undefined);
  }, []);

  const stopSpeaking = useCallback(() => {
    speaking.current = '';
    stopEnglishVoice();
  }, []);

  const speak = useCallback((text: string) => {
    if (!text || !speechOutRef.current) return;
    speaking.current = text;
    if (wanted.current) setPhase((value) => (value === 'listening' ? 'speaking' : value));
    const finish = () => { speaking.current = ''; setPhase((value) => (value === 'speaking' ? 'listening' : value)); };
    speakEnglish(text, Math.min(1.02, Math.max(0.95, voiceRef.current.rate || 1))).then(finish, finish);
  }, []);

  const log = useCallback((heard: string, said: string, status: string) => {
    turnId.current += 1;
    setTurns((list) => [{ id: turnId.current, heard, said, status }, ...list].slice(0, 5));
  }, []);

  const turnOff = useCallback((next: Phase = 'off') => {
    wanted.current = false;
    try { recognition.current?.abort(); } catch { /* already stopped */ }
    recognition.current = null;
    stopSpeaking();
    setInterim('');
    setPhase(next);
    latest.current.onListeningChange?.(false);
  }, [stopSpeaking]);

  const apply = useCallback((effects: VoiceEffect[]) => {
    const current = latest.current;
    for (const effect of effects) {
      if (effect.type === 'goto') { voiceMoved.current = effect.step; current.onGoto(effect.step); }
      else if (effect.type === 'timer.add') current.onAddTimer(effect.seconds, effect.label);
      else if (effect.type === 'timer.cancel') current.onCancelTimer(effect.id);
      else if (effect.type === 'timer.cancelAll') current.onCancelTimer('all');
      else if (effect.type === 'finish') { turnOff('off'); current.onFinish(); }
      // An open question never switches the screen or the microphone by itself. It is offered, and the cook chooses.
      else if (effect.type === 'coach') setCoachOffer(effect.question);
      else if (effect.type === 'mic.off') turnOff('off');
      else if (effect.type === 'rate') savePrefs({ rate: effect.value });
      else if (effect.type === 'detail') savePrefs({ detail: effect.value });
      else if (effect.type === 'guidance') { pausedRef.current = effect.paused; setPhase((value) => (effect.paused ? 'paused' : value === 'paused' ? 'listening' : value)); current.onGuidance?.(effect.paused); }
      else if (effect.type === 'mode') { savePrefs({ mode: effect.value }); current.onMode?.(effect.value); }
      else if (effect.type === 'show') { setExpanded(true); current.onShowChef?.(); current.onEffect?.(effect); }
      else if (effect.type === 'observe' || effect.type === 'temperature' || effect.type === 'advice' || effect.type === 'hazard') current.onEffect?.(effect);
    }
  }, [savePrefs, turnOff]);

  // One utterance in. `confidence` is the recognizer's own number, or 1 for typed text.
  const hear = useCallback((text: string, confidence: number | undefined, from: 'voice' | 'typed') => {
    const current = latest.current;
    const context: VoiceContext = {
      now: Date.now(), steps: current.steps, step: current.step, ingredients: current.ingredients, stepIngredients: current.stepIngredients,
      timers: current.timers, cue: current.cue, substitutions: current.substitutions, pantry: current.pantry,
      recipe: current.recipe, criteria: current.criteria, evidence: current.evidence, timerFinished: current.timerFinished,
      elapsedSeconds: current.stepStartedAt ? Math.max(0, Math.round((Date.now() - current.stepStartedAt) / 1000)) : undefined,
    };
    // Our own voice coming back through the microphone is not the cook.
    if (from === 'voice' && speaking.current && normalize(speaking.current).includes(normalize(text))) return;
    // While guidance is paused, spoken words are ignored except "resume" and "mic off".
    // A fire or burning is never ignored, even with guidance paused.
    if (from === 'voice' && pausedRef.current) {
      const heard = parseVoiceCommand(text);
      if (!['resume', 'micOff'].includes(heard.intent) && !(heard.intent === 'problem' && ['fire', 'burning'].includes(String(heard.args.id)))) return;
    }
    const wasPaused = pausedRef.current;
    const turn = handleUtterance(voiceRef.current, { text, confidence: from === 'typed' ? 1 : confidence }, context);
    voiceRef.current = turn.state;
    setVoice(turn.state);
    if (turn.status === 'duplicate' || turn.status === 'empty') return;
    if (turn.say || turn.status === 'confirm') log(text, turn.say, turn.status);
    else if (turn.status !== 'unknown' && turn.status !== 'ignored') log(text, '', turn.status);
    apply(turn.effects);
    const resumed = turn.effects.some((effect) => effect.type === 'guidance' && !effect.paused);
    const urgent = turn.status === 'urgent';
    if (turn.say && (urgent || ((from === 'voice' || wanted.current) && (!wasPaused || resumed)))) {
      if (turn.effects.some((effect) => effect.type === 'goto' || effect.type === 'timer.add')) stopSpeaking();
      speak(speakable(turn.say));
    }
  }, [apply, log, speak, stopSpeaking]);

  const begin = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) { setPhase('unsupported'); return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setPhase('offline'); return; }
    try { recognition.current?.abort(); } catch { /* none running */ }
    const engine = new Ctor();
    engine.continuous = true;
    engine.interimResults = true;
    engine.maxAlternatives = 1;
    engine.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
    engine.onstart = () => { restarts.current = 0; setExpanded(false); setPhase((value) => (value === 'starting' || value === 'error' ? 'listening' : value)); };
    engine.onresult = (event) => {
      let partial = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const best = result[0];
        if (!best) continue;
        if (result.isFinal) {
          setInterim('');
          hear(best.transcript, best.confidence, 'voice');
        } else partial += best.transcript;
      }
      setInterim(partial.trim());
    };
    engine.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') { turnOff('denied'); return; }
      if (event.error === 'audio-capture') { turnOff('nomic'); return; }
      if (event.error === 'network') { turnOff('offline'); return; }
      turnOff('error');
    };
    // Browsers end a recognition session after a pause. While the cook wants to listen, start the next one.
    engine.onend = () => {
      if (!wanted.current) return;
      restarts.current += 1;
      if (restarts.current > 40) { turnOff('error'); return; }
      setTimeout(() => { if (wanted.current) { try { engine.start(); } catch { /* already started */ } } }, 250);
    };
    recognition.current = engine;
    wanted.current = true;
    setPhase('starting');
    try { engine.start(); latest.current.onListeningChange?.(true); } catch { turnOff('error'); }
  }, [hear, turnOff]);

  const toggleMic = () => {
    if (props.liveMic) { turnOff('off'); props.onCoach(); return; }
    if (wanted.current) { turnOff('off'); return; }
    if (!prefsRef.current.consented) { setAskingConsent(true); return; }
    pausedRef.current = false;
    begin();
  };

  // Leaving Cook Mode, closing the card, or hiding the tab always releases the microphone.
  useEffect(() => () => { wanted.current = false; try { recognition.current?.abort(); } catch { /* none */ } stopEnglishVoice(); latest.current.onListeningChange?.(false); }, []);
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onHide = () => { if (document.visibilityState === 'hidden' && wanted.current) turnOff('off'); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [turnOff]);

  // In Guided mode the chef reads the step aloud when the cook moves with a button, too. Voice moves are read by the command itself.
  useEffect(() => {
    if (props.step === lastStep.current) return;
    lastStep.current = props.step;
    if (voiceMoved.current === props.step) { voiceMoved.current = null; return; }
    voiceMoved.current = null;
    if (!wanted.current || pausedRef.current) return;
    // Ask Chef mode stays quiet until asked. Guided reads the step. Extra coaching reads it and says what to look for.
    if (voiceRef.current.mode === 'ask') return;
    const text = props.steps[props.step];
    if (!text) return;
    const look = voiceRef.current.mode === 'coach' ? props.criteria?.expected?.[0] : '';
    speak(`Step ${props.step + 1}${voiceRef.current.detail === 'short' ? '' : ` of ${props.steps.length}`}. ${speakable(text)}${look ? ` Look for this: ${speakable(look, 160)}` : ''}`);
  }, [props.step, props.steps, props.criteria, speak]);

  // A timer that ends is announced, once. It never moves the recipe and never claims the food is done.
  useEffect(() => {
    for (const timer of props.timers) {
      const before = previousSeconds.current[timer.id];
      previousSeconds.current[timer.id] = timer.seconds;
      if (before !== undefined && before > 0 && timer.seconds === 0 && wanted.current && !pausedRef.current) {
        const criteria = latest.current.criteria;
        let question = '';
        if (voiceRef.current.mode === 'coach' && criteria && (criteria.checks.length || criteria.measured)) {
          const out = assessReadiness(criteria, { ...(latest.current.evidence || {}), timerFinished: true });
          const open = out.missing[0];
          if (open) {
            question = open.question;
            const next = { ...voiceRef.current, pending: open.id === 'temperature' ? { type: 'reading' as const, at: Date.now() } : { type: 'check' as const, id: open.id, at: Date.now() } };
            voiceRef.current = next; setVoice(next);
          }
        }
        speak(`${timer.label || 'A timer'} has finished. A timer is only a reminder: it does not mean the food is done. ${question || 'Check the food.'} I will not move on until you say next step.`);
        log('', `${timer.label || 'Timer'} finished${question ? `. ${question}` : ''}`, 'timer');
      }
    }
  }, [props.timers, speak, log]);

  const setMode = (mode: VoiceMode, fromCook = true) => {
    savePrefs({ mode });
    const next = { ...voiceRef.current, mode, pending: null };
    voiceRef.current = next;
    setVoice(next);
    if (fromCook) latest.current.onMode?.(mode);
  };
  // The session is the source of truth: a restored or tool-changed mode, pause, or Show Chef request reaches this card from outside.
  useEffect(() => { if (props.mode && props.mode !== voiceRef.current.mode) setMode(props.mode, false); }, [props.mode]);
  useEffect(() => {
    if (props.guidancePaused === undefined || props.guidancePaused === pausedRef.current) return;
    pausedRef.current = props.guidancePaused;
    voiceRef.current = { ...voiceRef.current, paused: props.guidancePaused };
    setPhase((value) => (props.guidancePaused ? (value === 'off' ? value : 'paused') : value === 'paused' ? 'listening' : value));
  }, [props.guidancePaused]);
  useEffect(() => { if (props.expandKey) setExpanded(true); }, [props.expandKey]);

  const assessment = useMemo(() => (props.criteria ? assessReadiness(props.criteria, { ...(props.evidence || {}), timerFinished: props.timerFinished, elapsedSeconds: props.stepStartedAt ? Math.max(0, Math.round((Date.now() - props.stepStartedAt) / 1000)) : undefined }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.criteria, props.evidence, props.timerFinished, props.step, props.timers]);
  const readiness = props.criteria && assessment ? (
    <ReadinessPanel criteria={props.criteria} assessment={assessment}
      onAnswer={(checkId, optionId) => latest.current.onAnswerCheck?.(checkId, optionId)}
      onTemperature={(value, unit) => latest.current.onTemperature?.(value, unit)} />
  ) : null;

  const run = (text: string) => hear(text, 1, 'typed');
  const active = phase === 'listening' || phase === 'speaking' || phase === 'starting' || phase === 'paused';
  const dot = phase === 'listening' ? colors.success : phase === 'speaking' ? colors.accent : phase === 'paused' ? colors.warning : colors.line;
  const pending = voice.pending && Date.now() - voice.pending.at < 9000 ? voice.pending : null;
  const timersLine = useMemo(() => props.timers.length ? props.timers.map((timer) => `${timer.label || 'Timer'} ${timer.seconds <= 0 ? 'finished' : spokenDuration(timer.seconds)}`).join(' · ') : '', [props.timers]);

  const pill = (label: string, onPress: () => void, key: string, selected = false) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', borderWidth: 1, borderColor: selected ? colors.accentFill : colors.line, backgroundColor: selected ? colors.accentSoft : pressed ? colors.surfaceSoft : colors.surface })}>
      <Text style={{ color: selected ? colors.accent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );

  const modePills = (
    <>
      {pill('Guided', () => setMode('guided'), 'guided', voice.mode === 'guided')}
      {pill('Ask Chef', () => setMode('ask'), 'ask', voice.mode === 'ask')}
      {pill('Extra coaching', () => setMode('coach'), 'coach', voice.mode === 'coach')}
    </>
  );

  const coachCard = coachOffer ? (
    <View accessibilityRole="alert" style={{ gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>AI Chef live voice can answer: “{coachOffer}”</Text>
      <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19 }}>Live voice uses your microphone and sends audio to OpenAI.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {pill('Open live voice', () => { const question = coachOffer; setCoachOffer(null); turnOff('off'); latest.current.onCoach(question || undefined); }, 'coach-open')}
        {pill('Not now', () => setCoachOffer(null), 'coach-dismiss')}
      </View>
    </View>
  ) : null;

  const meter = chefState(phase, false);

  if (!expanded && !askingConsent) {
    const last = turns[0];
    return (
      <View accessibilityLabel="Cuisine Chef" style={{ borderRadius: 18, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', flexShrink: 1, minHeight: 0 }}>
      {/* Pinned: the microphone, the modes and the main buttons never scroll away or sit under anything. */}
      <View style={{ gap: 8, padding: 12 }}>
        <ChefVoiceMeter state={meter} compact />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={props.liveMic ? 'Talk with Chloe' : wanted.current || active ? 'Turn microphone off' : 'Turn microphone on'} accessibilityState={{ selected: active }} disabled={!props.liveMic && (phase === 'unsupported' || !prefsLoaded)} onPress={toggleMic}
            style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.accentFill : colors.surface, borderWidth: 2, borderColor: active ? colors.accentFill : colors.line }}>
            <Text style={{ color: active ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 11 }}>{props.liveMic ? 'Talk' : active ? 'Mic on' : 'Mic off'}</Text>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} />
              <Text accessibilityLiveRegion="polite" numberOfLines={2} style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{props.liveMic && phase === 'unsupported' ? 'Type a command or talk with Chloe' : LABELS[phase]}</Text>
            </View>
            {interim ? <Text numberOfLines={1} style={{ color: colors.textMuted, fontStyle: 'italic', fontSize: 13 }}>Hearing: “{interim}”</Text> : null}
          </View>
          {pill('Controls', () => setExpanded(true), 'controls')}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {modePills}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {pill(wanted.current || active ? 'Talking' : 'Talk', () => toggleMic(), 'talk-compact', Boolean(wanted.current || active))}
          {pill('Show Chef', () => { setExpanded(true); props.onShowChef?.(); }, 'show-compact')}
          {pill('Timers', () => run('how much time is left'), 'timers-compact')}
          {pill(phase === 'paused' ? 'Resume' : 'Pause', () => run(phase === 'paused' ? 'resume' : 'pause'), 'pause-compact', phase === 'paused')}
          {pill('Close', () => { turnOff('off'); props.onClose(); }, 'close-compact')}
        </View>
      </View>
      <ScrollView style={{ flexShrink: 1, minHeight: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 12 }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
        {coachCard}
        {pending?.type === 'confirm' ? (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', flex: 1 }}>Waiting for yes or no</Text>
            {pill('Yes', () => run('yes'), 'yes')}
            {pill('No', () => run('no'), 'no')}
          </View>
        ) : null}
        {pending?.type === 'duration' ? <Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold' }}>Waiting for a time, like “ten minutes”</Text> : null}
        {timersLine ? <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Timers: {timersLine}</Text> : null}
        {last ? (
          <Text numberOfLines={3} accessibilityLiveRegion="polite" style={{ color: colors.textMuted, fontSize: 13, lineHeight: 18 }}>
            {last.heard ? `“${last.heard}” · ` : ''}<Text style={{ color: colors.text }}>{last.said}</Text>
          </Text>
        ) : null}
        {voice.mode === 'coach' ? readiness : null}
        {props.children}
      </ScrollView>
      </View>
    );
  }

  return (
    <View accessibilityLabel="Cuisine Chef" style={{ borderRadius: 18, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', flexShrink: 1, minHeight: 0 }}>
      {/* Pinned: the microphone, the mode, and the text box never scroll out of reach. */}
      <View style={{ gap: 8, padding: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={props.liveMic ? 'Talk with Chloe' : wanted.current || active ? 'Turn microphone off' : 'Turn microphone on'} accessibilityState={{ selected: active }} disabled={!props.liveMic && (phase === 'unsupported' || !prefsLoaded)} onPress={toggleMic}
            style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.accentFill : colors.surface, borderWidth: 2, borderColor: active ? colors.accentFill : colors.line, opacity: phase === 'unsupported' ? 0.5 : 1 }}>
            <Text style={{ color: active ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>{props.liveMic ? 'Talk' : active ? 'Mic on' : 'Mic off'}</Text>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>Chloe</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12 }}>Your cooking companion</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} />
              <Text accessibilityLiveRegion="polite" numberOfLines={2} style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13, lineHeight: 18 }}>{props.liveMic && phase === 'unsupported' ? 'Type a command or talk with Chloe' : LABELS[phase]}</Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close Chloe" onPress={() => { turnOff('off'); props.onClose(); }} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.textMuted, fontSize: 22 }}>×</Text>
          </Pressable>
        </View>
        <ChefVoiceMeter state={meter} />
        {interim ? <Text numberOfLines={1} style={{ color: colors.textMuted, fontStyle: 'italic' }}>Hearing: “{interim}”</Text> : null}
        {pending?.type === 'confirm' ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', flex: 1 }}>Waiting for yes or no</Text>
            {pill('Yes', () => run('yes'), 'yes')}
            {pill('No', () => run('no'), 'no')}
          </View>
        ) : null}
        {pending?.type === 'duration' ? <Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold' }}>Waiting for a time, like “ten minutes”</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {modePills}
          {active ? pill('Minimize', () => setExpanded(false), 'minimize') : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput
            accessibilityLabel="Type a command"
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => { if (typed.trim()) { run(typed.trim()); setTyped(''); } }}
            placeholder="Or type a command, like “next step”"
            placeholderTextColor={colors.textMuted}
            returnKeyType="send"
            style={{ flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.text }}
          />
          {pill('Send', () => { if (typed.trim()) { run(typed.trim()); setTyped(''); } }, 'send')}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {pill(wanted.current || active ? 'Talking' : 'Talk', () => toggleMic(), 'talk', Boolean(wanted.current || active))}
          {pill('Show Chef', () => props.onShowChef?.(), 'show')}
          {pill('Timers', () => run('how much time is left'), 'timers')}
          {pill(phase === 'paused' ? 'Resume' : 'Pause', () => run(phase === 'paused' ? 'resume' : 'pause'), 'pause', phase === 'paused')}
        </View>
      </View>
      <ScrollView ref={scroller} style={{ flexShrink: 1, minHeight: 0, borderTopWidth: 1, borderTopColor: colors.line }} contentContainerStyle={{ gap: 12, padding: 12 }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>Say “next step”, “repeat”, or “set a timer for ten minutes”. Say “help” for all of them.</Text>
      {coachCard}

      {askingConsent ? (
        <View style={{ gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Before the microphone turns on</Text>
          <Text style={{ color: colors.text, lineHeight: 21 }}>Hands-free uses your browser’s speech recognition. In Chrome and Edge your voice is sent to the browser’s speech service (Google or Microsoft) to be turned into text. Cuisine does not record your voice and does not save what you say. It uses the text only to run the command.</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>The microphone is only on while the green dot shows. It turns off when you leave Cook Mode or hide the tab. Every command also has a button.</Text>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Button label="Allow and start listening" onPress={() => { savePrefs({ consented: true }); setAskingConsent(false); pausedRef.current = false; begin(); }} />
            <Button label="Not now" variant="secondary" onPress={() => setAskingConsent(false)} />
          </View>
        </View>
      ) : null}

      <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19 }}>
        {voice.mode === 'guided' ? 'Guided: the chef reads each step when you move, and answers the cooking commands.' : voice.mode === 'ask' ? 'Ask Chef: quiet until you ask. It still speaks up at once for fire, smoke, or a finished timer. For an open question, AI Chef live voice is offered here, and it only starts when you choose it.' : 'Extra coaching: the chef reads each step, says what to look for, and asks you the check question when a timer ends. Your answers are your own report.'}
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {pill('Repeat step', () => run('repeat'), 'repeat')}
        {pill('Read ingredients', () => run('read the ingredients'), 'ingredients')}
        {pill('Time left', () => run('how much time is left'), 'left')}
        {props.cue ? pill(`Start ${props.cue.minutes} min timer`, () => run('start the timer'), 'cue') : null}
        {pill(phase === 'paused' ? 'Resume guidance' : 'Pause guidance', () => run(phase === 'paused' ? 'resume' : 'pause'), 'pause', phase === 'paused')}
        {pill('Slower', () => run('speak slower'), 'slower')}
        {pill('Faster', () => run('speak faster'), 'faster')}
        {pill(voice.detail === 'short' ? 'Short answers: on' : 'Short answers: off', () => run(voice.detail === 'short' ? 'more detail' : 'keep it short'), 'detail', voice.detail === 'short')}
        {canSpeak() ? pill(speechOut ? 'Mute voice' : 'Unmute voice', () => { const next = !speechOut; speechOutRef.current = next; setSpeechOut(next); if (!next) stopSpeaking(); }, 'mute', !speechOut) : null}
      </View>
      {timersLine ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>Timers: {timersLine}</Text> : null}
      {readiness}

      {turns.length ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
          {turns.map((turn) => (
            <View key={turn.id} style={{ gap: 2, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: turn.status === 'confirm' ? colors.warning : turn.status === 'unclear' ? colors.error : colors.line }}>
              {turn.heard ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>You said: “{turn.heard}”</Text> : null}
              {turn.said ? <Text style={{ color: colors.text, lineHeight: 21 }}>{turn.said}</Text> : null}
            </View>
          ))}
        </View>
      ) : <Text style={{ color: colors.textMuted, fontSize: 13 }}>{HELP_LINE}</Text>}

      <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>
        Pausing guidance only stops the voice. It does not pause your stove, your oven, or your timers. A timer ending is a reminder to check the food, not proof it is done. Tested in English only. Speech recognition quality depends on your browser, microphone, and kitchen noise.
      </Text>
      {props.children}
      </ScrollView>
    </View>
  );
}
