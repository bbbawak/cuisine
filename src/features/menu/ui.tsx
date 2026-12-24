import { LinearGradient } from 'expo-linear-gradient';
import { useReduceTransparency } from '@/kit/useReduceTransparency';
import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { useWindowDimensions } from '@/kit/appWindow';
import { usePathname, useRouter } from 'expo-router';
import { getApiUrl } from '@/utils/api';
import React, { useCallback, useEffect, useState, useRef } from 'react';
import { Animated, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { Rise, usePress, usePageArrival } from '@/kit/Motion';
import { Recipe } from '@/lib/chefApi';
import { Suggestions, SuggestKind } from '@/features/menu/complete';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DestinationHeading } from '@/kit/DestinationHeading';
import { BrandBar } from '@/kit/BrandBar';
import { elevation } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { cardTime } from '@/lib/time';
import { mealExperience } from '../../../shared/recipe-quality';
import { recipeSourceLine } from '../../../shared/recipe-provenance';
import { usePhotoUri } from '@/kit/Photo';
import { canDisplayRecipePhoto } from '../../../shared/dish-photo-fit';
import { photoCandidates } from '../../../shared/card-photo';

export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const request = useRef(0);
  const mounted = useRef(false);
  const held = useRef<T | null>(null);
  const reload = useCallback(() => {
    const id = ++request.current;
    if (!held.current) setLoading(true);
    setError('');
    Promise.resolve().then(load)
      .then((value) => { if (mounted.current && id === request.current) { held.current = value; setData(value); } })
      .catch(() => { if (mounted.current && id === request.current) setError('offline'); })
      .finally(() => { if (mounted.current && id === request.current) setLoading(false); });
  }, [load]);
  useEffect(() => {
    mounted.current = true;
    reload();
    return () => { mounted.current = false; request.current += 1; };
  }, [reload]);
  return { data, error, loading, reload };
}

export function Page({
  title,
  subtitle,
  children,
  wide,
  bare,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
  bare?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const reduceTransparency = useReduceTransparency();
  const router = useRouter();
  const path = usePathname();
  const arrival = usePageArrival(path);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pageInset = width < 360 ? 12 : width < 720 ? 16 : width < 1024 ? 24 : 32;
  const tabRoot = ['/home', '/explore', '/home/cook', '/home/discover', '/home/meal-plan', '/kitchen', '/challenges', '/challenges/feed', '/menu'].includes(path);
  const showBack = !tabRoot && router.canGoBack();
  const pageScroll = useRef<ScrollView>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const scroller = () => pageScroll.current?.getScrollableNode?.() as HTMLElement | undefined;
    const nestedCanMove = (target: EventTarget | null, deltaY: number) => {
      const root = scroller();
      let node = target instanceof Element ? target : null;
      while (node && node !== root) {
        const style = window.getComputedStyle(node);
        const scrolls = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
        if (scrolls) {
          const goingDown = deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1;
          const goingUp = deltaY < 0 && node.scrollTop > 0;
          if (goingDown || goingUp) return true;
        }
        node = node.parentElement;
      }
      return false;
    };
    const move = (deltaY: number) => {
      const node = scroller();
      if (!node || Math.abs(deltaY) < 1) return false;
      const max = node.scrollHeight - node.clientHeight;
      if (max <= 1) return false;
      const next = Math.min(max, Math.max(0, node.scrollTop + deltaY));
      if (next === node.scrollTop) return false;
      node.scrollTop = next;
      return true;
    };
    const onWheel = (event: WheelEvent) => {
      const node = scroller();
      if (!node || !(event.target instanceof Node) || !node.contains(event.target)) return;
      if (nestedCanMove(event.target, event.deltaY)) return;
      if (move(event.deltaY)) event.preventDefault();
    };
    let touchY = 0;
    const onTouchStart = (event: TouchEvent) => {
      const node = scroller();
      if (!node || event.touches.length !== 1 || !(event.target instanceof Node) || !node.contains(event.target)) return;
      touchY = event.touches[0].clientY;
    };
    const onTouchMove = (event: TouchEvent) => {
      const node = scroller();
      if (!node || event.touches.length !== 1 || !(event.target instanceof Node) || !node.contains(event.target)) return;
      const nextY = event.touches[0].clientY;
      const delta = touchY - nextY;
      touchY = nextY;
      if (nestedCanMove(event.target, delta)) return;
      if (move(delta)) event.preventDefault();
    };
    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('touchstart', onTouchStart, { capture: true });
      window.removeEventListener('touchmove', onTouchMove, { capture: true });
    };
  }, []);
  const backButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={[styles.round, { backgroundColor: colors.accentSoft, borderWidth: 0 }]}>
      <View style={{ transform: [{ rotate: '180deg' }] }}>
        <Icon name="chev" color={colors.text} />
      </View>
    </Pressable>
  );
  return (
    <View style={{flex:1,backgroundColor:colors.background}}>
    {!reduceTransparency?<LinearGradient pointerEvents="none" colors={scheme==='dark'?['#1C1B22',colors.background,colors.background]:['#F0EDF4',colors.background,'#FAFAF8']} locations={[0,0.58,1]} start={{x:0,y:0}} end={{x:1,y:0.9}} style={StyleSheet.absoluteFillObject}/>:null}
    <ScrollView ref={pageScroll} {...(Platform.OS === 'web' ? { dataSet: { cuisinePage: 'true' } } : {})} style={{ flex: 1, backgroundColor: 'transparent', ...(Platform.OS === 'web' ? { overflowY: 'scroll' as const } : null) }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator contentContainerStyle={[styles.page, { paddingTop: (width >= 1024 ? 28 : 6) + insets.top, paddingBottom: 96, width: '100%', maxWidth: '100%', paddingHorizontal: pageInset, boxSizing: 'border-box' } as object]}>
      <Animated.View style={[styles.column, width < 600 && { gap: path==='/home' ? 12 : 18 }, wide ? styles.columnWide : null,arrival]}>
        <BrandBar />
        {showBack && bare ? backButton : null}
        {bare ? null : <Rise>
          <View style={styles.pageHeading}>
            {showBack ? backButton : null}
            <View style={styles.pageHeadingText}>
              <DestinationHeading title={title} detail={subtitle} />
            </View>
          </View>
        </Rise>}
        {children}
      </Animated.View>
    </ScrollView>
    </View>
  );
}

export function Status({
  loading,
  loadingLabel,
  error,
  empty,
  onRetry,
  children,
}: {
  loading: boolean;
  loadingLabel?: string;
  error?: string;
  empty?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  // Keep shelves and filters visible while matching. Callers must not paint a settled zero-count until !loading.
  if (loading) {
    return (
      <View style={{ gap: 16 }}>
        <View style={{ marginTop: 12, gap: 12, alignItems: 'flex-start' }}>
          <FindingMark color={colors.accent} />
          <Text style={[styles.body, { color: colors.textMuted }]}>{loadingLabel || 'Looking through the kitchen…'}</Text>
        </View>
        {children}
      </View>
    );
  }
  if (error) {
    return (
      <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.notice, { backgroundColor: colors.errorSoft }]}>
        <Text style={{ fontFamily: 'Figtree_700Bold', fontSize: 17, color: colors.error }}>Couldn’t load</Text>
        <Text style={[styles.body, { color: colors.error }]}>{error}</Text>
        {onRetry ? <Button label="Try again" onPress={onRetry} /> : null}
      </View>
    );
  }
  if (empty) return <View style={[styles.notice, { backgroundColor: colors.surfaceSoft }]}><Text style={[styles.body, { color: colors.textMuted }]}>{empty}</Text>{onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} /> : null}</View>;
  return <>{children}</>;
}

function FindingMark({ color }: { color: string }) {
  const reduce = useReduceMotion();
  const pulse = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduce, pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] });
  const fade = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  return (
    <View style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: `${color}18` }}>
      <Animated.View style={{ opacity: reduce ? 1 : fade, transform: [{ scale: reduce ? 1 : scale }] }}>
        <Icon name="utensils" size={26} color={color} />
      </Animated.View>
    </View>
  );
}

export function archiveDishName(recipe: { title?: string; cuisine?: string }) {
  return [recipe.title, recipe.cuisine].filter(Boolean).join(', ').slice(0, 120);
}

function recipeKind(recipe: Recipe) {
  const basic = mealExperience(recipe).label;
  if (recipe.family === 'variation') {
    const name = recipe.variation && recipe.variation !== 'simplified' ? recipe.variation : '';
    return [basic, name ? `Variation · ${name}` : 'Variation'].filter(Boolean).join(' · ');
  }
  if (recipe.family === 'recipe') return [basic, 'Another recipe'].filter(Boolean).join(' · ');
  if (recipe.family === 'dish') return [basic, 'Dish'].filter(Boolean).join(' · ');
  return basic;
}

export function RecipeCard({ recipe, href, wide, span, note, onOpen, detail, saved, onSave, onCook }: { recipe: Recipe; href: string; wide?: boolean; span?: 1 | 2 | 3; note?: string; onOpen?:()=>void; detail?: boolean; saved?: boolean; onSave?: () => void; onCook?: (recipe: Recipe) => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const reduce = useReduceMotion();
  const [lifted, setLifted] = useState(false);
  const [saveHot, setSaveHot] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const open = onOpen || (() => recipe.source === 'historical' ? router.push({ pathname: '/explore', params: { q: archiveDishName(recipe), mode: 'all' } }) : router.push(href));
  const ease = reduce ? undefined : ({ transitionProperty: 'transform, box-shadow, opacity', transitionDuration: '220ms', transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' } as object);
  return (
    <View style={[styles.card, span === 3 ? styles.cardThird : span === 2 || wide ? styles.cardHalf : null]}>
      {/* The whole card opens on click; the title is the button for keyboards and screen readers, so Save and Cook are not buttons inside a button. */}
      <Pressable accessible={false} focusable={false} onPress={open} onHoverIn={() => setLifted(true)} onHoverOut={() => setLifted(false)} style={{ flex: 1 }}>
      <View
        style={[
          styles.cardInner,
          ease,
          {
            backgroundColor: 'transparent',
            borderColor: 'transparent',
            shadowOpacity: 0,
            shadowRadius: lifted ? 16 : 12,
            shadowOffset: { width: 0, height: lifted ? 10 : 8 },
            transform: [{ translateY: lifted && !reduce ? -3 : 0 }],
          },
        ]}
      >
        <View style={{ overflow: 'hidden', borderRadius: 18 }}>
          <View style={[ease, { transform: [{ scale: lifted && !reduce ? 1.025 : 1 }] }]}>
            <DishPhoto recipe={recipe} style={styles.photo} slot={span === 3 ? 360 : span === 2 || wide ? 480 : 360} onImageLoaded={() => setImageReady(true)} onImageFailed={() => setImageReady(false)} />
          </View>
          {recipe.imageSource === 'generated' && recipe.image && imageReady ? <View pointerEvents="none" accessible accessibilityLabel={recipe.imageLabel || 'AI-generated image. Not a photograph of this dish.'} style={{ position: 'absolute', left: 12, top: 12, zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: colors.clearDark, borderWidth: 1, borderColor: colors.glassLine, paddingHorizontal: 9, paddingVertical: 4 }}><Icon name="sparkle" size={12} color="#FFFFFF" /><Text style={{ color: '#FFFFFF', fontFamily: 'Figtree_600SemiBold', fontSize: 11 }}>AI image</Text></View> : null}
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[ease, { position: 'absolute', left: 12, bottom: 12, zIndex: 2, borderRadius: 999, backgroundColor: colors.clearDarkStrong, borderWidth: 1, borderColor: colors.glassLine, paddingHorizontal: 10, paddingVertical: 5, opacity: lifted && !reduce ? 1 : 0, transform: [{ translateY: lifted && !reduce ? 0 : 8 }] }]}><Text style={{ color: '#F6F3EB', fontFamily: 'Figtree_600SemiBold', fontSize: 12 }}>{recipe.source === 'historical' ? 'Write recipe' : 'View recipe'}</Text></View>
        </View>
          {onSave ? <Pressable accessibilityRole="button" accessibilityLabel={saved ? `Remove ${recipe.title} from saved` : `Save ${recipe.title}`} accessibilityHint={saved ? 'Remove from saved recipes' : 'Save recipe'} accessibilityState={{ selected: Boolean(saved) }} onPress={(event) => { (event as { stopPropagation?: () => void }).stopPropagation?.(); onSave(); }} onHoverIn={() => setSaveHot(true)} onHoverOut={() => setSaveHot(false)} style={[styles.save, { backgroundColor: saveHot || saved ? colors.warningSoft : colors.surface, borderColor: colors.line, zIndex: 2 }]}><Icon name="heart" size={16} color={saved || saveHot ? colors.orange : colors.textMuted} />{saveHot ? <View style={[styles.tip, { backgroundColor: colors.text }]}><Text style={{ color: colors.surface, fontFamily: 'Figtree_600SemiBold', fontSize: 12 }}>{saved ? 'Saved' : 'Save recipe'}</Text></View> : null}</Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={(event) => { (event as { stopPropagation?: () => void }).stopPropagation?.(); open(); }}><Text style={[styles.cardTitle, { color: colors.text }]}>{recipe.title}</Text></Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 14, marginTop: 4 }}>
          {recipe.cuisine ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.orange }} /> : null}
          <Text style={[styles.cardMeta, { color: colors.textMuted, marginHorizontal: 0, marginTop: 0, flex: 1 }]}>
            {[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}
            {recipeKind(recipe) ? ` · ${recipeKind(recipe)}` : ''}
          </Text>
        </View>
        {note ? <Text style={[styles.cardNote, { color: note.startsWith('Missing 0') || note.startsWith('Simplified') ? colors.success : colors.accent }]}>{note}</Text> : null}
      </View>
      </Pressable>
    </View>
  );
}

const warmed = new Set<string>();

export function warmPhoto(uri?: string, cssWidth = 320) {
  const web = Platform.OS === 'web';
  const [source] = photoCandidates(uri, cssWidth, { web, origin: web ? '' : getApiUrl() });
  if (!source || warmed.has(source)) return;
  warmed.add(source);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    // Preload the card-sized WebP, never the 1–2 MB original PNG/JPEG.
    link.href = source;
    document.head.appendChild(link);
    return;
  }
  Image.prefetch(source).catch(() => undefined);
}

const PLATES = [
  { back: '#F1E9D9', ink: '#766B8B' },
  { back: '#EEE9DB', ink: '#6B6179' },
  { back: '#F3EBDD', ink: '#736881' },
];

// Recipes without a photo get a warm plate with the dish's initial instead of an empty box.
// Photos fade in over a soft placeholder instead of popping in; reduced motion shows them at once.
const PHOTO_LOAD_MS = 6000;

export function FadeImage({ uri, label, style, onError, onLoad, decorative, priority, slot }: { uri: string; label: string; style: object; onError?: () => void; onLoad?: () => void; decorative?: boolean; priority?: boolean; slot?: number }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const shown = React.useRef(new Animated.Value(Platform.OS === 'web' || reduce ? 1 : 0)).current;
  const [loaded, setLoaded] = useState(false);
  const loadedRef = React.useRef(false);
  const flat = StyleSheet.flatten(style) as { width?: number | string; position?: string };
  // Cards use width:'100%', which is not a number. Defaulting those to 480 asked for a 1280px WebP on every card.
  // A typical recipe card is ~320 CSS px, so that is the non-priority default. Heroes still take 720.
  const measured = typeof slot === 'number' ? slot : typeof flat?.width === 'number' ? flat.width : priority ? 720 : 320;
  const photo = usePhotoUri(uri, measured);
  const sized = photo.uri;
  const host = React.useRef<View>(null);
  const [inView, setInView] = useState(Boolean(priority) || Platform.OS !== 'web');
  React.useEffect(() => { if (priority) warmPhoto(uri, measured); }, [priority, uri, measured]);
  // Lazy web images must not start the hang timer until near the viewport — otherwise off-screen cards fail into empty plates.
  React.useEffect(() => {
    if (priority || Platform.OS !== 'web') { setInView(true); return undefined; }
    setInView(false);
    const node = host.current as unknown as Element | null;
    if (!node || typeof IntersectionObserver === 'undefined') { setInView(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setInView(true);
    }, { rootMargin: '160px 0px' });
    io.observe(node);
    return () => io.disconnect();
  }, [priority, uri]);
  const pictureDecoded = () => {
    if (typeof document === 'undefined') return false;
    return Array.from(document.images).some((img) => (img.currentSrc || img.src).includes(sized) && img.complete && img.naturalWidth > 0);
  };
  // Hung fetches never fire onError — fail the candidate after PHOTO_LOAD_MS so cards do not spin forever.
  // A picture that already decoded stays up. Restarting this timer used to replace it with the empty plate.
  React.useEffect(() => {
    if (!inView) return undefined;
    if (pictureDecoded()) {
      loadedRef.current = true;
      setLoaded(true);
      return undefined;
    }
    loadedRef.current = false;
    setLoaded(false);
    const timer = setTimeout(() => {
      if (loadedRef.current || pictureDecoded()) {
        loadedRef.current = true;
        setLoaded(true);
        return;
      }
      if (photo.retried()) return;
      onError?.();
    }, PHOTO_LOAD_MS);
    return () => clearTimeout(timer);
  }, [sized, uri, inView]);
  // A hero passes an absolute fill. Forcing relative here collapses that box to 0px,
  // so the photograph loads and then never appears.
  const filling = flat?.position === 'absolute';
  const markLoaded = () => { loadedRef.current = true; setLoaded(true); onLoad?.(); };
  return (
    <View ref={host} accessibilityElementsHidden={decorative} importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'} style={[style, { overflow: 'hidden', position: filling ? 'absolute' : 'relative', backgroundColor: loaded ? 'transparent' : colors.skeleton }]}>
      {Platform.OS === 'web'
        // A real image element, so the browser fetches a picture only when it is near the screen. A rail holds many
        // pictures far off screen, and downloading every shelf before the cook scrolls to it is what made the page slow.
        ? React.createElement('img', {
          src: sized, alt: decorative ? '' : label, 'aria-hidden': decorative ? true : undefined,
          loading: priority || inView ? 'eager' : 'lazy', decoding: 'async', fetchpriority: priority ? 'high' : 'auto', draggable: false,
          sizes: priority ? '100vw' : '(max-width: 720px) 92vw, 360px',
          onLoad: markLoaded, onError: () => { if (!photo.retried()) onError?.(); },
          style: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
        })
        : <Animated.Image accessibilityLabel={decorative ? undefined : label} accessibilityElementsHidden={decorative} importantForAccessibility={decorative ? 'no' : 'auto'} alt={decorative ? '' : label} resizeMode="cover" source={{ uri: sized }} onError={() => { if (!photo.retried()) onError?.(); }} onLoad={() => { markLoaded(); if (!reduce) Animated.timing(shown, { toValue: 1, duration: 160, useNativeDriver: true }).start(); }} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: shown }]} />}
    </View>
  );
}

export function DishPhoto({ recipe, style, small, decorative, priority, slot, onImageFailed, onImageLoaded }: { recipe: Recipe; style: object; small?: boolean; decorative?: boolean; priority?: boolean; slot?: number; onImageFailed?: () => void; onImageLoaded?: () => void }) {
  const [failedImage, setFailedImage] = useState('');
  const generated = recipe.imageSource === 'generated';
  if (canDisplayRecipePhoto(recipe) && failedImage !== recipe.image) {
    return (
      <FadeImage
        priority={priority}
        slot={slot}
        decorative={decorative}
        label={generated ? `${recipe.title}. AI-generated image, not a photograph of this dish.` : recipe.imageLevel === 2 ? `${recipe.title}, representative photograph` : recipe.title}
        uri={recipe.image}
        style={style}
        onLoad={onImageLoaded}
        onError={() => { setFailedImage(recipe.image || ''); onImageFailed?.(); }}
      />
    );
  }
  const seed = [...(recipe.title || '?')].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const plate = PLATES[seed % PLATES.length];
  return (
    <View accessibilityLabel={`${recipe.title}. Photograph not available yet.`} style={[style, styles.photoEmpty, { backgroundColor: plate.back }]}>
      <Icon name="leaf" color={plate.ink} size={small ? 22 : 28} />
    </View>
  );
}

export function RecipeRail({ title, recipes, base = '/explore/recipe', onMore }: { title: string; recipes: Recipe[]; base?: string; onMore?: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  if (!recipes.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.railHead}>
        <Text style={[styles.railTitle, { color: colors.text }]}>{title}</Text>
        {onMore ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`See all: ${title}`} onPress={onMore} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>See all →</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 4 }}>
        {recipes.slice(0, 10).map((recipe, index) => (
          <Rise key={recipe.id || recipe.title} index={Math.min(index, 5)}><RailCard onPress={() => router.push(`${base}/${recipe.id}`)} label={recipe.title}>
            <DishPhoto recipe={recipe} style={styles.railPhoto} />
            <Text style={[styles.railName, { color: colors.text }]}>{recipe.title}</Text>
            <Text style={[styles.meta, { color: colors.textMuted, marginTop: 2 }]}>
              {[cardTime(recipe), recipe.cuisine].filter(Boolean).join(' · ')}
            </Text>
          </RailCard></Rise>
        ))}
      </ScrollView>
    </View>
  );
}

// A rail card lifts slightly on hover and presses in on tap.
function RailCard({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [{ width: 168, transform: [{ translateY: hot && !reduce ? -4 : 0 }, { scale: pressed && !reduce ? 0.98 : 1 }] }, reduce ? null : ({ transitionProperty: 'transform', transitionDuration: '200ms' } as object)]}>{children}</Pressable>;
}

// Placeholder row shown while recipes load, shaped like the real rail so nothing jumps when it fills.
export function RailSkeleton() {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const pulse = React.useRef(new Animated.Value(0.55)).current;
  React.useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduce]);
  return (
    <Animated.View style={{ gap: 12, opacity: pulse }}>
      <View style={{ width: 180, height: 22, borderRadius: 8, backgroundColor: colors.skeleton }} />
      <View style={{ flexDirection: 'row', gap: 12, overflow: 'hidden' }}>
        {[0, 1, 2].map((item) => (
          <View key={item} style={{ width: 168, gap: 8 }}>
            <View style={[styles.railPhoto, { backgroundColor: colors.skeleton }]} />
            <View style={{ width: 120, height: 14, borderRadius: 6, backgroundColor: colors.skeleton }} />
            <View style={{ width: 80, height: 12, borderRadius: 6, backgroundColor: colors.skeleton }} />
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

export function RecipeGrid({
  recipes,
  base = '/explore/recipe',
  have,
  noteFor,
  compact,
  pageKey,
  columns,
  detail,
  savedIds,
  onSave,
  onCook,
  onOpen,
}: {
  recipes: Recipe[];
  base?: string;
  have?: string;
  noteFor?: (recipe: Recipe) => string;
  compact?: boolean;
  pageKey?: string;
  columns?: 1 | 2 | 3;
  detail?: boolean;
  savedIds?: string[];
  onSave?: (recipe: Recipe) => void;
  onCook?: (recipe: Recipe) => void;
  onOpen?: (recipe: Recipe) => void;
}) {
  const page = useResultPage(recipes, 12, pageKey ?? `${recipes.length}:${recipes[0]?.id || ''}:${recipes[recipes.length - 1]?.id || ''}`);
  const { width } = useWindowDimensions();
  const scene = width;
  const wide = compact || scene >= 720;
  const span = columns || (wide ? 2 : 1);
  const slot = span === 3 ? 360 : span === 2 ? 480 : 360;
  const suffix = have ? `?have=${encodeURIComponent(have)}` : '';
  React.useEffect(() => {
    page.items.slice(0, 6).forEach((recipe) => { if (recipe.image) warmPhoto(recipe.image, slot); });
  }, [page.items, slot]);
  return (
    <View style={{ gap: 16 }}>
    <View testID="recipe-results" style={styles.grid}>
      {page.items.map((recipe) => (
        <RecipeCard key={recipe.id || recipe.title} recipe={recipe} href={`${base}/${recipe.id}${suffix}`} span={span} detail={detail} saved={savedIds?.includes(recipe.id)} onSave={onSave ? () => onSave(recipe) : undefined} onCook={onCook} onOpen={onOpen ? () => onOpen(recipe) : undefined} note={noteFor?.(recipe)} />
      ))}
    </View>
    <ResultPager page={page} label="recipes" />
    </View>
  );
}

export function Choice({
  label,
  selected,
  onPress,
  multi,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  // A choice that can be picked together with others is a checkbox, not one option of a group.
  multi?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={multi ? 'checkbox' : 'button'}
      accessibilityLabel={selected ? `${label}, selected` : label}
      accessibilityState={multi ? { checked: selected } : { selected }}
      onPress={onPress}
      // Solid soft chips on ivory pages. Clear glass belongs only over food photos.
      style={({ pressed }: { pressed: boolean }) => [styles.chip, { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: selected ? colors.accentFill : pressed ? '#D7E0C6' : colors.accentSoft, borderWidth: 0 }]}
    >
      {selected ? <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>✓</Text> : null}
      <Text style={{ flexShrink: 1, textAlign: 'center', color: selected ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  suggest,
  fill = 'all',
  options,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  suggest?: SuggestKind;
  fill?: 'all' | 'word' | 'list';
  options?: string[];
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.meta, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.line }]}
      />
      {suggest ? <Suggestions value={value} kind={suggest} fill={fill} options={options} onPick={onChangeText} /> : null}
    </View>
  );
}

export function MenuGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ gap: 8 }}>
      {title ? <Text accessibilityRole="header" style={[styles.groupTitle, { color: colors.text }]}>{title}</Text> : null}
      <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        {rows.map((row, index) => (
          <View key={index} style={index ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line } : null}>{row}</View>
        ))}
      </View>
    </View>
  );
}

export function GroupRow({ title, body, icon, onPress }: { title: string; body?: string; icon: IconName; onPress: () => void }) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={body ? `${title}. ${body}` : title}
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[styles.groupRow, press.style, { backgroundColor: colors.surface }]}>
        <View style={[styles.groupIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon name={icon} size={18} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: colors.text, fontSize: 16 }]}>{title}</Text>
          {body ? <Text style={[styles.meta, { color: colors.textMuted, marginTop: 2 }]}>{body}</Text> : null}
        </View>
        <Icon name="chev" size={18} color={colors.textMuted} />
      </Animated.View>
    </Pressable>
  );
}

export function MenuRow({ title, body, onPress }: { title: string; body?: string; onPress: () => void }) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={{ width: '100%' }}
    >
      <Animated.View style={[styles.row, press.style, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
          {body ? <Text style={[styles.meta, { color: colors.textMuted, marginTop: 2 }]}>{body}</Text> : null}
        </View>
        <Icon name="chev" color={colors.textMuted} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', paddingBottom: 40, alignItems: 'center' },
  column: { width: '100%', maxWidth: 860, gap: 28 },
  columnWide: { maxWidth: 1180 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pageHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pageHeadingText: { flex: 1, minWidth: 0, gap: 6 },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 32, lineHeight: 39, letterSpacing: -0.6 },
  body: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 },
  notice: { borderRadius: 18, padding: 16, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  card: { width: '100%', paddingBottom: 12, paddingHorizontal: 6 },
  cardHalf: { width: '50%', paddingHorizontal: 6 },
  cardThird: { width: '33.333%', paddingHorizontal: 6 },
  save: { position: 'absolute', top: 10, right: 10, width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tip: { position: 'absolute', top: 40, right: 0, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, width: 88 },
  cardInner: {
    flex: 1,
    borderRadius: 26,
    borderWidth: 0,
    overflow: 'visible',
    paddingBottom: 14,
    shadowColor: elevation.color,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  photo: { width: '100%', aspectRatio: 1, backgroundColor: '#E6E3DA' },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  plate: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  railHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  railTitle: { flexShrink: 1, minWidth: 0, fontFamily: 'Fraunces_600SemiBold', fontSize: 23, lineHeight: 28, letterSpacing: -0.3 },
  railPhoto: { width: 168, aspectRatio: 1, borderRadius: 18, backgroundColor: '#E7EBE7' },
  railName: { fontFamily: 'Figtree_700Bold', fontSize: 15, marginTop: 10 },
  groupTitle: { fontFamily: 'Figtree_700Bold', fontSize: 22, letterSpacing: -0.3, marginLeft: 2, marginBottom: 4 },
  group: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  groupIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontFamily: 'Figtree_700Bold', fontSize: 16, lineHeight: 21, marginTop: 12, marginHorizontal: 14 },
  rowTitle: { fontFamily: 'Figtree_700Bold', fontSize: 16 },
  cardMeta: { fontFamily: 'Figtree_500Medium', fontSize: 13, marginHorizontal: 14, marginTop: 4 },
  cardNote: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, lineHeight: 18, marginHorizontal: 14, marginTop: 8 },
  meta: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  chip: { maxWidth: '100%', minHeight: 40, paddingVertical: 8, borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  input: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontFamily: 'Figtree_400Regular', fontSize: 15 },
  row: { borderRadius: 18, borderWidth: 1, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
