import Ionicons from '@expo/vector-icons/Ionicons';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { radius, space } from '@/theme/tokens';
import { type } from '@/theme/typography';

type ToastItem = {
  id: number;
  kind: 'success' | 'error';
  message: string;
  onRetry?: () => void;
};

type ToastApi = {
  success: (message: string) => void;
  error: (message: string, onRetry?: () => void) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const { colors } = useTheme();

  const success = useCallback((message: string) => {
    setToast({ id: Date.now(), kind: 'success', message });
  }, []);

  const error = useCallback((message: string, onRetry?: () => void) => {
    setToast({ id: Date.now(), kind: 'error', message, onRetry });
  }, []);

  useEffect(()=>{if(!toast||toast.kind!=='success')return;const timer=setTimeout(()=>setToast(current=>current===toast?null:current),3500);return()=>clearTimeout(timer);},[toast]);

  const api = useMemo(() => ({ success, error }), [success, error]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <View
          pointerEvents={toast.kind==='success'?'none':'auto'}
          accessibilityRole="alert"
          style={[
            styles.toast,
            {
              backgroundColor: toast.kind === 'success' ? colors.successSoft : colors.errorSoft,
            },
          ]}
        >
          <Ionicons
            name={toast.kind === 'success' ? 'checkmark-circle' : 'alert-circle'}
            size={20}
            color={toast.kind === 'success' ? colors.success : colors.error}
          />
          <Text style={[type.body, { color: colors.text, flex: 1 }]}>{toast.message}</Text>
          {toast.onRetry ? (
            <Pressable accessibilityRole="button" onPress={toast.onRetry}>
              <Text style={[type.meta, { color: colors.error }]}>Retry</Text>
            </Pressable>
          ) : null}
          {toast.kind==='error'?<Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={() => setToast(null)}>
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </Pressable>:null}
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}

export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  return (
    <Modal visible={visible} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close sheet" />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
        <Text style={[type.section, { color: colors.text }]}>{title}</Text>
        {children}
      </View>
    </Modal>
  );
}

export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  return (
    <Modal visible={visible} transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={onCancel}>
      <View style={styles.dialogWrap}>
        <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
          <Text style={[type.section, { color: colors.text }]}>{title}</Text>
          <Text style={[type.body, { color: colors.textMuted }]}>{body}</Text>
          <Button label={confirmLabel} variant={destructive ? 'destructive' : 'primary'} onPress={onConfirm} />
          <Button label={cancelLabel} variant="secondary" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

export function Banner({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: colors.warningSoft }]}>
      <Ionicons name="cloud-offline" size={18} color={colors.warning} />
      <Text style={[type.meta, { color: colors.warning, flex: 1 }]}>{message}</Text>
    </View>
  );
}

export function EmptyState({
  icon = 'file-tray-outline',
  message,
  actionLabel,
  onAction,
}: {
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  message: string;
  actionLabel: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={36} color={colors.textMuted} />
      <Text style={[type.body, { color: colors.text, textAlign: 'center' }]}>{message}</Text>
      {onAction ? <Button label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Ionicons name="alert-circle-outline" size={36} color={colors.error} />
      <Text style={[type.body, { color: colors.text, textAlign: 'center' }]}>{message}</Text>
      {onRetry ? <Button label="Retry" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: space.screen,
    right: space.screen,
    bottom: 110,
    borderRadius: radius.card,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(14,11,10,0.4)' },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: space.screen,
    gap: 14,
    paddingBottom: 32,
  },
  dialogWrap: {
    flex: 1,
    backgroundColor: 'rgba(14,11,10,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.screen,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: radius.card,
    padding: space.screen,
    gap: 12,
  },
  banner: {
    borderRadius: radius.input,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  center: { alignItems: 'center', gap: 12, padding: space.screen, maxWidth: 540, alignSelf: 'center', width: '100%' },
});
