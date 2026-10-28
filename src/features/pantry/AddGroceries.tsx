import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { chefApi } from '@/lib/chefApi';
import { PantryItem, PantryLocation } from '@/lib/kitchen';
import { mergeDrafts, parseQuickAdd } from '@/lib/pantry';
import { Suggestions, UNITS } from '@/features/menu/complete';
import { useTheme } from '@/theme/ThemeProvider';

type Draft = {
  name: string;
  quantity: string;
  unit: string;
  location: PantryLocation;
  purchased: string;
  expires: string;
  uncertain: boolean;
  note: string;
  price: string;
  source: string;
};

type Step = 'menu' | 'camera' | 'receipt' | 'barcode' | 'quick' | 'review';

const LOCATIONS: { id: PantryLocation; label: string }[] = [
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Pantry' },
];

export function AddGroceries({
  open,
  existing,
  start,
  onClose,
  onSave,
}: {
  open: boolean;
  existing: PantryItem[];
  start?: Draft[];
  onClose: () => void;
  onSave: (items: PantryItem[], notes: string[], key?: string) => void;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const [step, setStep] = useState<Step>('menu');
  const [kind, setKind] = useState<'food' | 'receipt'>('food');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const host = useRef<View>(null);
  const stream = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setBusy('');
    setText('');
    setCode('');
    if (start?.length) {
      setDrafts(start);
      setStep('review');
    } else {
      setDrafts([]);
      setStep('menu');
    }
  }, [open, start]);

  useEffect(() => () => stopCamera(), []);

  useEffect(() => {
    if (!open || (step !== 'camera' && step !== 'barcode') || Platform.OS !== 'web' || !navigator.mediaDevices?.getUserMedia) return undefined;
    let cancelled = false;
    let timer = 0;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((media) => {
      if (cancelled) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const root = host.current as unknown as HTMLElement | null;
      if (!root) return;
      const video = document.createElement('video');
      video.autoplay = true;
      video.muted = true;
      video.setAttribute('playsinline', 'true');
      video.style.width = '100%';
      video.style.borderRadius = '16px';
      video.srcObject = media;
      root.appendChild(video);
      if (step === 'barcode') timer = scanBarcode(video);
    }).catch(() => {
      if (!cancelled) setError('Camera permission was denied.');
    });
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      stopCamera();
    };
  }, [open, step]);

  function scanBarcode(video: HTMLVideoElement) {
    const Detector = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]> } }).BarcodeDetector;
    if (!Detector) {
      setError('This browser cannot scan from the camera. Type the barcode numbers.');
      return 0;
    }
    const detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
    let timer = 0;
    timer = window.setInterval(async () => {
      if (video.readyState < 2) return;
      try {
        const found = await detector.detect(video);
        const value = found[0]?.rawValue;
        if (!value) return;
        window.clearInterval(timer);
        stopCamera();
        lookup(value);
      } catch {
        window.clearInterval(timer);
        setError('The barcode scanner stopped. Type the numbers instead.');
      }
    }, 700);
    return timer;
  }

  function stopCamera() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    const root = host.current as unknown as HTMLElement | null;
    root?.querySelector('video')?.remove();
  }

  function startCamera(next: Step, readKind: 'food' | 'receipt') {
    setKind(readKind);
    setError('');
    if (Platform.OS !== 'web' || !navigator.mediaDevices?.getUserMedia) setError('This browser cannot open the camera. Choose a photo instead.');
    setStep(next);
  }

  async function chooseFile(readKind: 'food' | 'receipt') {
    setKind(readKind);
    setError('');
    if (Platform.OS !== 'web') {
      setError('Photo upload is available in the browser.');
      return;
    }
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.onchange = () => resolve(input.files?.[0] || null);
      input.click();
    });
    if (!file) return;
    await analyze(file, readKind);
  }

  async function capture() {
    const video = (host.current as unknown as HTMLElement | null)?.querySelector('video');
    if (!video || !video.videoWidth) {
      setError('The camera does not have a picture yet.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((value) => resolve(value), 'image/jpeg', 0.85));
    stopCamera();
    if (!blob) {
      setError('The photo could not be captured.');
      return;
    }
    await analyze(new File([blob], 'groceries.jpg', { type: 'image/jpeg' }), kind);
  }

  async function analyze(file: File, readKind: 'food' | 'receipt') {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError('Choose a JPEG, PNG, or WebP photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('That photo is too large. Use one under 4 MB.');
      return;
    }
    setBusy(readKind === 'receipt' ? 'Reading the receipt…' : 'Reading the photo…');
    setError('');
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('read'));
        reader.readAsDataURL(file);
      });
      const result = await chefApi.readGroceries(image, readKind);
      const next = (result.items || []).map((item) => toDraft(item, readKind === 'receipt' ? 'receipt' : 'photo'));
      if (!next.length) {
        setError(readKind === 'receipt' ? 'No food, drink, or spice was on that receipt. Type the items instead.' : 'No food, drink, or spice was in that photo. Type the items instead.');
        setStep('quick');
        return;
      }
      setDrafts(next);
      setStep('review');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setError(message && message !== 'offline' && message !== 'request failed' ? message : 'The photo could not be read. You can type the foods instead.');
      setStep('quick');
    } finally {
      setBusy('');
    }
  }

  async function lookup(value: string) {
    const digits = value.replace(/\D/g, '');
    setBusy('Looking up that barcode…');
    setError('');
    try {
      const result = await chefApi.barcode(digits);
      if (!result.found || !result.name) {
        setDrafts([toDraft({ name: '', quantity: '1', unit: 'piece', uncertain: true, note: `Barcode ${digits} was not in the product list. Type the food name.` }, 'barcode')]);
      } else {
        const detail = [result.brand, result.size ? `Package size ${result.size}` : ''].filter(Boolean).join(' · ');
        setDrafts([toDraft({ name: result.name, quantity: '1', unit: 'piece', note: detail, uncertain: false }, 'barcode')]);
      }
      setStep('review');
    } catch {
      setError('The product lookup did not respond. Type the food instead.');
    } finally {
      setBusy('');
    }
  }

  function save() {
    const missing = drafts.find((item) => item.name.trim() && !/^\d+(?:\.\d+)?$/.test(item.quantity));
    if (missing) {
      setError(`Add a quantity for ${missing.name || 'each food'}.`);
      return;
    }
    const badDate = drafts.find((item) => (item.expires && !/^\d{4}-\d{2}-\d{2}$/.test(item.expires)) || (item.purchased && !/^\d{4}-\d{2}-\d{2}$/.test(item.purchased)));
    if (badDate) {
      setError('Dates use the form YYYY-MM-DD.');
      return;
    }
    const chosen = drafts.filter((item) => item.name.trim());
    const result = mergeDrafts(existing, chosen);
    const key = chosen.length && chosen.every((item) => item.source === 'receipt')
      ? `receipt:${chosen.map((item) => `${item.name}|${item.quantity}|${item.unit}`).sort().join(';').toLowerCase()}`
      : '';
    onSave(result.items, result.notes, key || undefined);
  }

  const preview = step === 'review' ? mergeDrafts(existing, drafts.filter((item) => item.name.trim())).notes : [];

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close add groceries" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(28,40,34,0.45)', justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 560, maxHeight: '92%', backgroundColor: colors.background, borderRadius: wide ? 28 : 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20 }}>
          <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 28 }}>Add groceries</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Scan food, drinks, and spices. Soap and other household things are left out. Nothing is saved until you review it.</Text>
            {error ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium', fontSize: 14, lineHeight: 20 }}>{error}</Text> : null}
            {busy ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{busy}</Text> : null}
            {step === 'menu' ? (
              <View style={{ gap: 8 }}>
                <Option title="Scan groceries" body="Point the camera at food, drinks, or spices" onPress={() => startCamera('camera', 'food')} />
                <Option title="Upload a grocery photo" body="Choose a picture you already have" onPress={() => chooseFile('food')} />
                <Option title="Scan receipt" body="Import groceries from a store receipt" onPress={() => setStep('receipt')} />
                <Option title="Scan barcode" body="Identify one packaged product" onPress={() => startCamera('barcode', 'food')} />
                <Option title="Quick add" body="Type amounts, like 6 eggs, 2 plantains" onPress={() => setStep('quick')} />
              </View>
            ) : null}
            {step === 'receipt' ? (
              <View style={{ gap: 8 }}>
                <Option title="Photograph the receipt" body="Use the camera" onPress={() => startCamera('camera', 'receipt')} />
                <Option title="Upload a receipt photo" body="Choose an existing picture" onPress={() => chooseFile('receipt')} />
              </View>
            ) : null}
            {step === 'camera' || step === 'barcode' ? <View ref={host} style={{ width: '100%', minHeight: 180, borderRadius: 16, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }} /> : null}
            {step === 'camera' ? <Action label="Use this photo" onPress={capture} /> : null}
            {step === 'barcode' ? (
              <View style={{ gap: 8 }}>
                <TextInput value={code} onChangeText={setCode} placeholder="Barcode numbers" placeholderTextColor={colors.textMuted} keyboardType="number-pad" style={inputStyle(colors)} />
                <Action label="Look up" onPress={() => lookup(code)} />
              </View>
            ) : null}
            {step === 'quick' ? (
              <View style={{ gap: 8 }}>
                <TextInput value={text} onChangeText={setText} placeholder="6 eggs, 2 plantains, 1 bag of spinach" placeholderTextColor={colors.textMuted} multiline style={[inputStyle(colors), { minHeight: 88, textAlignVertical: 'top' }]} />
                <Action label="Review" onPress={() => {
                  const parsed = parseQuickAdd(text);
                  if (!parsed.length) {
                    setError('Type at least one food.');
                    return;
                  }
                  setDrafts(parsed.map((item) => toDraft(item, 'manual')));
                  setStep('review');
                }} />
              </View>
            ) : null}
            {step === 'review' ? (
              <View style={{ gap: 12 }}>
                {drafts.map((item, index) => (
                  <View key={`${item.source}-${index}`} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 12, gap: 8, backgroundColor: colors.surface }}>
                    {item.uncertain ? <Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Check this. The read was uncertain.</Text> : null}
                    {item.note ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{item.note}</Text> : null}
                    {item.price ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>Price {item.price}. This is not an expiration date.</Text> : null}
                    <TextInput value={item.name} onChangeText={(value) => update(index, { name: value })} placeholder="Food" placeholderTextColor={colors.textMuted} style={inputStyle(colors)} />
                    <Suggestions value={item.name} kind="ingredient" onPick={(name) => update(index, { name })} />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TextInput value={item.quantity} onChangeText={(value) => update(index, { quantity: value.replace(/[^0-9.]/g, '') })} placeholder="Amount" placeholderTextColor={colors.textMuted} style={[inputStyle(colors), { flex: 1 }]} />
                      <TextInput value={item.unit} onChangeText={(value) => update(index, { unit: value })} placeholder="Unit" placeholderTextColor={colors.textMuted} style={[inputStyle(colors), { flex: 1 }]} />
                    </View>
                    <Suggestions value={item.unit} kind="any" options={UNITS} onPick={(unit) => update(index, { unit })} />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {LOCATIONS.map((place) => (
                        <Pressable key={place.id} accessibilityRole="button" accessibilityLabel={item.location === place.id ? `${place.label}, selected` : place.label} accessibilityState={{ selected: item.location === place.id }} onPress={() => update(index, { location: place.id })} style={{ paddingHorizontal: 12, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: item.location === place.id ? colors.accentFill : colors.surfaceSoft }}>
                          <Text style={{ color: item.location === place.id ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{place.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <TextInput value={item.expires} onChangeText={(value) => update(index, { expires: value })} placeholder="Best before YYYY-MM-DD, if you know it" placeholderTextColor={colors.textMuted} style={inputStyle(colors)} />
                    <Pressable accessibilityRole="button" onPress={() => setDrafts((current) => current.filter((_, place) => place !== index))}>
                      <Text style={{ color: colors.error, fontFamily: 'Figtree_600SemiBold' }}>Remove</Text>
                    </Pressable>
                  </View>
                ))}
                {preview.map((line) => <Text key={line} style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 14 }}>{line}</Text>)}
                <Action label="Save to My Kitchen" onPress={save} />
              </View>
            ) : null}
            {step !== 'menu' ? <Pressable accessibilityRole="button" onPress={() => { stopCamera(); setStep('menu'); setError(''); }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Back</Text></Pressable> : null}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );

  function update(index: number, patch: Partial<Draft>) {
    setDrafts((current) => current.map((item, place) => (place === index ? { ...item, ...patch, uncertain: patch.name || patch.quantity ? false : item.uncertain } : item)));
  }
}

function toDraft(item: Partial<Draft> & { quantity?: string }, source: string): Draft {
  return {
    name: item.name || '',
    quantity: item.quantity || '',
    unit: item.unit || '',
    location: item.location || 'pantry',
    purchased: item.purchased || '',
    expires: '',
    uncertain: Boolean(item.uncertain),
    note: item.note || '',
    price: item.price || '',
    source,
  };
}

function Option({ title, body, onPress }: { title: string; body: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: 18, padding: 14, gap: 4 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{title}</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>{body}</Text>
    </Pressable>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentFill }}>
      <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

function inputStyle(colors: { text: string; surface: string; line: string }) {
  return {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    color: colors.text,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    fontFamily: 'Figtree_400Regular',
    fontSize: 15,
  };
}
