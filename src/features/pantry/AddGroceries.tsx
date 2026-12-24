import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { chefApi } from '@/lib/chefApi';
import { PantryItem, PantryLocation } from '@/lib/kitchen';
import { groceryStore, isEdible, mergeDrafts, parseQuickAdd, scanStamp } from '@/lib/pantry';
import { productPantryNote } from '../../../shared/openfoodfacts';
import { readNativePantryPhoto } from '../../../shared/pantry-photo-review';
import { pickPhoto } from '@/lib/photo';
import { Suggestions, UNITS } from '@/features/menu/complete';
import { useTheme } from '@/theme/ThemeProvider';
import { NativeBarcodeCamera } from './NativeBarcodeCamera';
import { makeWebProductDetector, productBarcode, type WebProductDetector, type WebProductDetectorConstructor } from '../../../shared/pantry-barcode';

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
  barcode?: string;
  brand?: string;
  packageSize?: string;
  allergens?: string[];
  labelPer100g?: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null } | null;
};

type Step = 'menu' | 'camera' | 'receipt' | 'barcode' | 'quick' | 'review';

function cameraMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'Camera permission was denied. Upload a photo instead.';
  if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'OverconstrainedError') return 'This device has no camera that can start. Upload a photo instead.';
  return 'The camera did not start. Upload a photo instead.';
}

function photoData(file: File) {
  const url = URL.createObjectURL(file);
  return new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.86);
      URL.revokeObjectURL(url);
      if (!data.startsWith('data:image/jpeg') || data.length < 1000) {
        reject(new Error('That photo could not be read. Use a JPEG or PNG.'));
        return;
      }
      resolve(data);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That photo could not be read. Use a JPEG or PNG.'));
    };
    image.src = url;
  });
}

function openCamera() {
  const tries: MediaStreamConstraints[] = [
    { video: { facingMode: { ideal: 'environment' } }, audio: false },
    { video: true, audio: false },
  ];
  return tries.reduce<Promise<MediaStream>>((attempt, constraints) => attempt.catch(() => navigator.mediaDevices.getUserMedia(constraints)), Promise.reject());
}

const LOCATIONS: { id: PantryLocation; label: string }[] = [
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Pantry' },
];

export function AddGroceries({
  open,
  existing,
  start,
  defaultLocation,
  fridgeScan = false,
  onClose,
  onSave,
}: {
  open: boolean;
  existing: PantryItem[];
  start?: Draft[];
  defaultLocation?: PantryLocation;
  fridgeScan?: boolean;
  onClose: () => void;
  onSave: (items: PantryItem[], notes: string[], key?: string) => void;
}) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const wide = width >= 720;
  const location = defaultLocation || (fridgeScan ? 'fridge' : undefined);
  const withLocation = (draft: Draft): Draft => location ? { ...draft, location } : draft;
  const [step, setStep] = useState<Step>('menu');
  const [kind, setKind] = useState<'food' | 'receipt'>('food');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [nativeBarcodeCamera, setNativeBarcodeCamera] = useState(false);
  const [webBarcodeCamera, setWebBarcodeCamera] = useState(false);
  const pendingBarcode = useRef<number | null>(null);
  const cameraId = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const stream = useRef<MediaStream | null>(null);
  const photoSession = useRef(0);
  const pendingNativePhoto = useRef<number | null>(null);
  const webPhotoRead = useRef<AbortController | null>(null);

  useEffect(() => {
    invalidatePhoto();
    if (!open) return;
    setError('');
    setBusy('');
    setText('');
    setCode('');
    setNativeBarcodeCamera(false);
    setWebBarcodeCamera(false);
    if (start?.length) {
      setDrafts(start);
      setStep('review');
    } else {
      setDrafts([]);
      setStep('menu');
    }
  }, [open, start]);

  useEffect(() => () => {
    invalidatePhoto();
    stopCamera();
  }, []);

  useEffect(() => {
    if (!open || (step !== 'camera' && step !== 'barcode') || Platform.OS !== 'web' || !navigator.mediaDevices?.getUserMedia) return undefined;
    if (step === 'barcode' && !webBarcodeCamera) return undefined;
    const abort = new AbortController();
    let cancelled = false;
    let timer = 0;
    let detector: WebProductDetector | null = null;
    const wait = window.setTimeout(() => {
      void (async () => {
        try {
          if (step === 'barcode') {
            detector = await makeWebProductDetector((window as Window & { BarcodeDetector?: WebProductDetectorConstructor }).BarcodeDetector);
            if (cancelled) return;
            if (!detector) {
              try {
                const { createWebBarcodeFallback } = await import('./webBarcodeFallback');
                if (cancelled) return;
                detector = await createWebBarcodeFallback(abort.signal);
              } catch { /* The typed input stays available if the reader cannot load. */ }
            }
            if (cancelled) return;
            if (!detector) {
              setWebBarcodeCamera(false);
              setError('Live barcode scanning is unavailable in this browser. Type the barcode numbers below.');
              return; // Do not ask for or leave on a camera when we cannot decode it.
            }
          }
          const media = await openCamera();
          if (cancelled) {
            media.getTracks().forEach((track) => track.stop());
            return;
          }
          stream.current = media;
          let root: HTMLElement | null = null;
          for (let attempt = 0; attempt < 12 && !root && !cancelled; attempt += 1) {
            root = document.getElementById(cameraId);
            if (!root) await new Promise((resolve) => window.setTimeout(resolve, 50));
          }
          if (cancelled) return;
          if (!root) {
            stopCamera();
            if (step === 'barcode') setWebBarcodeCamera(false);
            setError('The camera view did not open. Upload a photo instead.');
            return;
          }
          const video = document.createElement('video');
          video.autoplay = true;
          video.muted = true;
          video.setAttribute('playsinline', 'true');
          video.style.width = '100%';
          video.style.maxHeight = '320px';
          video.style.objectFit = 'cover';
          video.style.borderRadius = '16px';
          video.srcObject = media;
          root.replaceChildren(video);
          if (detector) timer = scanBarcode(video, detector, () => !cancelled && stream.current === media);
        } catch (error) {
          if (!cancelled) {
            stopCamera();
            if (step === 'barcode') setWebBarcodeCamera(false);
            setError(cameraMessage(error));
          }
        }
      })();
    }, 60);
    return () => {
      cancelled = true;
      abort.abort();
      detector?.dispose?.();
      window.clearTimeout(wait);
      if (timer) window.clearInterval(timer);
      stopCamera();
    };
  }, [open, step, cameraId, webBarcodeCamera]);

  function scanBarcode(video: HTMLVideoElement, detector: WebProductDetector, active: () => boolean) {
    let reading = false;
    const deadline = Date.now() + 30_000;
    const timer = window.setInterval(async () => {
      if (!active()) { window.clearInterval(timer); return; }
      if (Date.now() >= deadline) {
        window.clearInterval(timer);
        stopCamera();
        setWebBarcodeCamera(false);
        setError('No barcode was found. Type the numbers below.');
        return;
      }
      if (reading || video.readyState < 2) return;
      reading = true;
      try {
        const found = await detector.detect(video);
        if (!active()) return;
        const value = found.map((item) => productBarcode(item.rawValue)).find(Boolean);
        if (!value) return;
        window.clearInterval(timer);
        stopCamera();
        void lookup(value);
      } catch {
        if (active()) {
          window.clearInterval(timer);
          stopCamera();
          setWebBarcodeCamera(false);
          setError('The barcode scanner stopped. Type the numbers instead.');
        }
      } finally { reading = false; }
    }, 700);
    return timer;
  }

  function stopCamera() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (Platform.OS === 'web') document.getElementById(cameraId)?.replaceChildren();
  }

  function invalidatePhoto() {
    photoSession.current += 1;
    webPhotoRead.current?.abort();
    webPhotoRead.current = null;
  }

  function startNewStep(next: Step) {
    invalidatePhoto();
    stopCamera();
    setWebBarcodeCamera(false);
    setBusy('');
    setError('');
    setStep(next);
  }

  function close() {
    invalidatePhoto();
    stopCamera();
    onClose();
  }

  function startCamera(next: Step, readKind: 'food' | 'receipt') {
    startNewStep(next);
    setKind(readKind);
    if (Platform.OS !== 'web') {
      if (next !== 'barcode') pickImage(readKind, true);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) setError(next === 'barcode' ? 'This browser cannot open the camera. Type the numbers below.' : 'This browser cannot open the camera. Choose a photo instead.');
  }

  function pickImage(readKind: 'food' | 'receipt', capture: boolean) {
    setKind(readKind);
    setError('');
    if (Platform.OS !== 'web') {
      void pickNativeImage(readKind, capture);
      return;
    }
    if (webPhotoRead.current) return;
    const session = photoSession.current;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (capture) input.setAttribute('capture', 'environment');
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) void analyze(() => Promise.resolve(file), readKind, session);
    };
    input.click();
  }

  async function pickNativeImage(readKind: 'food' | 'receipt', camera: boolean) {
    if (pendingNativePhoto.current !== null) return;
    const session = photoSession.current;
    pendingNativePhoto.current = session;
    const isCurrent = () => photoSession.current === session;
    setBusy(camera ? 'Opening camera…' : 'Opening photos…');
    try {
      const result = await readNativePantryPhoto({
        camera, kind: readKind, pickPhoto, isCurrent,
        readGroceries: (image, photoKind) => {
          setBusy(photoKind === 'receipt' ? 'Reading the receipt…' : 'Reading the photo…');
          return chefApi.readGroceries(image, photoKind);
        },
      });
      if (!isCurrent() || result.status === 'cancelled') return;
      if (result.status === 'error') setError(result.message);
      else reviewPhoto(result.result, readKind);
    } catch (error) {
      if (isCurrent()) photoReadFailed(error);
    } finally {
      pendingNativePhoto.current = null;
      if (isCurrent()) setBusy('');
    }
  }

  async function capture() {
    if (webPhotoRead.current) return;
    const session = photoSession.current;
    const video = document.getElementById(cameraId)?.querySelector('video');
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError('The camera does not have a picture yet.');
      return;
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) { setError('The photo could not be captured.'); return; }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    // We own the copied frame now. Turn off the camera before the asynchronous work.
    stopCamera();
    await analyze(async () => {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (!blob) throw new Error('The photo could not be captured.');
      return new File([blob], 'groceries.jpg', { type: 'image/jpeg' });
    }, kind, session);
  }

  async function analyze(prepareFile: () => Promise<File>, readKind: 'food' | 'receipt', session: number) {
    if (session !== photoSession.current || webPhotoRead.current) return;
    const controller = new AbortController();
    webPhotoRead.current = controller;
    const isCurrent = () => photoSession.current === session && !controller.signal.aborted;
    setBusy(readKind === 'receipt' ? 'Reading the receipt…' : 'Reading the photo…');
    setError('');
    try {
      const file = await prepareFile();
      if (!isCurrent()) return;
      if (file.type && !file.type.startsWith('image/')) {
        setError('Choose a photo.');
        return;
      }
      if (file.size > 12 * 1024 * 1024) {
        setError('That photo is too large. Use one under 12 MB.');
        return;
      }
      stopCamera();
      const image = await photoData(file);
      if (!isCurrent()) return;
      const result = await chefApi.readGroceries(image, readKind, controller.signal);
      if (isCurrent()) reviewPhoto(result, readKind);
    } catch (error) {
      if (isCurrent()) photoReadFailed(error);
    } finally {
      if (webPhotoRead.current === controller) webPhotoRead.current = null;
      if (isCurrent()) setBusy('');
    }
  }

  function reviewPhoto(result: Awaited<ReturnType<typeof chefApi.readGroceries>>, readKind: 'food' | 'receipt') {
    const next = (result.items || []).map((item) => toDraft(item, readKind === 'receipt' ? 'receipt' : 'photo')).filter((item) => isEdible(item.name));
    if (!next.length) {
      setError(readKind === 'receipt' ? 'No food, drink, or spice was on that receipt. Type the items instead.' : 'No food, drink, or spice was in that photo. Type the items instead.');
      setStep('quick');
      return;
    }
    setDrafts(next.map(withLocation));
    setStep('review');
  }

  function photoReadFailed(error: unknown) {
    const message = error instanceof Error ? error.message : '';
    setError(message && message !== 'offline' && message !== 'request failed' ? message : 'The photo could not be read. You can type the foods instead.');
    setStep('quick');
  }

  async function lookup(value: string) {
    const digits = productBarcode(value);
    if (!digits) {
      setError('Enter 8 to 14 barcode digits.');
      return;
    }
    const session = photoSession.current;
    if (pendingBarcode.current === session) return;
    pendingBarcode.current = session;
    stopCamera();
    setNativeBarcodeCamera(false);
    setWebBarcodeCamera(false);
    setCode(digits);
    setBusy('Looking up that barcode…');
    setError('');
    try {
      const result = await chefApi.barcode(digits);
      if (photoSession.current !== session) return;
      if (result.edible === false || (result.name && !isEdible(result.name))) {
        setError('That product is not food. It was not added to the pantry or the refrigerator.');
        setStep('barcode');
        return;
      }
      if (!result.found || !result.name) {
        setDrafts([toDraft({ name: '', quantity: '1', unit: 'piece', uncertain: true, note: `Barcode ${digits} was not in the product list. Type the food name.` }, 'barcode')]);
      } else {
        const detail = productPantryNote({ brand: result.brand, size: result.size, barcode: result.barcode || digits, soldIn: result.soldIn, allergens: result.allergens, labelPer100g: result.labelPer100g, attribution: result.attribution });
        setDrafts([toDraft({ name: result.name, quantity: '1', unit: 'piece', note: detail, uncertain: false, barcode: result.barcode || digits, brand: result.brand, packageSize: result.size, allergens: result.allergens, labelPer100g: result.labelPer100g }, 'barcode')]);
      }
      setStep('review');
    } catch {
      if (photoSession.current === session) setError('The product lookup did not respond. Type the food instead.');
    } finally {
      if (pendingBarcode.current === session) pendingBarcode.current = null;
      if (photoSession.current === session) setBusy('');
    }
  }

  function save() {
    const named = drafts.filter((item) => item.name.trim());
    const household = named.find((item) => (item.source === 'receipt' || item.source === 'photo' || item.source === 'barcode') && !isEdible(item.name));
    if (household) {
      setError(`${household.name} is not food. Remove it. Only food and drinks go into the pantry or the refrigerator.`);
      return;
    }
    const ready = named.filter((item) => /^\d+(?:\.\d+)?$/.test(item.quantity));
    const waiting = named.filter((item) => !/^\d+(?:\.\d+)?$/.test(item.quantity));
    if (!ready.length) {
      setError(waiting.length ? `Add a quantity for ${waiting[0].name}.` : 'Name a food first.');
      return;
    }
    if (waiting.length) {
      setError(`Add a quantity for ${waiting[0].name}.`);
      return;
    }
    const badDate = drafts.find((item) => (item.expires && !/^\d{4}-\d{2}-\d{2}$/.test(item.expires)) || (item.purchased && !/^\d{4}-\d{2}-\d{2}$/.test(item.purchased)));
    if (badDate) {
      setError('Dates use the form YYYY-MM-DD.');
      return;
    }
    const chosen = ready;
    const result = mergeDrafts(existing, chosen);
    const key = chosen.length && chosen.every((item) => item.source === 'receipt')
      ? `receipt:${chosen.map((item) => `${item.name}|${item.quantity}|${item.unit}`).sort().join(';').toLowerCase()}`
      : '';
    onSave(result.items, result.notes, key || undefined);
  }

  const preview = step === 'review' ? mergeDrafts(existing, drafts.filter((item) => item.name.trim())).notes : [];

  if (!open) return null;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(28,40,34,0.45)', justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Close add groceries" onPress={close} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        <View style={{ width: '100%', maxWidth: 560, maxHeight: '92%', zIndex: 2, backgroundColor: colors.background, borderRadius: wide ? 28 : 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20 }}>
          <ScrollView style={{ maxHeight: Math.round(height * 0.72) }} contentContainerStyle={{ gap: 14, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 31 }}>{fridgeScan ? 'Scan fridge' : 'Add groceries'}</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Review the items, amounts, and storage location before saving.</Text>
            {error ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium', fontSize: 14, lineHeight: 20 }}>{error}</Text> : null}
            {busy ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{busy}</Text> : null}
            {step === 'menu' ? (
              <View style={{ gap: 8 }}>
                <Option title="Scan groceries" body="Open the camera on food, drinks, or spices" onPress={() => pickImage('food', true)} />
                {Platform.OS === 'web' ? <Option title="Live camera" body="Preview the camera in this browser, then use the photo" onPress={() => startCamera('camera', 'food')} /> : null}
                <Option title="Upload a grocery photo" body="Choose a picture you already have" onPress={() => pickImage('food', false)} />
                <Option title="Scan receipt" body="Food and drinks only, filed in the pantry or the refrigerator, with today's scan date" onPress={() => startNewStep('receipt')} />
                <Option title="Scan barcode" body="Identify one packaged product" onPress={() => startCamera('barcode', 'food')} />
                <Option title="Quick add" body="Type amounts, like 6 eggs, 2 plantains" onPress={() => startNewStep('quick')} />
              </View>
            ) : null}
            {step === 'receipt' ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 18 }}>Cover payment details and other personal information before taking or uploading a receipt photo for AI review.</Text>
                <Option title="Photograph the receipt" body="Open the camera on the receipt" onPress={() => pickImage('receipt', true)} />
                <Option title="Upload a receipt photo" body="Choose an existing picture" onPress={() => pickImage('receipt', false)} />
                {Platform.OS === 'web' ? <Option title="Live camera" body="Use the camera preview in this browser" onPress={() => startCamera('camera', 'receipt')} /> : null}
              </View>
            ) : null}
            {Platform.OS === 'web' && (step === 'camera' || (step === 'barcode' && webBarcodeCamera)) ? <View nativeID={cameraId} style={{ width: '100%', minHeight: 180, borderRadius: 16, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }} /> : null}
            {step === 'camera' ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>The photo is read for each food and how many are visible. Check the amounts, then save them to My Kitchen.</Text>
                <Action label="Use this photo" onPress={capture} />
                <Pressable accessibilityRole="button" accessibilityLabel="Upload a photo instead" onPress={() => pickImage(kind, false)} style={{ height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Upload a photo instead</Text>
                </Pressable>
              </View>
            ) : null}
            {step === 'barcode' ? (
              <View style={{ gap: 8 }}>
                {Platform.OS !== 'web' && (nativeBarcodeCamera
                  ? <NativeBarcodeCamera onCode={(value) => void lookup(value)} onClose={() => setNativeBarcodeCamera(false)} />
                  : <Action label="Open barcode camera" onPress={() => { if (!busy) setNativeBarcodeCamera(true); }} />)}
                {Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function' ? (
                  <Action label={webBarcodeCamera ? 'Close barcode camera' : 'Open barcode camera'} onPress={() => {
                    if (!busy) { setError(''); setWebBarcodeCamera((current) => !current); }
                  }} />
                ) : null}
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
                  setDrafts(parsed.map((item) => withLocation(toDraft(item, 'manual'))));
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
                    {item.source === 'receipt' && item.purchased ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Scanned {item.purchased}. {item.location === 'fridge' ? 'Refrigerator' : item.location === 'freezer' ? 'Freezer' : 'Pantry'}.</Text> : null}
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
            {step !== 'menu' ? <Pressable accessibilityRole="button" onPress={() => startNewStep('menu')}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Back</Text></Pressable> : null}
          </ScrollView>
        </View>
      </View>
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
    location: item.location || groceryStore(item.name || ''),
    purchased: item.purchased || (source === 'receipt' ? scanStamp() : ''),
    expires: '',
    uncertain: Boolean(item.uncertain),
    note: item.note || '',
    price: item.price || '',
    source,
    barcode: item.barcode || '',
    brand: item.brand || '',
    packageSize: item.packageSize || '',
    allergens: item.allergens || [],
    labelPer100g: item.labelPer100g || null,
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
