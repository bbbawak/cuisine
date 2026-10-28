import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { Pressable, ScrollView, Share, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Button } from '@/kit/Button';
import { DeviceCheck } from '@/features/studio/DeviceCheck';
import { WebStage } from '@/features/studio/WebStage';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { sameFood } from '@/lib/pantry';
import { StudioSession, StudioYou, saveStudioYou, studioApi, studioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';

export default function StudioScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const [you, setYou] = useState<StudioYou | null>(null);
  const [session, setSession] = useState<StudioSession | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [joined, setJoined] = useState(false);
  const [name, setName] = useState('');
  const [adult, setAdult] = useState(false);
  const [conduct, setConduct] = useState(false);
  const [comment, setComment] = useState('');
  const [question, setQuestion] = useState('');
  const [invite, setInvite] = useState('');
  const [panel, setPanel] = useState<'Chat' | 'Recipe' | 'People'>('Chat');
  const [camera, setCamera] = useState(false);
  const [media, setMedia] = useState<{ token: string; url: string; publish: boolean } | null>(null);
  const [videoNote, setVideoNote] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [have, setHave] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const [servings, setServings] = useState(0);
  const [ask, setAsk] = useState('');
  const [reply, setReply] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [ending, setEnding] = useState(false);
  const [timerLabel, setTimerLabel] = useState('');

  useEffect(() => {
    studioYou().then((value) => {
      setYou(value);
      setName(value.name);
    });
    kitchen.trust().then((trust) => {
      setAdult(trust.adult);
      setConduct(trust.conduct);
    });
    kitchen.pantry().then((items) => setHave(items.map((item) => item.name)));
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!you || !code) return undefined;
    let live = true;
    const pull = () => {
      studioApi.open(you, String(code)).then((body) => {
        if (!live) return;
        setSession(body.session);
        setJoined(body.session.people.some((person) => person.id === you.id));
      }).catch((error) => {
        if (live) setMessage(error instanceof Error ? error.message : 'This session is not open to you.');
      });
    };
    pull();
    const timer = setInterval(pull, 2000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [you, code]);

  useEffect(() => {
    const guide = session?.guide;
    if (guide?.steps?.length) {
      setRecipe({
        id: session.recipeId || 'library',
        title: guide.title,
        description: '',
        cuisine: session.cuisine || '',
        diet: [],
        minutes: 0,
        servings: guide.servings || 4,
        difficulty: '',
        tags: [],
        image: '',
        author: '',
        ingredients: guide.ingredients,
        steps: guide.steps,
      });
      setServings((current) => current || guide.servings || 4);
      return;
    }
    if (!session?.recipeId || session.recipeId === 'library') return;
    chefApi.recipe(session.recipeId).then((body) => {
      setRecipe(body.recipe);
      setServings((current) => current || body.recipe.servings || 1);
    }).catch(() => setRecipe(null));
  }, [session?.recipeId, session?.guide, session?.cuisine]);

  const me = session?.people.find((person) => person.id === you?.id);
  const host = me?.role === 'host';
  const onStage = Boolean(me?.onStage);

  useEffect(() => {
    if (!session || session.status !== 'live' || !you) {
      setMedia(null);
      return undefined;
    }
    let live = true;
    const body = {
      personId: you.id,
      name: you.name,
      watch: !(camera && onStage),
      watchId: you.id,
    };
    studioApi.media(String(code), body).then((value) => {
      if (live) {
        setMedia(value);
        setVideoNote('');
      }
    }).catch((error) => {
      if (live) {
        setMedia(null);
        setVideoNote(error instanceof Error ? error.message : 'Live video is not available.');
      }
    });
    return () => {
      live = false;
    };
  }, [session?.status, session?.visibility, camera, onStage, you, code]);

  async function enter() {
    if (!you) return;
    const display = name.trim();
    if (!display || !adult || !conduct) {
      setMessage('Add a display name and confirm both lines.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const saved = await saveStudioYou(display);
      await kitchen.saveTrust({ adult: true, conduct: true });
      setYou(saved);
      const body = await studioApi.join(String(code), { personId: saved.id, name: saved.name, adult: true, conduct: true });
      setSession(body.session);
      setJoined(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not join.');
    } finally {
      setBusy(false);
    }
  }

  async function act(work: () => Promise<{ session: StudioSession }>) {
    setMessage('');
    try {
      const body = await work();
      setSession(body.session);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update the session.');
    }
  }

  async function send(kind: 'comment' | 'question') {
    if (!you) return;
    const text = kind === 'comment' ? comment : question;
    await act(() => (kind === 'comment' ? studioApi.comment(String(code), you, text) : studioApi.question(String(code), you, text)));
    if (kind === 'comment') setComment('');
    else setQuestion('');
  }

  async function shopMissing() {
    if (!recipe) return;
    const current = await kitchen.shop();
    const extras = recipe.ingredients
      .filter((item) => !have.some((name) => sameFood(name, item.name)))
      .filter((item) => !current.some((row) => sameFood(row.name, item.name)))
      .map((item) => {
        const base = recipe.servings || 1;
        const value = Number(item.amount);
        const shown = Number.isFinite(value) ? String(Math.round((value * (servings || base) / base) * 10) / 10) : item.amount;
        return { id: `${recipe.id}-${item.name}`, name: item.name, amount: `${shown} ${item.unit}`.trim(), done: false };
      });
    await kitchen.saveShop([...current, ...extras]);
    setMessage(extras.length ? 'Added the missing ingredients to your shopping list.' : 'Those ingredients are already on your list.');
  }

  const steps = recipe?.steps || [];
  const hostStep = Math.min(session?.step || 0, Math.max(steps.length - 1, 0));
  const myStep = Math.min(me?.pace || 0, Math.max(steps.length - 1, 0));
  const mineTimer = me?.timerEndsAt ? Math.max(0, Math.ceil((me.timerEndsAt - now) / 1000)) : 0;

  const stage = (
    <View style={{ flexGrow: wide ? 1.4 : 0, flexShrink: 0, gap: 12, width: '100%', minWidth: wide ? 280 : 0 }}>
      <Text style={{ color: session?.status === 'live' ? colors.orange : colors.textMuted, fontFamily: 'Figtree_700Bold' }}>
        {session?.status === 'live' ? 'LIVE' : session?.status === 'scheduled' ? 'UPCOMING' : 'ENDED'} · {session?.visibility}
      </Text>
      <Text style={{ color: colors.text, fontFamily: 'Fraunces_700Bold', fontSize: 28, lineHeight: 36 }}>{session?.title}</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
        {session?.hostName} · {session?.cuisine} · {session?.language}. {session?.here ? `${session.here} ${session.here === 1 ? 'person' : 'people'} here.` : 'Viewer count appears only while the session is live.'}
      </Text>
      {media ? <WebStage token={media.token} url={media.url} publish={camera && media.publish} /> : (
        <View style={{ minHeight: 180, borderRadius: 16, backgroundColor: '#14110F', padding: 16, justifyContent: 'flex-end' }}>
          <Text style={{ color: '#F6F1EA', fontFamily: 'Figtree_600SemiBold' }}>{videoNote || 'The video stage is quiet until the host is live.'}</Text>
        </View>
      )}
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
        {`${session?.stageCap === 2 ? 2 : 4} people can be on camera. Everyone else can join and watch. Your camera and microphone stay off until you turn them on. Recording is off.`}
      </Text>
      {session && session.status !== 'live' && session.status !== 'ended' ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Get ready</Text>
          <Text style={{ color: colors.text, lineHeight: 22 }}>Check the ingredients, then review the recipe before the host starts.</Text>
        </View>
      ) : null}
      {session?.status === 'ended' && recipe ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Fraunces_700Bold', fontSize: 24 }}>You cooked together</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{recipe.title}. The session is finished.</Text>
          <Button label="Save this recipe" variant="secondary" onPress={async () => {
            await kitchen.remember({ id: `${recipe.id}-${Date.now()}`, title: recipe.title, recipeId: recipe.id, when: 'Today' });
            setMessage('Saved on this device.');
          }} />
          <Button label="Cook together again" variant="secondary" onPress={() => router.push(`/studio/host?recipe=${recipe.id}`)} />
          <Button label="Share a finished dish · Not available yet" variant="secondary" disabled />
        </View>
      ) : null}
      {host && session && session.status !== 'live' && session.status !== 'ended' ? <DeviceCheck /> : null}
      {session?.startsAt && session.status === 'scheduled' ? <Button label="Add to calendar" variant="secondary" onPress={() => {
        const start = new Date(session.startsAt || '');
        const end = new Date(start.getTime() + (session.duration || 60) * 60000);
        const stamp = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
        Linking.openURL(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(session.title)}&dates=${stamp(start)}/${stamp(end)}`);
      }} /> : null}
      {joined && !host ? (leaving ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.text, lineHeight: 20 }}>Leave this cook? Your step and checklist stay saved if you rejoin.</Text>
          <Button label="Stay" variant="secondary" onPress={() => setLeaving(false)} />
          <Button label="Leave" variant="destructive" onPress={async () => { if (!you) return; await act(() => studioApi.leave(String(code), you)); router.back(); }} />
        </View>
      ) : <Button label="Leave" variant="secondary" onPress={() => setLeaving(true)} />) : null}
      {host && (session?.status === 'draft' || session?.status === 'scheduled') ? <Button label="Cancel session" variant="secondary" onPress={async () => { if (!you) return; await studioApi.cancel(String(code), you); router.back(); }} /> : null}
      {session ? <Button label="Copy invite link" variant="secondary" onPress={() => {
        const url = typeof window !== 'undefined' ? window.location.href : '';
        const note = session.visibility === 'invite'
          ? 'Link copied. A private room still needs an invitation to that person’s display name.'
          : 'Link copied.';
        if (url && typeof navigator !== 'undefined' && navigator.clipboard) {
          navigator.clipboard.writeText(url).then(() => setMessage(note)).catch(() => setMessage('Could not copy the link.'));
          return;
        }
        Share.share({ message: url ? `${session.title} ${url}` : session.title, url }).catch(() => setMessage('Could not open sharing.'));
      }} /> : null}
      {host && session?.status !== 'live' && session?.status !== 'ended' ? <Button label="Start live" onPress={() => you && act(() => studioApi.start(String(code), you))} /> : null}
      {host && session?.status === 'live' ? (ending ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.text, lineHeight: 20 }}>End the session for everyone?</Text>
          <Button label="Keep cooking" variant="secondary" onPress={() => setEnding(false)} />
          <Button label="End session" variant="destructive" onPress={() => you && act(() => studioApi.end(String(code), you)).then(() => setEnding(false))} />
        </View>
      ) : <Button label="End session" variant="destructive" onPress={() => setEnding(true)} />) : null}
      {onStage && session?.status === 'live' ? (
        <Button label={camera ? 'Turn camera and mic off' : 'Turn camera and mic on'} onPress={() => setCamera((value) => !value)} />
      ) : null}
      {me && !onStage && me.role !== 'host' && session?.status === 'live' ? (
        <Button
          label={me.role === 'cohost' || session.stageRequests.some((item) => item.personId === me.id && item.status === 'approved') ? 'Join the stage' : 'Ask to join on camera'}
          variant="secondary"
          onPress={() => you && act(() => (me.role === 'cohost' || session.stageRequests.some((item) => item.personId === me.id && item.status === 'approved') ? studioApi.joinStage(String(code), you) : studioApi.requestStage(String(code), you)))}
        />
      ) : null}
      {onStage && me?.role !== 'host' ? <Button label="Leave the stage" variant="secondary" onPress={() => { setCamera(false); if (you) act(() => studioApi.leaveStage(String(code), you)); }} /> : null}
    </View>
  );

  const side = (
    <View style={{ flexGrow: wide ? 1 : 0, flexShrink: 0, gap: 12, width: '100%', minWidth: wide ? 260 : 0, flexDirection: wide ? 'row' : 'column', alignItems: 'stretch' }}>
      {wide ? null : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['Chat', 'Recipe', 'People'] as const).map((item) => (
          <Pressable key={item} accessibilityRole="button" onPress={() => setPanel(item)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: panel === item ? colors.accentFill : colors.surface, borderColor: colors.line, borderWidth: 1 }}>
            <Text style={{ color: panel === item ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item}</Text>
          </Pressable>
        ))}
      </View>}
      <View style={{ flexGrow: wide ? 1 : 0, flexShrink: 0, gap: 12, width: '100%' }}>
      {(wide || panel === 'Chat') ? (
        <View style={{ gap: 8 }}>
          {(session?.questions || []).filter((item) => item.pinned).map((item) => (
            <Text key={item.id} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Pinned: {item.name}: {item.text}</Text>
          ))}
          {(session?.comments || []).filter((item) => !item.hidden).slice(-12).map((item) => (
            <View key={item.id} style={{ gap: 2 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular' }}>{item.name}: {item.text}</Text>
              {joined && you ? (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Pressable accessibilityRole="button" onPress={() => act(() => studioApi.react(String(code), you, item.id, '👍'))}><Text style={{ color: colors.accent }}>👍 {(item.reactions || []).filter((row) => row.emoji === '👍').length || ''}</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => act(() => studioApi.report(String(code), you, item.id, 'This comment is not about the cooking.'))}><Text style={{ color: colors.textMuted, fontSize: 12 }}>Report</Text></Pressable>
                </View>
              ) : null}
              {host ? (
                <Pressable accessibilityRole="button" onPress={() => you && act(() => studioApi.hide(String(code), you, item.id))}>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>Hide</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {(session?.questions || []).filter((item) => !item.hidden && !item.pinned).slice(-6).map((item) => (
            <View key={item.id} style={{ gap: 2 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>Question · {item.name}: {item.text}</Text>
              {host ? (
                <Pressable accessibilityRole="button" onPress={() => you && act(() => studioApi.pin(String(code), you, item.id))}>
                  <Text style={{ color: colors.accent, fontSize: 12 }}>Pin for everyone</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {joined ? (
            <>
              <TextInput value={comment} onChangeText={setComment} placeholder="Write a comment about the cooking" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
              <Button label="Send comment" variant="secondary" onPress={() => send('comment')} />
              <TextInput value={question} onChangeText={setQuestion} placeholder="Ask the chef" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
              <Button label="Ask the chef" variant="secondary" onPress={() => send('question')} />
            </>
          ) : <Text style={{ color: colors.textMuted }}>Join with a display name to comment.</Text>}
        </View>
      ) : null}
      {(wide || panel === 'People') ? (
        <View style={{ gap: 8 }}>
          {(session?.people || []).map((person) => (
            <View key={person.id} style={{ gap: 2 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{person.name} · {person.role}{person.onStage ? ' · on camera' : ''}</Text>
              {host && person.role !== 'host' ? (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Pressable accessibilityRole="button" onPress={() => you && act(() => studioApi.reviewStage(String(code), you, person.id, 'remove'))}><Text style={{ color: colors.textMuted }}>Remove from camera</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => you && act(() => studioApi.block(String(code), you, person.name))}><Text style={{ color: colors.error }}>Block</Text></Pressable>
                </View>
              ) : null}
            </View>
          ))}
          {(session?.stageRequests || []).filter((item) => item.status === 'pending').map((item) => (
            <View key={item.personId} style={{ gap: 4 }}>
              <Text style={{ color: colors.text }}>{item.name} asked to join on camera.</Text>
              {host ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button label="Approve" onPress={() => you && act(() => studioApi.reviewStage(String(code), you, item.personId, 'approve'))} />
                  <Button label="Decline" variant="secondary" onPress={() => you && act(() => studioApi.reviewStage(String(code), you, item.personId, 'decline'))} />
                </View>
              ) : null}
            </View>
          ))}
          {host ? (
            <>
              <TextInput value={invite} onChangeText={setInvite} placeholder="Names or @usernames" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
              <Button label="Invite co-host" variant="secondary" onPress={() => you && invite.trim() && act(() => studioApi.invite(String(code), you, invite.trim(), 'cohost'))} />
            </>
          ) : null}
          {joined && !host && session?.guestsCanInvite ? (
            <>
              <TextInput value={invite} onChangeText={setInvite} placeholder="Invite a guest by display name" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
              <Button label="Invite a guest" variant="secondary" onPress={() => you && invite.trim() && act(() => studioApi.invite(String(code), you, invite.trim(), 'viewer'))} />
            </>
          ) : null}
          {session && you && session.hostId !== you.id ? (
            <Button label={`Follow ${session.hostName}`} variant="secondary" onPress={async () => {
              if (!name.trim()) {
                setMessage('Save a display name before following.');
                return;
              }
              const saved = await saveStudioYou(name.trim());
              setYou(saved);
              await studioApi.follow(saved, session.hostName, true);
              setMessage(`You follow ${session.hostName}. This is saved for this server, not as a public follower count.`);
            }} />
          ) : null}
          {session?.status === 'scheduled' && you?.name ? (
            <Button label={session.youRsvp ? 'Cancel RSVP' : 'RSVP'} variant="secondary" onPress={() => act(() => studioApi.rsvp(String(code), you, !session.youRsvp, adult, conduct))} />
          ) : null}
          {session?.status === 'ended' ? <Text style={{ color: colors.textMuted }}>{session.attendance} people joined. Push reminders and replays are not available yet.</Text> : null}
        </View>
      ) : null}
      </View>
      {(wide || panel === 'Recipe') && recipe ? (
        <View style={{ flex: 1, gap: 8, minWidth: 240 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{recipe.title}</Text>
          <Text style={{ color: colors.textMuted }}>Step {hostStep + 1} of {steps.length} for the host. {joined ? `You are on step ${myStep + 1}.` : ''}</Text>
          <Text style={{ color: colors.text, lineHeight: 20 }}>
            {joined ? (myStep === hostStep ? 'You are on the same step as the host.' : myStep < hostStep ? `The host is ${hostStep - myStep} ${hostStep - myStep === 1 ? 'step' : 'steps'} ahead.` : `You are ${myStep - hostStep} ${myStep - hostStep === 1 ? 'step' : 'steps'} ahead of the host.`) : 'Join to keep your own step.'}
          </Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Host step</Text>
          <Text style={{ color: colors.text, lineHeight: 22, fontSize: 18 }}>{steps[hostStep]}</Text>
          {joined && !host ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button label="Follow at my own pace" variant={me?.followHost ? 'secondary' : 'primary'} onPress={() => you && act(() => studioApi.followHost(String(code), you, false))} />
              <Button label="Follow the host" variant={me?.followHost ? 'primary' : 'secondary'} onPress={() => you && act(() => studioApi.followHost(String(code), you, true))} />
            </View>
          ) : null}
          {joined ? (
            <>
              {myStep !== hostStep ? (
                <>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Your step</Text>
                  <Text style={{ color: colors.text, lineHeight: 22, fontSize: 18 }}>{steps[myStep]}</Text>
                </>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button label="My previous" variant="secondary" onPress={() => you && act(() => studioApi.pace(String(code), you, Math.max(0, myStep - 1)))} /></View>
                <View style={{ flex: 1 }}><Button label="My next" onPress={() => you && act(() => studioApi.pace(String(code), you, Math.min(steps.length - 1, myStep + 1)))} /></View>
              </View>
              {myStep !== hostStep ? <Button label="Jump to the host's step" variant="secondary" onPress={() => you && act(() => studioApi.pace(String(code), you, hostStep))} /> : null}
              {host ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}><Button label="Host previous" variant="secondary" onPress={() => you && act(() => studioApi.step(String(code), you, Math.max(0, hostStep - 1)))} /></View>
                  <View style={{ flex: 1 }}><Button label="Host next" onPress={() => you && act(() => studioApi.step(String(code), you, Math.min(steps.length - 1, hostStep + 1)))} /></View>
                </View>
              ) : null}
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Your timers</Text>
              <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Personal timers stay when the host changes steps.</Text>
              {(me?.timers || []).map((item) => {
                const left = Math.max(0, Math.ceil((item.endsAt - now) / 1000));
                return (
                  <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: colors.text, flex: 1 }}>{left ? `${item.label} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${item.label} finished`}</Text>
                    <Button label="Clear" variant="secondary" onPress={() => you && act(() => studioApi.timer(String(code), you, 0, item.id))} />
                  </View>
                );
              })}
              {!me?.timers?.length && mineTimer ? <Text style={{ color: colors.text }}>{`Your timer ${Math.floor(mineTimer / 60)}:${String(mineTimer % 60).padStart(2, '0')}`}</Text> : null}
              <TextInput value={timerLabel} onChangeText={setTimerLabel} placeholder="Timer name, such as Rice" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button label="5 min" variant="secondary" onPress={() => you && act(() => studioApi.timer(String(code), you, 5, timerLabel || 'Timer'))} /></View>
                <View style={{ flex: 1 }}><Button label="10 min" variant="secondary" onPress={() => you && act(() => studioApi.timer(String(code), you, 10, timerLabel || 'Timer'))} /></View>
                <View style={{ flex: 1 }}><Button label="15 min" variant="secondary" onPress={() => you && act(() => studioApi.timer(String(code), you, 15, timerLabel || 'Timer'))} /></View>
              </View>
            </>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={{ flex: 1 }}><Button label="Fewer" variant="secondary" onPress={() => setServings((value) => Math.max(1, (value || recipe.servings || 1) - 1))} /></View>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{servings || recipe.servings} servings</Text>
            <View style={{ flex: 1 }}><Button label="More" variant="secondary" onPress={() => setServings((value) => (value || recipe.servings || 1) + 1)} /></View>
          </View>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Ingredients</Text>
          {recipe.ingredients.map((item) => {
            const owned = have.some((food) => sameFood(food, item.name));
            const ready = (me?.checked || []).includes(item.name);
            const base = recipe.servings || 1;
            const value = Number(item.amount);
            const shown = Number.isFinite(value) ? String(Math.round((value * (servings || base) / base) * 10) / 10) : item.amount;
            const line = `${ready ? 'Ready' : owned ? 'In My Kitchen' : 'Not in My Kitchen'} · ${shown} ${item.unit} ${item.name}`;
            return joined && you ? (
              <Pressable key={item.name} accessibilityRole="checkbox" accessibilityState={{ checked: ready }} onPress={() => act(() => studioApi.checkIngredient(String(code), you, item.name))}>
                <Text style={{ color: ready ? colors.accent : colors.text, lineHeight: 22 }}>{line}</Text>
              </Pressable>
            ) : <Text key={item.name} style={{ color: colors.text }}>{line}</Text>;
          })}
          <Button label="Add missing items to shopping" variant="secondary" onPress={shopMissing} />
          <Button label="Open the recipe" variant="secondary" onPress={() => router.push(`/home/recipe/${recipe.id}`)} />
          <TextInput value={ask} onChangeText={setAsk} placeholder="Ask ChefBuddy about this step" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
          <Button label="Ask ChefBuddy" variant="secondary" onPress={async () => {
            if (!ask.trim()) return;
            try {
              const body = await chefApi.assistant([{ role: 'user', content: `I am cooking ${recipe.title}. Current step: ${steps[joined ? myStep : hostStep] || 'the start'}. ${ask.trim()}` }]);
              setReply(body.reply);
              setAsk('');
            } catch {
              setMessage('Could not reach the cooking assistant.');
            }
          }} />
          {reply ? (
            <View style={{ gap: 4 }}>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>ChefBuddy, separate from the host</Text>
              <Text style={{ color: colors.text, lineHeight: 20 }}>{reply}</Text>
            </View>
          ) : null}
          {session?.status === 'ended' && you ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.text }}>{session.ratingCount ? `${session.ratingAverage} from ${session.ratingCount} ${session.ratingCount === 1 ? 'rating' : 'ratings'}` : 'No ratings yet.'}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <View key={star} style={{ flex: 1 }}><Button label={String(star)} variant={session.yourStars === star ? 'primary' : 'secondary'} onPress={() => act(() => studioApi.rate(String(code), you, star, 'The cooking session'))} /></View>
                ))}
              </View>
              {(session.related || []).map((item) => (
                <Button key={item.code} label={item.title} variant="secondary" onPress={() => router.push(`/studio/${item.code}`)} />
              ))}
            </View>
          ) : null}
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>My Kitchen changes only after you confirm what you used on the recipe. Opening this session does not deduct anything.</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 20, paddingBottom: 120, gap: 16, maxWidth: 1100, alignSelf: 'center', width: '100%' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Back</Text></Pressable>
      {!session ? <Text style={{ color: colors.textMuted }}>{message || 'Loading the session.'}</Text> : (
        <>
          {!joined ? (
            <View style={{ gap: 8, backgroundColor: colors.surface, borderRadius: 16, padding: 14 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Watch without an account, or join to comment.</Text>
              <TextInput value={name} onChangeText={setName} placeholder="Display name" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
              <Check on={adult} label="I am 18 or older" onPress={() => setAdult((value) => !value)} colors={colors} />
              <Check on={conduct} label="I will keep this about cooking" onPress={() => setConduct((value) => !value)} colors={colors} />
              <Button label="Join to comment" loading={busy} disabled={!adult || !conduct} onPress={enter} />
            </View>
          ) : null}
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20, alignItems: 'stretch', width: '100%' }}>
            {stage}
            {side}
          </View>
          {message ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
        </>
      )}
    </ScrollView>
  );
}

function Check({ on, label, onPress, colors }: { on: boolean; label: string; onPress: () => void; colors: { text: string; background: string } }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: colors.text, backgroundColor: on ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Text style={{ color: colors.background }}>✓</Text> : null}
      </View>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>{label}</Text>
    </Pressable>
  );
}
