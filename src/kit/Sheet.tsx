import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';

export function Sheet({ visible, onClose, title, children, placement='bottom', footer, scrollKey }: {placement?:'bottom'|'side'; visible: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; scrollKey?: number }) {
  // A chat keeps its message box in `footer`, below the scrolling messages, and `scrollKey` brings the newest message into view.
  const scroller = React.useRef<ScrollView>(null);
  React.useEffect(() => { if (scrollKey !== undefined) { const timer = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60); return () => clearTimeout(timer); } return undefined; }, [scrollKey]);
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const useSideSheet = placement === 'side' && width >= 640;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.scrim} />
      <View style={[styles.sheet, { backgroundColor: colors.background },useSideSheet ? { left: undefined, right: 20, top: 80, bottom: 24, width: Math.min(360, width - 40), maxHeight: undefined, borderRadius: 24 } : null]}>
        <View style={[styles.grab, { backgroundColor: colors.line }]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold' }}>Done</Text></Pressable>
        </View>
        <ScrollView ref={scroller} style={footer ? { flexShrink: 1 } : undefined} contentContainerStyle={{ gap: 4, paddingBottom: footer ? 8 : 24 }}>{children}</ScrollView>
        {footer ? <View style={{ paddingBottom: 18, gap: 8 }}>{footer}</View> : null}
      </View>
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
        {detail ? <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13, marginTop: 2 }}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(20,24,22,0.4)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '80%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, gap: 12, alignSelf: 'center', width: '100%', maxWidth: 640 },
  grab: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  title: { flex: 1, fontFamily: 'Figtree_700Bold', fontSize: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 10, borderRadius: 14 },
});
