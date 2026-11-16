import { io } from 'socket.io-client';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon } from '@/kit/Icon';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { liveApi, LivePerson, LiveSession, takeLive } from '@/lib/live';
import { studioApi, studioYou } from '@/lib/studio';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';

function personId() {
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function initial(name: string) {
  return (name.trim()[0] || '?').toUpperCase();
}

function clockLeft(ends: number, now: number) {
  const seconds = Math.max(0, Math.ceil((ends - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function LiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [you, setYou] = useState<LivePerson | null>(null);
  const [session, setSession] = useState<LiveSession | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [openCooks, setOpenCooks] = useState<LiveSession[]>([]);
  const [note, setNote] = useState('');
  const [comment, setComment] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [followedNames, setFollowedNames] = useState<string[]>([]);
  const [incoming, setIncoming] = useState<{ code: string; from: string }[]>([]);
  const [showCode, setShowCode] = useState(false);
  const [showPeople, setShowPeople] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [askText, setAskText] = useState('');
  const [reply, setReply] = useState('');
  const [blocked, setBlocked] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const me = useMemo(() => personId(), []);
  const enter = useMemo(() => new Animated.Value(0), []);
  const stepFade = useMemo(() => new Animated.Value(1), []);
  const stepShift = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    const held = takeLive();
    if (held) {
      setYou(held.you);
      setSession(held.session);
      setName(held.you.name);
    }
    kitchen.blocked().then(setBlocked).catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const key = String(id || '').toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(key)) return;
    setCodeInput(key);
    liveApi.get(key).then((body) => setSession(body.session)).catch(() => undefined);
  }, [id]);

  useEffect(() => {
    if (session && you) return;
    liveApi.list().then((body) => setOpenCooks(body.sessions.filter((item) => item.kind !== 'global'))).catch(() => setOpenCooks([]));
    const who = name.trim();
    if (!who) return;
    liveApi.invitesFor(who).then((body) => setIncoming(body.invites)).catch(() => setIncoming([]));
  }, [session, you, name]);

  useEffect(() => {
    const fromSession = session?.recipeId;
    const fromRoute = String(id || '');
    const recipeId = fromSession || (/^[A-Z0-9]{4}$/i.test(fromRoute) ? '' : fromRoute);
    if (!recipeId) return;
    chefApi.recipe(recipeId).then((body) => setRecipe(body.recipe)).catch(() => setRecipe(null));
  }, [session?.recipeId, id]);

  useEffect(() => {
    const who = you?.name || name.trim();
    if (!who) return;
    studioYou().then((person) => studioApi.sessions(person)).then((body) => setFollowedNames(body.following || [])).catch(() => setFollowedNames([]));
  }, [you?.name, name, session?.people.length]);

  useEffect(() => {
    if (!session?.code) return;
    const socket = io(getApiUrl(), { transports: ['websocket', 'polling'] });
    socket.emit('join-session', { sessionId: session.code, userId: you?.id || me, userName: you?.name || name, role: you?.role || 'viewer' });
    socket.on('session', (next: LiveSession) => setSession(next));
    const timer = setInterval(() => {
      liveApi.get(session.code).then((body) => setSession(body.session)).catch(() => undefined);
    }, 2000);
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, [session?.code, you?.id, you?.name, you?.role, me, name]);

  async function start() {
    setBusy(true);
    setMessage('');
    try {
      const display = name.trim();
      if (!display) {
        setMessage('Add a display name. Not your legal name.');
        return;
      }
      const body = await liveApi.open(String(id), display, me);
      setYou(body.you);
      setSession(body.session);
    } catch {
      setMessage('Could not start the cook. Is the ChefBuddy server running?');
    } finally {
      setBusy(false);
    }
  }

  async function join(code: string, role: 'friend' | 'viewer') {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      setMessage('Enter the 4-character code.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const trust = await kitchen.trust();
      const display = name.trim();
      if (!display) {
        setMessage('Add a display name. Not your legal name.');
        return;
      }
      const body = await liveApi.join(clean, display, me, role, trust);
      setYou(body.you);
      setSession(body.session);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'That cook is not open.');
    } finally {
      setBusy(false);
    }
  }

  async function move(nextStep: number) {
    if (!session || !you) return;
    try {
      const body = you.role === 'host'
        ? await liveApi.step(session.code, you.id, nextStep)
        : await liveApi.pace(session.code, you.id, nextStep);
      setSession(body.session);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Only the host moves the shared step.');
    }
  }

  async function startTimer(minutes: number) {
    if (!session || !you) return;
    const body = await liveApi.timer(session.code, you.id, minutes);
    setSession(body.session);
  }

  async function addIngredients() {
    if (!recipe) return;
    const currentShop = await kitchen.shop();
    const extras = recipe.ingredients
      .filter((item) => !currentShop.some((row) => row.name.toLowerCase() === item.name.toLowerCase()))
      .map((item) => ({ id: `${recipe.id}-${item.name}`, name: item.name, amount: `${item.amount} ${item.unit}`.trim(), done: false }));
    await kitchen.saveShop([...currentShop, ...extras]);
    setMessage(extras.length ? 'Added to your shopping list.' : 'Those ingredients are already on your list.');
  }

  async function askCoach() {
    const question = askText.trim();
    if (!question || !recipe) return;
    setReply('');
    try {
      const stepsNow = recipe.steps || [];
      const indexNow = Math.min(you?.pace ?? session?.step ?? 0, Math.max(stepsNow.length - 1, 0));
      const body = await chefApi.assistant([{ role: 'user', content: `I am cooking ${recipe.title}. Current step: ${stepsNow[indexNow] || 'the start'}. ${question}` }]);
      setReply(body.reply);
      setAskText('');
    } catch {
      setMessage('Could not reach the cooking assistant.');
    }
  }

  async function finishCook() {
    if (!recipe) return;
    await kitchen.remember({ id: `${recipe.id}-${Date.now()}`, title: recipe.title, recipeId: recipe.id, when: 'Today' });
    setMessage('Saved to your profile.');
  }

  async function leaveCook() {
    if (!session || !you) return;
    try {
      await liveApi.leave(session.code, you.id);
    } catch {
      setMessage('Could not leave. Try again.');
      return;
    }
    setYou(null);
    setSession(null);
    router.back();
  }

  async function reportPerson(personName: string) {
    if (!session || !you) return;
    try {
      await liveApi.report(session.code, you.id, personName, 'Reported from the cook.');
      setMessage('Reported. A person reviews this.');
    } catch {
      setMessage('Could not send that report.');
    }
  }

  async function blockPerson(personName: string) {
    const next = await kitchen.block(personName);
    setBlocked(next);
    setMessage(`${personName} is blocked on this phone.`);
    await leaveCook();
  }

  async function saveNote() {
    if (!session || !you) return;
    const body = await liveApi.note(session.code, you.id, note);
    setSession(body.session);
    setMessage('Shown on your side.');
  }

  async function invite(personName: string) {
    if (!session || !you) return;
    try {
      const body = await liveApi.invite(session.code, you.id, personName);
      setSession(body.session);
      setMessage(`Invited ${personName}.`);
    } catch {
      setMessage('Could not send that invite.');
    }
  }

  async function shareCode() {
    if (!session) return;
    const text = `Cook with me on ChefBuddy. Enter code ${session.code}. Commenting is optional.`;
    try {
      await Share.share({ message: text });
    } catch {
      setMessage(text);
    }
  }

  async function postComment() {
    if (!session || !you) return;
    const text = comment.trim();
    if (!text) {
      setMessage('No comment posted. You can keep cooking.');
      return;
    }
    try {
      const body = await liveApi.comment(session.code, you.id, text);
      setSession(body.session);
      setComment('');
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not post that comment.');
    }
  }

  async function followPerson(personName: string) {
    const studio = await studioYou();
    if (!studio.username) {
      setMessage('Create an account from Profile before you follow someone.');
      return;
    }
    try {
      const body = await studioApi.follow(studio, personName, true);
      const board = await studioApi.sessions(studio);
      setFollowedNames(board.following || []);
      setMessage(body.status === 'pending' ? `Request sent to ${personName}. They approve new follows.` : `You follow ${personName}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not follow them.');
    }
  }

  const inKitchen = Boolean(session && you);
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [inKitchen, enter]);

  const inviteNames = followedNames.filter(
    (personName) => !session?.people.some((person) => person.name.toLowerCase() === personName.toLowerCase()),
  );
  const host = session?.people.find((person) => person.role === 'host');
  const friend = session?.people.find((person) => person.role === 'friend');
  const watchers = session?.people.filter((person) => person.role === 'viewer') || [];
  const steps = recipe?.steps || [];
  const self = session?.people.find((person) => person.id === you?.id) || you;
  const watching = self?.role === 'viewer';
  const mine = watching ? (session?.step || 0) : (self?.pace ?? session?.step ?? 0);
  const stepIndex = Math.min(mine, Math.max(steps.length - 1, 0));
  const globalRoom = session?.kind === 'global';
  const hidden = (personName: string) => blocked.some((item) => item.toLowerCase() === personName.toLowerCase());
  const current = steps[stepIndex];
  const seenStep = useMemo(() => ({ value: stepIndex }), []);
  useEffect(() => {
    if (seenStep.value === stepIndex) return;
    seenStep.value = stepIndex;
    stepFade.setValue(0);
    stepShift.setValue(12);
    Animated.parallel([
      Animated.timing(stepFade, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(stepShift, { toValue: 0, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [stepIndex, seenStep, stepFade, stepShift]);
  const calm = /^(Could not|Only the|Enter the|That cook|Keep |Global |Agree |Add a|Watchers )/.test(message);


  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <View style={{ transform: [{ rotate: '180deg' }] }}>
          <Icon name="chev" color={colors.text} />
        </View>
      </Pressable>

      <Animated.View
        style={{
          gap: 28,
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
        }}
      >
        {!session || !you ? (
          <Lobby
            recipe={recipe}
            name={name}
            setName={setName}
            codeInput={codeInput}
            setCodeInput={setCodeInput}
            showCode={showCode}
            setShowCode={setShowCode}
            busy={busy}
            canStart={Boolean(id && !/^[A-Z0-9]{4}$/i.test(String(id)))}
            onStart={start}
            onJoin={join}
            incoming={incoming}
            openCooks={openCooks}
          />
        ) : (
          <>
            <View style={styles.topLine}>
              <Text style={[styles.recipeName, { color: colors.text }]}>{recipe?.title || 'Cook together'}</Text>
              {globalRoom ? (
                <View style={styles.liveRow}>
                  <View style={[styles.dot, { backgroundColor: colors.success }]} />
                  <Text style={[styles.meta, { color: colors.textMuted }]}>Group</Text>
                </View>
              ) : (
                <Pressable accessibilityRole="button" accessibilityLabel={`Share code ${session.code}`} onPress={shareCode} style={styles.liveRow}>
                  <Text style={[styles.code, { color: colors.text }]}>{session.code}</Text>
                  <View style={[styles.dot, { backgroundColor: colors.success }]} />
                </Pressable>
              )}
            </View>

            <View style={{ gap: 18, paddingTop: 12 }}>
              <Text style={[styles.meta, { color: colors.textMuted }]}>{steps.length ? `Step ${stepIndex + 1} of ${steps.length}` : 'One moment'}</Text>
              <Animated.Text
                style={[
                  styles.step,
                  { color: colors.text, opacity: stepFade, transform: [{ translateY: stepShift }] },
                ]}
              >
                {current || 'The step will appear here.'}
              </Animated.Text>
              <View style={styles.dots}>
                {steps.map((step, index) => (
                  <View key={`${step}-${index}`} style={[styles.progress, { backgroundColor: index <= stepIndex ? colors.text : colors.line }]} />
                ))}
              </View>
            </View>

            {self?.role === 'viewer' ? (
              <Text style={[styles.meta, { color: colors.textMuted }]}>{host?.name || 'The host'} moves the shared step. You are watching.</Text>
            ) : (
              <View style={{ gap: 14 }}>
                <View style={styles.stepActions}>
                  <Pressable accessibilityRole="button" disabled={stepIndex === 0} onPress={() => move(stepIndex - 1)}>
                    <Text style={[styles.quiet, { color: stepIndex === 0 ? colors.line : colors.text }]}>Back</Text>
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={stepIndex >= steps.length - 1 ? 'Save this cook' : 'Next'}
                      disabled={!steps.length}
                      onPress={() => (stepIndex >= steps.length - 1 ? finishCook() : move(stepIndex + 1))}
                    />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
                  <Pressable accessibilityRole="button" onPress={() => startTimer(5)}><Text style={[styles.quiet, { color: colors.text }]}>5 min</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => startTimer(10)}><Text style={[styles.quiet, { color: colors.text }]}>10 min</Text></Pressable>
                  {(self?.timerEndsAt || 0) > now ? (
                    <Text style={[styles.meta, { color: colors.text }]}>{clockLeft(self?.timerEndsAt || 0, now)}</Text>
                  ) : (
                    <Pressable accessibilityRole="button" onPress={() => startTimer(0)}><Text style={[styles.meta, { color: colors.textMuted }]}>Timer</Text></Pressable>
                  )}
                </View>
                {session.people.filter((person) => person.id !== you.id && !hidden(person.name)).map((person) => (
                  <Text key={person.id} style={[styles.meta, { color: colors.textMuted }]}>
                    {person.name} · step {(person.role === 'host' ? session.step : person.pace || 0) + 1}
                    {(person.timerEndsAt || 0) > now ? ` · ${clockLeft(person.timerEndsAt || 0, now)}` : ''}
                  </Text>
                ))}
              </View>
            )}

            <View style={[styles.hairline, { backgroundColor: colors.line }]} />

            <View style={styles.faces}>
              <Face name={host?.name || 'You'} caption={host?.note || 'Leading'} />
              <Face name={friend?.name || ''} caption={friend ? friend.note || 'Beside you' : 'Open'} mark={friend ? undefined : '+'} onPress={friend ? undefined : () => setShowPeople(true)} />
            </View>

            {you.id ? (
              <TextInput
                value={note}
                onChangeText={setNote}
                onSubmitEditing={saveNote}
                placeholder="A note on your side"
                placeholderTextColor={colors.textMuted}
                style={[styles.noteInput, { color: colors.text, borderBottomColor: colors.line }]}
              />
            ) : null}

            <View style={{ flexDirection: 'row', gap: 18 }}>
              <Pressable accessibilityRole="button" onPress={() => setShowPeople((open) => !open)}>
                <Text style={[styles.quiet, { color: colors.text }]}>{showPeople ? 'Hide people' : 'People'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={addIngredients}>
                <Text style={[styles.quiet, { color: colors.text }]}>Shopping list</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setAskOpen((open) => !open)}>
                <Text style={[styles.quiet, { color: colors.text }]}>Ask</Text>
              </Pressable>
            </View>

            {askOpen ? (
              <View style={{ gap: 8 }}>
                <TextInput
                  value={askText}
                  onChangeText={setAskText}
                  placeholder="Ask about this step"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.noteInput, { color: colors.text, borderBottomColor: colors.line }]}
                />
                <Pressable accessibilityRole="button" onPress={askCoach}>
                  <Text style={[styles.quiet, { color: colors.text }]}>Send to the assistant</Text>
                </Pressable>
                {reply ? <Text style={[styles.commentBody, { color: colors.text }]}>{reply}</Text> : null}
              </View>
            ) : null}

            {showPeople ? (
              <View style={{ gap: 14 }}>
                {session.people.filter((person) => !hidden(person.name)).map((person) => {
                  const followed = followedNames.some((entry) => entry.toLowerCase() === person.name.toLowerCase());
                  const role = person.role === 'host' ? 'Leading' : person.role === 'friend' ? 'Beside you' : 'Watching';
                  return (
                    <View key={person.id} style={styles.personRow}>
                      <Face name={person.name} caption={role} compact />
                      {person.name !== you.name ? (
                        <View style={{ flexDirection: 'row', gap: 14 }}>
                          <Pressable accessibilityRole="button" disabled={followed} onPress={() => followPerson(person.name)}>
                            <Text style={[styles.quiet, { color: followed ? colors.textMuted : colors.text }]}>{followed ? 'Following' : 'Follow'}</Text>
                          </Pressable>
                          <Pressable accessibilityRole="button" onPress={() => reportPerson(person.name)}>
                            <Text style={[styles.quiet, { color: colors.text }]}>Report</Text>
                          </Pressable>
                          <Pressable accessibilityRole="button" onPress={() => blockPerson(person.name)}>
                            <Text style={[styles.quiet, { color: colors.text }]}>Block</Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                {watchers.length === 0 ? <Text style={[styles.meta, { color: colors.textMuted }]}>No one watching.</Text> : null}
                {globalRoom ? null : inviteNames.map((personName) => {
                  const sent = session.invites?.some((invite) => invite.name === personName);
                  return (
                    <View key={personName} style={styles.personRow}>
                      <Face name={personName} caption="Not here yet" compact />
                      <Pressable accessibilityRole="button" disabled={sent} onPress={() => invite(personName)}>
                        <Text style={[styles.quiet, { color: sent ? colors.textMuted : colors.text }]}>{sent ? 'Invited' : 'Invite'}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              <Text style={[styles.meta, { color: colors.textMuted }]}>Camera stays off. This cook is not recorded. You can leave any time.</Text>
              {(session.comments || []).filter((line) => !hidden(line.name)).slice(-2).map((line) => (
                <Text key={line.id} style={[styles.commentBody, { color: colors.text }]}>
                  <Text style={{ fontFamily: 'Figtree_600SemiBold' }}>{line.name}  </Text>
                  {line.text}
                </Text>
              ))}
              <View style={[styles.composer, { borderBottomColor: colors.line }]}>
                <TextInput
                  value={comment}
                  onChangeText={setComment}
                  placeholder="Comment, or leave it"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.composerInput, { color: colors.text }]}
                />
                <Pressable accessibilityRole="button" onPress={postComment}>
                  <Text style={[styles.quiet, { color: comment.trim() ? colors.text : colors.textMuted }]}>Send</Text>
                </Pressable>
              </View>
              <Pressable accessibilityRole="button" onPress={leaveCook}>
                <Text style={[styles.quiet, { color: colors.text }]}>Leave</Text>
              </Pressable>
            </View>
          </>
        )}
        {message ? <Text style={[styles.notice, { color: calm ? colors.error : colors.textMuted }]}>{message}</Text> : null}
      </Animated.View>
    </ScrollView>
  );
}

function Lobby({
  recipe,
  name,
  setName,
  codeInput,
  setCodeInput,
  showCode,
  setShowCode,
  busy,
  canStart,
  onStart,
  onJoin,
  incoming,
  openCooks,
}: {
  recipe: Recipe | null;
  name: string;
  setName: (value: string) => void;
  codeInput: string;
  setCodeInput: (value: string) => void;
  showCode: boolean;
  setShowCode: (value: boolean) => void;
  busy: boolean;
  canStart: boolean;
  onStart: () => void;
  onJoin: (code: string, role: 'friend' | 'viewer') => void;
  incoming: { code: string; from: string }[];
  openCooks: LiveSession[];
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 28, paddingTop: 28 }}>
      <View style={{ gap: 10 }}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>Cook together</Text>
        <Text style={[styles.title, { color: colors.text }]}>{recipe?.title || 'Same step'}</Text>
        <Text style={[styles.lede, { color: colors.textMuted }]}>Two kitchens. One step. Talk only if you want to.</Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={[styles.meta, { color: colors.textMuted }]}>Display name</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Display name" placeholderTextColor={colors.textMuted} style={[styles.nameInput, { color: colors.text, borderBottomColor: colors.line }]} />
      </View>
      {canStart ? <Button label="Start" loading={busy} onPress={onStart} /> : null}
      {incoming.map((invite) => (
        <Pressable key={invite.code} accessibilityRole="button" onPress={() => onJoin(invite.code, 'friend')} style={styles.personRow}>
          <Face name={invite.from} caption={`Invited you · ${invite.code}`} compact />
          <Text style={[styles.quiet, { color: colors.text }]}>Join</Text>
        </Pressable>
      ))}
      <Pressable accessibilityRole="button" onPress={() => setShowCode(!showCode)}>
        <Text style={[styles.quiet, { color: colors.text }]}>{showCode ? 'Hide code' : 'I have a code'}</Text>
      </Pressable>
      {showCode ? (
        <View style={{ gap: 12 }}>
          <TextInput
            value={codeInput}
            onChangeText={setCodeInput}
            autoCapitalize="characters"
            placeholder="AB12"
            placeholderTextColor={colors.textMuted}
            style={[styles.nameInput, { color: colors.text, borderBottomColor: colors.line, letterSpacing: 2 }]}
          />
          <Button label="Cook beside them" variant="secondary" loading={busy} onPress={() => onJoin(codeInput, 'friend')} />
          <Pressable accessibilityRole="button" onPress={() => onJoin(codeInput, 'viewer')}>
            <Text style={[styles.quiet, { color: colors.textMuted }]}>Watch instead</Text>
          </Pressable>
        </View>
      ) : null}
      {openCooks.length ? (
        <View style={{ gap: 12 }}>
          <Text style={[styles.meta, { color: colors.textMuted }]}>Open now</Text>
          {openCooks.slice(0, 3).map((cook) => (
            <Pressable key={cook.code} accessibilityRole="button" onPress={() => onJoin(cook.code, 'friend')} style={styles.personRow}>
              <View style={[styles.dot, { backgroundColor: colors.success }]} />
              <Text style={[styles.personName, { color: colors.text, flex: 1 }]}>{cook.code}</Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>{cook.people.length} here</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Face({ name, caption, mark, compact, onPress }: { name: string; caption: string; mark?: string; compact?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  const body = (
    <View style={[styles.face, compact && { flex: 1 }]}>
      <View style={[styles.avatar, { backgroundColor: mark ? 'transparent' : colors.text, borderColor: colors.line, borderWidth: mark ? 1 : 0 }]}>
        <Text style={{ color: mark ? colors.textMuted : colors.background, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{mark || initial(name)}</Text>
      </View>
      <View style={{ gap: 2, flexShrink: 1 }}>
        <Text style={[styles.personName, { color: colors.text }]} numberOfLines={1}>{name || 'Open seat'}</Text>
        {caption ? <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>{caption}</Text> : null}
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 64 },
  back: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  kicker: { fontFamily: 'Figtree_600SemiBold', fontSize: 12, letterSpacing: 1.4 },
  title: { fontFamily: 'Figtree_600SemiBold', fontSize: 40, lineHeight: 44, letterSpacing: -1.2 },
  lede: { fontFamily: 'Figtree_400Regular', fontSize: 17, lineHeight: 24 },
  nameInput: { fontFamily: 'Figtree_500Medium', fontSize: 22, paddingVertical: 10, borderBottomWidth: 1 },
  recipeName: { fontFamily: 'Figtree_600SemiBold', fontSize: 17, letterSpacing: -0.3 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  meta: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  step: { fontFamily: 'Figtree_500Medium', fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 4 },
  progress: { flex: 1, height: 2, borderRadius: 1 },
  stepActions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  quiet: { fontFamily: 'Figtree_600SemiBold', fontSize: 15 },
  hairline: { height: 1, width: '100%' },
  faces: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  face: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  code: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, letterSpacing: 1.2 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  personName: { fontFamily: 'Figtree_600SemiBold', fontSize: 15 },
  noteInput: { fontFamily: 'Figtree_400Regular', fontSize: 15, paddingVertical: 8, borderBottomWidth: 1 },
  commentBody: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1 },
  composerInput: { flex: 1, fontFamily: 'Figtree_400Regular', fontSize: 16, paddingVertical: 12 },
  notice: { fontFamily: 'Figtree_500Medium', fontSize: 14 },
});
