import React from 'react';
import { Image, Text, View } from 'react-native';
import { ingredientPhoto } from '../../shared/ingredient-photos';

const PICTURES: [RegExp, string][] = [
  [/tomato paste/, '🥫'],
  [/tomato/, '🍅'],
  [/green onion|scallion/, '🧅'],
  [/onion/, '🧅'],
  [/chili powder|chilli powder|cumin|seasoning/, '🫙'],
  [/red pepper|fresh pepper|chili|chilli|pepper/, '🌶️'],
  [/garlic/, '🧄'],
  [/ginger/, '🫚'],
  [/rice noodle|noodle/, '🍜'],
  [/rice/, '🍚'],
  [/black-eyed|black eyed|chickpea|bean/, '🫘'],
  [/chicken/, '🍗'],
  [/pork|beef|lamb|goat/, '🥩'],
  [/crayfish|shrimp|prawn/, '🦐'],
  [/smoked fish|fish/, '🐟'],
  [/(^| )eggs?( |$)/, '🥚'],
  [/bitterleaf|eru|waterleaf|spinach|banana leaf|lettuce|kale/, '🥬'],
  [/olive/, '🫒'],
  [/palm oil|(^| )oil( |$)/, '🛢️'],
  [/peanut|groundnut/, '🥜'],
  [/cucumber/, '🥒'],
  [/lemon|lime|orange/, '🍋'],
  [/feta|cheese/, '🧀'],
  [/salt/, '🧂'],
  [/coconut/, '🥥'],
  [/curry paste/, '🌶️'],
  [/stock|broth|palm nut|miso/, '🥣'],
  [/spaghetti|pasta/, '🍝'],
  [/tortilla|bread|flatbread/, '🫓'],
  [/corn|maize/, '🌽'],
  [/egusi|melon seed/, '🌰'],
  [/plantain|banana/, '🍌'],
  [/yam|sweet potato/, '🍠'],
  [/potato/, '🥔'],
  [/milk/, '🥛'],
  [/butter/, '🧈'],
  [/flour|wheat/, '🌾'],
  [/sugar/, '🍬'],
  [/water/, '💧'],
];

const PLACES: [string, string][] = [
  ['cameroon', 'CM'], ['nigeria', 'NG'], ['ghana', 'GH'], ['congo', 'CG'], ['haiti', 'HT'],
  ['thailand', 'TH'], ['thai', 'TH'], ['india', 'IN'], ['mexico', 'MX'], ['italy', 'IT'],
  ['greece', 'GR'], ['greek', 'GR'], ['japan', 'JP'], ['morocco', 'MA'], ['chad', 'TD'],
  ['benin', 'BJ'], ['togo', 'TG'], ['senegal', 'SN'], ['kenya', 'KE'], ['ethiopia', 'ET'],
  ['kuwait', 'KW'], ['south africa', 'ZA'], ['côte d\'ivoire', 'CI'], ['cote d\'ivoire', 'CI'], ['ivory', 'CI'],
];

export function countryFlag(code: string) {
  const iso = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(iso)) return '';
  return String.fromCodePoint(...[...iso].map((char) => 127397 + char.charCodeAt(0)));
}

export function flagForPlace(label: string) {
  const value = String(label || '').toLowerCase();
  const hit = [...PLACES].sort((a, b) => b[0].length - a[0].length).find(([stem]) => value.includes(stem));
  return hit ? countryFlag(hit[1]) : '';
}

export function ingredientPicture(name: string) {
  const value = ` ${String(name || '').toLowerCase()} `;
  const hit = PICTURES.find(([pattern]) => pattern.test(value));
  return hit ? hit[1] : '';
}

// A photograph of the ingredient when one is on file, otherwise its emoji.
export function IngredientMark({ name }: { name: string }) {
  const [failed, setFailed] = React.useState(false);
  const photo = failed ? null : ingredientPhoto(name);
  if (photo) {
    return (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.06)' }}>
        <Image source={{ uri: photo.image }} onError={() => setFailed(true)} style={{ width: 36, height: 36 }} resizeMode="cover" />
      </View>
    );
  }
  const picture = ingredientPicture(name);
  if (!picture) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 22 }}>{picture}</Text>
    </View>
  );
}

export function CountryMark({ code, label }: { code?: string; label?: string }) {
  const flag = code ? countryFlag(code) : flagForPlace(label || '');
  if (!flag) return null;
  return (
    <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 22, lineHeight: 28 }}>{flag}</Text>
  );
}
