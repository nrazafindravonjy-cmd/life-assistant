import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, type ScrollViewInstance, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activeModelId, addMsg, ask, clearHistory, download, history, isDownloaded, Model, models, Msg, removeModel, runCommand, setActiveModel, stopAsking } from '../lib/assistant';
import { fonts, useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Glass } from '../ui/Glass';
import { T } from '../ui/Text';
import { Waves } from '../ui/Waves';

const suggestions = ['What should I focus on today?', 'How is my spending this month?', 'Plan my week', 'How have I been feeling lately?', 'task call mum tomorrow', 'spent 5000 on food'];

export default function Assistant() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [stream, setStream] = useState('');
  const [model, setModel] = useState<Model>(models[1]);
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [setup, setSetup] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const dl = useRef<Awaited<ReturnType<typeof download>> | null>(null);

  const load = useCallback(async () => {
    const [h, id] = await Promise.all([history(db), activeModelId(db)]);
    setMsgs(h);
    setModel(models.find((m) => m.id === id) ?? models[1]);
    const r: Record<string, boolean> = {};
    for (const m of models) r[m.id] = await isDownloaded(m);
    setReady(r);
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (e) => {
    const t = e.results[0]?.transcript ?? '';
    setText(t);
    if (e.isFinal && t.trim()) send(t);
  });
  useSpeechRecognitionEvent('error', (e) => { setListening(false); if (e.error !== 'no-speech' && e.error !== 'aborted') Alert.alert('Voice input', e.message); });

  async function listen() {
    if (listening) return ExpoSpeechRecognitionModule.stop();
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) return Alert.alert('Microphone needed', 'Allow the microphone in Android settings to talk to the assistant.');
    ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, continuous: false });
  }

  async function send(q = text) {
    const question = q.trim();
    if (!question || busy) return;
    setText('');
    const um = await addMsg(db, 'user', question);
    setMsgs((m) => [...m, um]);
    setBusy(true);
    try {
      const done = await runCommand(db, question);
      let answer = done;
      if (!answer) {
        if (!ready[model.id]) answer = 'I can add tasks, spending, notes, water and weight right away. To answer questions, download a language model first (tap the model name above).';
        else {
          let acc = '';
          answer = await ask(db, model, msgs, question, (t) => { acc += t; setStream(acc); scroll.current?.scrollToEnd({ animated: false }); });
        }
      }
      const am = await addMsg(db, 'assistant', answer || '…');
      setMsgs((m) => [...m, am]);
      if (speak && answer) Speech.speak(answer, { language: 'en-US' });
    } catch (e) {
      Alert.alert('Assistant error', String(e));
    } finally {
      setBusy(false); setStream('');
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  }

  async function get(m: Model) {
    if (progress !== null) return;
    setProgress(0);
    try {
      dl.current = await download(m, setProgress);
      const r = await dl.current.done;
      if (r?.status && r.status >= 400) throw new Error(`HTTP ${r.status}`);
      await setActiveModel(db, m.id);
      await load();
    } catch (e) { Alert.alert('Download stopped', String(e)); }
    finally { setProgress(null); dl.current = null; }
  }

  const modelPanel = (
    <Glass style={{ padding: 16, gap: 10 }}>
      <T v="semibold">On-device model</T>
      <T v="label" soft>Runs fully on your phone, no internet needed after download. Download once over Wi-Fi.</T>
      {models.map((m) => (
        <View key={m.id} style={{ gap: 6, paddingVertical: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1 }}><T v="medium">{m.name} · {m.size}{model.id === m.id ? ' · active' : ''}</T><T v="label" soft>{m.about}</T></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {ready[m.id] ? (
              <>
                {model.id !== m.id && <Chip label="Use" onPress={async () => { await setActiveModel(db, m.id); setModel(m); }} />}
                <Chip label="Delete" onPress={async () => { await removeModel(m); load(); }} />
              </>
            ) : <Chip label={progress !== null ? 'Downloading…' : 'Download'} onPress={() => get(m)} />}
          </View>
        </View>
      ))}
      {progress !== null && (
        <View style={{ gap: 6 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: p.line }}><View style={{ width: `${progress * 100}%`, height: 8, borderRadius: 4, backgroundColor: p.accent }} /></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T v="label" soft>{Math.round(progress * 100)}%</T>
            <Pressable onPress={() => dl.current?.task.cancelAsync()} hitSlop={10}><T v="label" color="#B4432E">Cancel</T></Pressable>
          </View>
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label={speak ? 'Read answers aloud: on' : 'Read answers aloud: off'} on={speak} onPress={() => { setSpeak(!speak); Speech.stop(); }} />
        <Chip label="Clear chat" onPress={() => Alert.alert('Clear conversation?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: async () => { await clearHistory(db); setMsgs([]); } }])} />
      </View>
    </Glass>
  );

  const bubble = (role: string, content: string, key: string) => (
    <View key={key} style={{ alignSelf: role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '86%' }}>
      {role === 'user' ? (
        <View style={{ backgroundColor: p.accent, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}><T color={p.onAccent}>{content}</T></View>
      ) : (
        <Glass style={{ paddingHorizontal: 14, paddingVertical: 10, borderBottomLeftRadius: 6 }} radius={20}><T selectable>{content}</T></Glass>
      )}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: p.bg }}>
      <Waves />
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
        <Pressable onPress={() => setSetup(!setup)} hitSlop={12}><T v="label" color={p.accent}>{ready[model.id] ? model.name : 'No model'} ▾</T></Pressable>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, gap: 12 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        <T v="hero">Assistant</T>
        {(setup || !ready[model.id]) && modelPanel}
        {msgs.length === 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{suggestions.map((s) => <Chip key={s} label={s} onPress={() => send(s)} />)}</View>
        )}
        {msgs.map((m) => bubble(m.role, m.content, m.id))}
        {busy && (stream ? bubble('assistant', stream, 'stream') : <ActivityIndicator color={p.accent} style={{ alignSelf: 'flex-start' }} />)}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 12, alignItems: 'flex-end' }}>
        <Glass style={{ flex: 1, paddingHorizontal: 16 }} radius={24}>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={() => send()} placeholder={listening ? 'Listening…' : 'Ask or tell me something'} placeholderTextColor={p.inkSoft}
            multiline accessibilityLabel="Message" style={{ minHeight: 48, maxHeight: 120, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 16, color: p.ink }} />
        </Glass>
        <Pressable onPress={listen} accessibilityLabel={listening ? 'Stop listening' : 'Speak'}
          style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: listening ? '#B4432E' : p.glass, borderWidth: 1, borderColor: p.glassBorder }}>
          <T v="h2" color={listening ? '#fff' : p.ink}>●</T>
        </Pressable>
        <Pressable onPress={() => (busy ? stopAsking() : send())} accessibilityLabel={busy ? 'Stop' : 'Send'}
          style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: p.accent }}>
          <T v="h2" color={p.onAccent}>{busy ? '■' : '↑'}</T>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
