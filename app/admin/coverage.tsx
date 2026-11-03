import { getApiUrl } from '@/utils/api';
import React from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { type } from '@/theme/typography';

type CountryRow = {
  code: string;
  name: string;
  dishes: number;
  completeRecipes: number;
  aiRecipes: number;
  missingRecipes: number;
  images: number;
};

type Coverage = {
  countries: CountryRow[];
  directorySize: number;
  countriesWithDishes: number;
  claim: string;
  totals: {
    dishes: number;
    completeRecipes: number;
    missingRecipes: number;
    images: number;
    catalogRecipes: number;
    namesOnly: number;
    communityPublished: number;
    aiRecipes: number;
    products: number;
  };
};

type SourceJob = { id: string; source: string; status: string; stored: number; published: number; license: string; note: string };

export default function CoverageScreen() {
  const { colors } = useTheme();
  const [coverage, setCoverage] = React.useState<Coverage | null>(null);
  const [jobs, setJobs] = React.useState<SourceJob[]>([]);
  const [errors, setErrors] = React.useState<{ id: string; source: string; message: string }[]>([]);
  const [quality, setQuality] = React.useState<{ pass: number; review: number; blocked: number; namesOnly: number } | null>(null);
  const [problem, setProblem] = React.useState('');
  const [query, setQuery] = React.useState('');

  React.useEffect(() => {
    const base = getApiUrl();
    let gone = false;
    Promise.all([
      fetch(`${base}/api/catalog/coverage`).then((response) => response.json()),
      fetch(`${base}/api/catalog/sources`).then((response) => response.json()),
      fetch(`${base}/api/catalog/quality`).then((response) => response.json()),
    ]).then(([coverageBody, sourceBody, qualityBody]) => {
      if (gone) return;
      if (!coverageBody?.countries || !sourceBody?.jobs) {
        setProblem('The catalog counts could not be read.');
        return;
      }
      setCoverage(coverageBody);
      setJobs(sourceBody.jobs);
      setErrors(Array.isArray(sourceBody.errors) ? sourceBody.errors : []);
      setQuality(qualityBody?.pass == null ? null : { pass: qualityBody.pass, review: qualityBody.review, blocked: qualityBody.blocked, namesOnly: qualityBody.namesOnly });
    }).catch(() => {
      if (!gone) setProblem('The catalog counts could not be read.');
    });
    return () => { gone = true; };
  }, []);

  const needle = query.trim().toLowerCase();
  const rows = (coverage?.countries || []).filter((row) => !needle || row.name.toLowerCase().includes(needle) || row.code.toLowerCase().includes(needle));
  const muted = { color: colors.textMuted, fontSize: 13, lineHeight: 18 };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: space.screen, paddingTop: 64, gap: 16, paddingBottom: 120 }}>
      <Text style={[type.display, { color: colors.text, fontSize: 28 }]}>Catalog coverage</Text>
      <Text style={muted}>Counts come from the database. A dish listed in two countries appears in both rows. Historical titles are names. Packaged products are not recipes. AI drafts are not filed under a country.</Text>
      {problem ? <Text style={{ color: colors.text }}>{problem}</Text> : null}
      {coverage ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontSize: 16 }}>{coverage.claim}</Text>
          <Text style={muted}>{coverage.directorySize} countries in the directory. {coverage.countriesWithDishes} have at least one dish.</Text>
          <Text style={muted}>Dishes {coverage.totals.dishes}. Written recipe links {coverage.totals.completeRecipes}. Missing written recipes {coverage.totals.missingRecipes}. Dish photographs {coverage.totals.images}.</Text>
          <Text style={muted}>Published catalog recipes {coverage.totals.catalogRecipes}. Historical names {coverage.totals.namesOnly}. Published community recipes {coverage.totals.communityPublished}. AI drafts {coverage.totals.aiRecipes}. Products {coverage.totals.products}.</Text>
          {quality ? <Text style={muted}>Cookable-recipe check: {quality.pass} pass, {quality.review} review, {quality.blocked} blocked. Archive names are not included in that check.</Text> : null}
        </View>
      ) : problem ? null : <Text style={muted}>Reading the database.</Text>}
      {jobs.length ? (
        <View style={{ gap: 8 }}>
          <Text style={[type.meta, { color: colors.text }]}>Sources</Text>
          {jobs.map((job) => (
            <Text key={job.id} style={muted}>{job.source}: {job.status}, stored {job.stored}, published {job.published}, {job.license}. {job.note}</Text>
          ))}
        </View>
      ) : null}
      {errors.length ? (
        <View style={{ gap: 8 }}>
          <Text style={[type.meta, { color: colors.text }]}>Ingestion errors</Text>
          {errors.map((error) => <Text key={error.id} style={muted}>{error.source}: {error.message}</Text>)}
        </View>
      ) : null}
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Find a country"
        placeholderTextColor={colors.textMuted}
        style={{ color: colors.text, borderWidth: 1, borderColor: colors.textMuted, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 }}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Text style={[muted, { flex: 1.4 }]}>Country</Text>
        <Text style={[muted, { width: 52, textAlign: 'right' }]}>Dishes</Text>
        <Text style={[muted, { width: 64, textAlign: 'right' }]}>Recipes</Text>
        <Text style={[muted, { width: 64, textAlign: 'right' }]}>Missing</Text>
        <Text style={[muted, { width: 52, textAlign: 'right' }]}>Photos</Text>
      </View>
      {rows.map((row) => (
        <View key={row.code} style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={[muted, { flex: 1.4, color: colors.text }]}>{row.name}</Text>
          <Text style={[muted, { width: 52, textAlign: 'right' }]}>{row.dishes}</Text>
          <Text style={[muted, { width: 64, textAlign: 'right' }]}>{row.completeRecipes}</Text>
          <Text style={[muted, { width: 64, textAlign: 'right' }]}>{row.missingRecipes}</Text>
          <Text style={[muted, { width: 52, textAlign: 'right' }]}>{row.images}</Text>
        </View>
      ))}
    </ScrollView>
  );
}
