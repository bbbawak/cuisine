import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { assistantMessage, textToSpeech, speechToText } from '../utils/api';
import * as FileSystem from 'expo-file-system';
import * as Audio from 'expo-av';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const AssistantScreen = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const sendMessage = async () => {
    if (!input.trim()) return;
    const newMessages = [...messages, { role: 'user', content: input.trim() }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);
    setError(null);
    try {
      const res = await assistantMessage(newMessages.map(m => ({ role: m.role, content: m.content })));
      setMessages([...newMessages, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setError('Failed to get assistant reply.');
    } finally {
      setLoading(false);
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const playAssistantReply = async () => {
    const lastAssistantMsg = [...messages].reverse().find(m => m.role === 'assistant');
    if (!lastAssistantMsg) return;
    setPlaying(true);
    try {
      const res = await textToSpeech(lastAssistantMsg.content);
      const audioUri = FileSystem.cacheDirectory + 'assistant-reply.mp3';
      await FileSystem.writeAsStringAsync(audioUri, res.audioBase64, { encoding: FileSystem.EncodingType.Base64 });
      const { sound } = await Audio.Sound.createAsync({ uri: audioUri });
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate(status => {
        if (!status.isLoaded || status.didJustFinish) {
          setPlaying(false);
          sound.unloadAsync();
        }
      });
    } catch (err) {
      setError('Failed to play audio.');
      setPlaying(false);
    }
  };

  const startRecording = async () => {
    try {
      setIsRecording(true);
      await Audio.requestPermissionsAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync(Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY);
      await rec.startAsync();
      setRecording(rec);
    } catch (err) {
      setError('Failed to start recording.');
      setIsRecording(false);
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    setIsRecording(false);
    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (uri) {
        const audioBase64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
        const res = await speechToText(audioBase64);
        setInput(res.transcript);
      }
    } catch (err) {
      setError('Failed to transcribe audio.');
    } finally {
      setRecording(null);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Text style={styles.title}>AI Cooking Assistant</Text>
        </View>
        <ScrollView
          style={styles.chat}
          contentContainerStyle={styles.chatContent}
          ref={scrollViewRef}
          onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.length === 0 && (
            <Text style={styles.emptyText}>Ask me anything about cooking, meal planning, or recipes!</Text>
          )}
          {messages.map((msg, idx) => (
            <View key={idx} style={[styles.message, msg.role === 'user' ? styles.userMsg : styles.assistantMsg]}>
              <Text style={styles.msgText}>{msg.content}</Text>
            </View>
          ))}
          {loading && <ActivityIndicator style={{ marginTop: 8 }} />}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Type your message..."
            value={input}
            onChangeText={setInput}
            onSubmitEditing={sendMessage}
            editable={!loading}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={sendMessage} disabled={loading || !input.trim()}>
            <Text style={styles.sendBtnText}>Send</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.voiceRow}>
          <TouchableOpacity style={styles.voiceBtn} onPress={playAssistantReply} disabled={playing || loading}>
            <Text style={styles.voiceBtnText}>{playing ? 'Playing...' : '🔊 Play Reply'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.voiceBtn, isRecording ? styles.voiceBtnActive : null]}
            onPress={isRecording ? stopRecording : startRecording}
            disabled={loading}
          >
            <Text style={styles.voiceBtnText}>{isRecording ? '⏹ Stop Recording' : '🎤 Speak'}</Text>
          </TouchableOpacity>
        </View>
        {error && <Text style={{ color: 'red', margin: 8 }}>{error}</Text>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { padding: SPACING.l, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary },
  chat: { flex: 1, padding: SPACING.l },
  chatContent: { paddingBottom: 16 },
  emptyText: { color: COLORS.text.secondary, textAlign: 'center', marginTop: 32 },
  message: { marginBottom: 12, padding: 12, borderRadius: 12, maxWidth: '80%' },
  userMsg: { alignSelf: 'flex-end', backgroundColor: COLORS.primary, borderTopRightRadius: 0 },
  assistantMsg: { alignSelf: 'flex-start', backgroundColor: COLORS.lightGray, borderTopLeftRadius: 0 },
  msgText: { color: COLORS.text.primary },
  inputRow: { flexDirection: 'row', padding: SPACING.m, borderTopWidth: 1, borderTopColor: COLORS.lightGray, backgroundColor: COLORS.white },
  input: { flex: 1, backgroundColor: COLORS.white, borderRadius: 8, padding: 12, fontSize: SIZES.body2, marginRight: 8 },
  sendBtn: { backgroundColor: COLORS.primary, borderRadius: 8, padding: 12, justifyContent: 'center', alignItems: 'center' },
  sendBtnText: { color: COLORS.white, fontWeight: 'bold' },
  voiceRow: { flexDirection: 'row', padding: SPACING.m, borderTopWidth: 1, borderTopColor: COLORS.lightGray, backgroundColor: COLORS.white },
  voiceBtn: { backgroundColor: COLORS.primary, borderRadius: 8, padding: 12, justifyContent: 'center', alignItems: 'center', flex: 1 },
  voiceBtnText: { color: COLORS.white, fontWeight: 'bold' },
  voiceBtnActive: { backgroundColor: COLORS.active },
});

export default AssistantScreen; 