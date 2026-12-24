import React from 'react';
import { Glass } from '@/kit/Glass';
import { useWindowDimensions } from '@/kit/appWindow';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { useReduceTransparency } from '@/kit/useReduceTransparency';

export function Sheet({ visible, onClose, title, children, placement='bottom', footer, scrollKey, tone }: {placement?:'bottom'|'side'; visible: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; scrollKey?: number; tone?: 'warm' }) {
  // A chat keeps its message box in `footer`, below the scrolling messages, and `scrollKey` brings the newest message into view.
  const scroller = React.useRef<ScrollView>(null);
  const reduceMotion = useReduceMotion();
  const reduceTransparency = useReduceTransparency();
  React.useEffect(() => { if (scrollKey !== undefined) { const timer = setTimeout(() => scroller.current?.scrollToEnd({ animated: !reduceMotion }), 60); return () => clearTimeout(timer); } return undefined; }, [scrollKey, reduceMotion]);
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const useSideSheet = placement === 'side' && width >= 640;
  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <Pressable accessible={false} onPress={onClose} style={[styles.scrim, reduceTransparency && { backgroundColor: colors.midnight }]} />
      <Glass accessibilityViewIsModal kind="frosted" tone="strong" radius={32} blur={30} style={[styles.sheet,  { paddingBottom: Math.max(12, insets.bottom), borderColor: colors.line }, useSideSheet ? { left: undefined, right: 20, top: 80, bottom: 24, width: Math.min(360, width - 40), maxHeight: undefined, borderRadius: 24 } : { left: Math.max(0, (width - 640) / 2), right: undefined }]}>
        {useSideSheet ? null : <View style={[styles.grab, { backgroundColor: colors.line }]} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text accessibilityRole="header" style={[styles.title, { color: tone === 'warm' && scheme === 'light' ? '#2D211A' : colors.text }]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={[styles.close, { backgroundColor: colors.surfaceSoft }]}>
            <Icon name="close" size={20} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" ref={scroller} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 4, paddingBottom: 8 }}>{children}</ScrollView>
        {footer ? <View style={{ gap: 8 }}>{footer}</View> : null}
      </Glass>
    </Modal>
  );
}

export function SheetRow({ icon, label, detail, onPress, danger, disabled }: { icon: IconName; label: string; detail?: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.row, pressed ? { backgroundColor: colors.surfaceSoft } : null, disabled ? { opacity: 0.45 } : null]}>
      <Icon name={icon} size={20} color={danger ? colors.error : colors.accent} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? colors.error : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{label}</Text>
        {detail ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13, marginTop: 2 }}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(20,24,22,0.4)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '78%', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, gap: 12, alignSelf: 'center', width: '100%', maxWidth: 640 },
  grab: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  close: { minHeight: 44, minWidth: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: 'Fraunces_600SemiBold', fontSize: 25, lineHeight:32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 10, borderRadius: 14 },
});
