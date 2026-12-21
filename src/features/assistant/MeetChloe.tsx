import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { MEET_SLIDES } from '@/features/assistant/meetChloeSlides';

type Props = {
  onClose: () => void;
  onTry: () => void;
};

export function MeetChloe({ onClose, onTry }: Props) {
  const reduce = useReduceMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState<'idle' | 'you' | 'chloe'>('idle');
  const [touchX, setTouchX] = useState<number | null>(null);
  const slide = MEET_SLIDES[index];
  const prompts = ['“What can I cook tonight?”', '“Compare these groceries near me.”', '“What’s the next step?”'];
  const [prompt, setPrompt] = useState(0);

  useEffect(() => {
    if (reduce || slide.id !== 'meet') return undefined;
    const timer = setInterval(() => setPrompt((value) => (value + 1) % prompts.length), 2200);
    return () => clearInterval(timer);
  }, [reduce, slide.id, prompts.length]);

  useEffect(() => {
    if (playing === 'idle') return undefined;
    const timer = setTimeout(() => setPlaying((value) => value === 'you' ? 'chloe' : 'idle'), 3200);
    return () => clearTimeout(timer);
  }, [playing]);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') setIndex((value) => Math.min(MEET_SLIDES.length - 1, value + 1));
      if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1));
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const go = (next: number) => {
    setPlaying('idle');
    setIndex(Math.max(0, Math.min(MEET_SLIDES.length - 1, next)));
  };

  const shownYou = playing === 'chloe' ? null : slide.you;
  const shownChloe = playing === 'you' ? null : slide.chloe;

  return (
    <View style={styles.root} accessibilityViewIsModal accessibilityLabel="Meet Chloe">
      <View style={styles.top}>
        <Text style={styles.kicker}>Meet Chloe</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close Meet Chloe" onPress={onClose}><Text style={styles.close}>Close</Text></Pressable>
      </View>
      <View
        style={styles.body}
        onTouchStart={(event) => setTouchX(event.nativeEvent.pageX)}
        onTouchEnd={(event) => {
          if (touchX == null) return;
          const delta = event.nativeEvent.pageX - touchX;
          if (delta < -48) go(index + 1);
          if (delta > 48) go(index - 1);
          setTouchX(null);
        }}
      >
        <Text accessibilityRole="header" style={styles.headline}>{slide.headline}</Text>
        <View style={styles.caption} accessibilityLiveRegion="polite">
          {shownYou ? <Text style={styles.you}>{shownYou}</Text> : null}
          {shownChloe ? <Text style={styles.chloeLine}>{shownChloe}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={playing === 'idle' ? 'Play example' : 'Pause example'} onPress={() => setPlaying((value) => value === 'idle' ? 'you' : 'idle')}>
          <Text style={styles.play}>{playing === 'idle' ? 'Play' : 'Pause'}</Text>
        </Pressable>
      </View>
      <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: MEET_SLIDES.length, now: index + 1 }} accessibilityLabel={`Slide ${index + 1} of ${MEET_SLIDES.length}`}>
        <View style={[styles.barFill, { width: `${((index + 1) / MEET_SLIDES.length) * 100}%` }]} />
      </View>
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous slide" disabled={index === 0} onPress={() => go(index - 1)} style={[styles.navBtn, index === 0 && styles.navOff]}>
          <Text style={styles.navText}>Previous</Text>
        </Pressable>
        {slide.id === 'meet' || slide.id === 'close' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Try Chloe Voice" onPress={onTry}>
            <Text style={styles.navText}>{slide.id === 'meet' ? 'Try Chloe' : 'Talk to Chloe'}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Next slide" disabled={index === MEET_SLIDES.length - 1} onPress={() => go(index + 1)} style={[styles.navBtn, index === MEET_SLIDES.length - 1 && styles.navOff]}>
          <Text style={styles.navText}>Next</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1B3328', paddingTop: 28, paddingHorizontal: 28, paddingBottom: 20 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { color: '#C9D2C4', fontFamily: 'Figtree_400Regular', fontSize: 12, padding: 8 },
  body: { flex: 1, justifyContent: 'center', gap: 28 },
  kicker: { color: '#C9D2C4', fontFamily: 'Figtree_400Regular', fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  headline: { color: '#F4F1EA', fontFamily: 'Fraunces_600SemiBold', fontSize: 40, lineHeight: 46, letterSpacing: -0.6, maxWidth: 520 },
  caption: { gap: 12, minHeight: 88 },
  you: { color: '#F4F1EA', fontFamily: 'Fraunces_600SemiBold', fontSize: 18, lineHeight: 26 },
  chloeLine: { color: '#C9D2C4', fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 },
  play: { color: '#8EA08A', fontFamily: 'Figtree_400Regular', fontSize: 12, letterSpacing: 0.4 },
  bar: { height: 1, backgroundColor: 'rgba(244,241,234,0.18)', marginBottom: 12 },
  barFill: { height: 1, backgroundColor: '#F4F1EA' },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { minWidth: 88, minHeight: 44, justifyContent: 'center' },
  navOff: { opacity: 0.35 },
  navText: { color: '#F4F1EA', fontFamily: 'Figtree_400Regular', fontSize: 13, letterSpacing: 0.4 },
});
