import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { FadeImage } from '@/features/menu/ui';
import { fetchRegional, type RegionalVersion, type RegionalView } from '@/lib/regional';
import { writePublicRecipe } from '@/lib/writeRecipe';
import { useTheme } from '@/theme/ThemeProvider';

const REASONS: Record<string, string> = {
  'url-not-retrieved': 'the search did not retrieve a page for it',
  'page-does-not-name-the-dish': 'the page does not name this dish',
  'page-does-not-tie-the-dish-to-the-place': 'the page does not tie the dish to that country',
  unreachable: 'the page could not be opened', 'not-public-https': 'the page address was not usable', 'not-a-country': 'it was not a country',
};
const reason = (code: string) => REASONS[code] || (code.startsWith('http-') ? 'the page refused the request' : 'it could not be checked');
const minutesText = (minutes: number) => minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;

function stateLine(version: RegionalVersion) {
  if (version.state === 'recipe-sourced') return version.aiAssisted ? 'Source found · AI-assisted recipe · not kitchen-tested' : 'Source found · recipe in Cuisine';
  if (version.state === 'sourced') return 'Source found · no recipe written yet';
  return 'Region not source-checked · flagged for review';
}

function Card({ version, family, busy, error, onOpen }: { version: RegionalVersion; family: string; busy: boolean; error: string; onOpen: (version: RegionalVersion) => void }) {
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 720;
  const [failed, setFailed] = useState(false);
  const action = version.recipeId ? 'Open recipe' : busy ? 'Writing recipe…' : 'Write recipe from sources';
  const flagged = version.state === 'recipe-unchecked';
  return <View style={{ width: wide ? '48%' : '100%', flexGrow: 1, minWidth: wide ? 260 : 0, borderRadius: 22, backgroundColor: colors.accentSoft, overflow: 'hidden' }}>
    {version.image && !failed ? <FadeImage uri={version.image} label={version.imageSource === 'generated' ? `${version.title}. AI-generated image, not a photograph of this dish.` : version.title} style={{ width: '100%', height: 130 }} onError={() => setFailed(true)} /> : null}
    <View style={{ padding: 18, gap: 8 }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{version.title}</Text>
      {version.place ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{version.place}{version.localNames.length ? ` · also called ${version.localNames.join(', ')}` : ''}</Text> : null}
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{version.summary}</Text>
      {version.image && !failed ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{version.imageSource === 'generated' ? 'AI-generated image' : 'Photograph'}</Text> : <Text style={{ color: colors.textMuted, fontSize: 12 }}>No photograph on file for this version yet</Text>}
      {version.minutes ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{minutesText(version.minutes)} total</Text> : null}
      <Text style={{ color: flagged ? colors.warning : colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{stateLine(version)}</Text>
      {version.sources.slice(0, 2).map((source) => <Pressable key={source.url} accessibilityRole="link" accessibilityLabel={`Source for ${version.title}: ${source.publisher}`} onPress={() => Linking.openURL(source.url)} style={{ minHeight: 36, justifyContent: 'center' }}><Text numberOfLines={1} style={{ color: colors.accent, fontSize: 13 }}>{source.publisher} ↗</Text></Pressable>)}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.warning, fontSize: 13 }}>{error}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${action}: ${version.title}`} disabled={busy} onPress={() => onOpen(version)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{action}{version.recipeId ? ' →' : ''}</Text></Pressable>
    </View>
  </View>;
}

export function RegionalVersions({ initial, query, params }: { initial: RegionalView; query: string; params: Record<string, string> }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [view, setView] = useState<RegionalView>(initial);
  const [busyId, setBusyId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState('');
  const [showWhy, setShowWhy] = useState(false);
  const paramsKey = JSON.stringify(params);
  const gen = useRef(0);
  useEffect(() => { setView(initial); setLoadError(''); }, [initial]);
  // Ask again while the live search runs. It always stops: after the server says it is done, or after about a minute.
  useEffect(() => {
    if (view.discovery.state !== 'running') return;
    const controller = new AbortController();
    const mine = ++gen.current;
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      if (tries > 26) { clearInterval(timer); setView((current) => ({ ...current, discovery: { ...current.discovery, state: 'partial', message: 'The live search is taking longer than expected. Stored recipes are shown.', retryable: true } })); return; }
      try {
        const next = await fetchRegional({ q: query, ...params }, false, controller.signal);
        if (mine === gen.current && next) { setView(next); if (next.discovery.state !== 'running') clearInterval(timer); }
      } catch { /* the next tick tries again */ }
    }, 2500);
    return () => { clearInterval(timer); controller.abort(); };
  }, [view.discovery.state, query, paramsKey]);
  const retry = async () => {
    setLoadError('');
    setView((current) => ({ ...current, discovery: { ...current.discovery, state: 'running', message: '' } }));
    try { const next = await fetchRegional({ q: query, ...params }, true); if (next) setView(next); }
    catch (error) { setLoadError(error instanceof Error ? error.message : 'The search could not be restarted.'); setView((current) => ({ ...current, discovery: { ...current.discovery, state: 'error', retryable: true } })); }
  };
  const open = (version: RegionalVersion) => {
    if (version.recipeId) { router.push(`/home/recipe/${encodeURIComponent(version.recipeId)}` as never); return; }
    setBusyId(version.id); setErrors((current) => ({ ...current, [version.id]: '' }));
    writePublicRecipe(view.family.base, { place: version.place })
      .then((recipe) => router.push(`/home/recipe/${encodeURIComponent(String(recipe.id))}` as never))
      .catch((error) => setErrors((current) => ({ ...current, [version.id]: error instanceof Error ? error.message : 'A recipe could not be written from these sources.' })))
      .finally(() => setBusyId(''));
  };
  const d = view.discovery;
  const running = d.state === 'running';
  const status = running ? 'Searching the web for more regional versions. Stored recipes are shown now.'
    : d.state === 'unavailable' ? (d.message || 'Live web search is not set up here, so only stored recipes are shown.')
    : d.state === 'limited' ? (d.message || 'Live searches are paused for today. Stored recipes are shown.')
    : d.state === 'error' ? 'The live web search failed. Stored recipes are shown, and nothing here was verified by it.'
    : d.state === 'partial' ? `Search finished with some pages we could not check${d.rejected ? ` (${d.rejected})` : ''}. This list is not complete.`
    : d.checked ? 'Search finished. This is what retrieved pages support. It is not every version that exists.' : '';
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>{view.family.name} · regional versions</Text>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>One dish, cooked differently in different places. A version has a source when a page we retrieved ties this dish to that country. Pick one to open its recipe.</Text>
    {status ? <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{running ? <ActivityIndicator color={colors.accent} size="small" /> : null}<Text style={{ color: colors.textMuted, fontSize: 13, flexShrink: 1 }}>{status}</Text></View> : null}
    {d.note ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{d.note}</Text> : null}
    {loadError ? <Text accessibilityRole="alert" style={{ color: colors.warning, fontSize: 13 }}>{loadError}</Text> : null}
    {view.versions.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {view.versions.map((version) => <Card key={version.id} version={version} family={view.family.name} busy={busyId === version.id} error={errors[version.id] || ''} onOpen={open} />)}
    </View> : !running ? <Text style={{ color: colors.textMuted, fontSize: 14 }}>{Object.values(params || {}).some(Boolean) ? 'No version of this dish fits these filters. Nothing was relaxed to fill the list.' : 'No version of this dish is stored or source-supported yet.'}</Text> : null}
    {d.retryable && !running ? <Pressable accessibilityRole="button" accessibilityLabel="Search the web again" onPress={retry} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Search the web again</Text></Pressable> : null}
    {d.unverified?.length ? <View style={{ gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showWhy }} onPress={() => setShowWhy((value) => !value)} style={{ minHeight: 36, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontSize: 13 }}>{showWhy ? 'Hide' : 'Show'} places that were not verified ({d.unverified.length})</Text></Pressable>
      {showWhy ? d.unverified.map((item) => <Text key={`${item.place}-${item.reason}`} style={{ color: colors.textMuted, fontSize: 13 }}>{item.place || 'Unknown place'}: {reason(item.reason)}. Not shown as a version.</Text>) : null}
    </View> : null}
  </View>;
}
