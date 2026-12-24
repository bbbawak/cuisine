import { useLocalSearchParams, useRouter } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import React, { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { Rise } from '@/kit/Motion';
import { Glass } from '@/kit/Glass';
import { Button } from '@/kit/Button';
import { DeviceCheck } from '@/features/studio/DeviceCheck';
import { LiveVoiceCoach } from '@/features/voice/LiveVoiceCoach';
import { StageState } from '@/features/studio/stageTypes';
import { WebStage } from '@/features/studio/WebStage';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { sameFood } from '@/lib/pantry';
import { StudioSession, StudioYou, saveStudioYou, studioApi, studioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';

function roomAccess(visibility?: string) {
  if (visibility === 'invite') return 'Invite only';
  if (visibility === 'followers') return 'Private';
  if (visibility === 'public') return 'Public';
  return '';
}

function roomLink(code: string) {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/studio/${code}`;
}

function copyText(value: string) {
  if (typeof document === 'undefined') return false;
  const area = document.createElement('textarea');
  area.value = value;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.left = '0';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.focus();
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(area);
  return copied;
}

export default function StudioScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const [you, setYou] = useState<StudioYou | null>(null);
  const [session, setSession] = useState<StudioSession | null>(null);const sessionStatus=React.useRef(session?.status);sessionStatus.current=session?.status;
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [joined, setJoined] = useState(false);
  const [name, setName] = useState('');
  const [adult, setAdult] = useState(false);
  const [conduct, setConduct] = useState(false);
  const [draft, setDraft] = useState('');
  const [asQuestion, setAsQuestion] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'viewer' | 'cohost'>('viewer');
  const [panel, setPanel] = useState<'none' | 'chat' | 'people' | 'recipe' | 'invite' | 'share' | 'more'>('none');
  const [coachOpen,setCoachOpen]=useState(false);const [coachActive,setCoachActive]=useState(false);const coachRef=React.useRef(false);const stageRef=React.useRef<StageState>({status:'connecting',mic:false,camera:false});
  const [mic, setMic] = useState(false);
  const [camera, setCamera] = useState(false);
  const [media, setMedia] = useState<{ token: string; url: string; publish: boolean } | null>(null);
  const [videoNote, setVideoNote] = useState('');const [stageState,setStageState]=useState<StageState>({status:'connecting',mic:false,camera:false});const [mediaAttempt,setMediaAttempt]=useState(0);const stageChanged=React.useCallback((state:StageState)=>{setStageState(state);stageRef.current=state;if(state.message){setMic(state.mic);setCamera(state.camera);}},[]);
  const privateVoiceChanged=React.useCallback((active:boolean)=>{const wasActive=coachRef.current;coachRef.current=active;setCoachActive(active);if(wasActive&&!active){setMedia(null);if(sessionStatus.current==='live'){setVideoNote('Reconnecting to the room with camera and microphone off…');setMediaAttempt(value=>value+1);}else setVideoNote('');}},[]);
  const beforePrivateVoice=React.useCallback(async()=>{setMic(false);setCamera(false);const start=Date.now();while(stageRef.current.mic||stageRef.current.camera){if(Date.now()-start>3000)throw Error('Room devices could not be paused. Turn them off before starting private voice.');await new Promise(resolve=>setTimeout(resolve,100));}},[]);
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
    if (session && guide?.steps?.length) {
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
      watch: !onStage,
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
  }, [session?.status, session?.visibility, onStage, you, code,mediaAttempt]);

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

  async function sendDraft() {
    if (!you || !draft.trim()) return;
    const text = draft.trim();
    const asking = asQuestion;
    try {
      const body = asking
        ? await studioApi.question(String(code), you, text)
        : await studioApi.comment(String(code), you, text);
      setSession(body.session);
      setDraft('');
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send that.');
    }
  }

  function toggle(next: typeof panel) {
    setPanel((current) => (current === next ? 'none' : next));
  }

  async function sendInvite() {
    if (!you || !inviteName.trim()) {
      setMessage('Add the display name to invite.');
      return;
    }
    const role = host && inviteRole === 'cohost' ? 'cohost' : 'viewer';
    const invited = inviteName.trim();
    try {
      const body = await studioApi.invite(String(code), you, invited, role);
      setSession(body.session);
      setInviteName('');
      setMessage(role === 'cohost'
        ? `Co-host invite sent to ${invited}. They accept it in the room.`
        : `Invite sent to ${invited}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send the invite.');
    }
  }

  function cookAlong() {
    setPanel('recipe');
    if (you && joined && !host) act(() => studioApi.followHost(String(code), you, false));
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

  function copyRoom() {
    const url = roomLink(String(code));
    if (!url) {
      setMessage('Open this room in the browser to copy the link.');
      return;
    }
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    const finish = (copied: boolean) => setMessage(copied ? 'Link copied.' : 'Select the link above.');
    if (clipboard?.writeText) {
      clipboard.writeText(url).then(() => finish(true)).catch(() => finish(copyText(url)));
      return;
    }
    finish(copyText(url));
  }

  function shareRoom() {
    if (!session) return;
    const url = roomLink(String(code));
    const text = `${session.title}. Cook with me.`;
    const nav = typeof navigator !== 'undefined' ? navigator as Navigator & { share?: (data: { title?: string; text?: string; url?: string }) => Promise<void> } : undefined;
    if (url && nav?.share) {
      nav.share({ title: session.title, text, url }).catch(() => undefined);
      return;
    }
    Share.share({ message: url ? `${text} ${url}` : session.title, url }).catch(() => {
      if (url && copyText(url)) setMessage('Link copied.');
      else setMessage(url || 'Open this room in the browser to share it.');
    });
  }

  const steps = recipe?.steps || [];
  const hostStep = Math.min(session?.step || 0, Math.max(steps.length - 1, 0));
  const myStep = Math.min(me?.pace || 0, Math.max(steps.length - 1, 0));
  const mineTimer = me?.timerEndsAt ? Math.max(0, Math.ceil((me.timerEndsAt - now) / 1000)) : 0;
  const canInvite = Boolean(host || (joined && session?.visibility === 'invite' && session?.guestsCanInvite));
  const cohostOffer = (session?.invites || []).find((item) => item.status === 'invited' && item.role === 'cohost' && Boolean(item.personId && item.personId === you?.id));
  const watching = session?.here || session?.people.length || 0;

  const stage = (
    <View style={{ flexGrow: wide ? 1.4 : 0, flexShrink: 0, gap: 12, width: '100%', minWidth: wide ? 280 : 0 }}>
      <Rise key={`${session?.status}:${watching}`}>
        <Glass tone="strong" kind="frosted" radius={22} style={{alignSelf:'flex-start',paddingHorizontal:13,paddingVertical:9,flexDirection:'row',gap:8,alignItems:'center'}}>
          <View accessible={false} style={{width:9,height:9,borderRadius:6,backgroundColor:session?.status==='live'?colors.success:colors.textMuted}}/>
          <Text accessibilityLiveRegion="polite" style={{ color: session?.status === 'live' ? colors.success : colors.textMuted, fontFamily: 'Figtree_700Bold' }}>
            {session?.status === 'live' ? `LIVE · ${roomAccess(session?.visibility)} · ${watching} watching` : `${session?.status === 'scheduled' ? 'UPCOMING' : 'ENDED'} · ${roomAccess(session?.visibility)}`}
          </Text>
        </Glass>
      </Rise>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 34, lineHeight: 42 }}>{session?.title}</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
        {[session?.hostName, session?.cuisine, session?.language].filter((part) => part && String(part).trim()).join(' · ')}
      </Text>
      {media&&!coachActive ? <WebStage token={media.token} url={media.url} mic={mic && media.publish} camera={camera && media.publish} onStateChange={stageChanged} /> : (
        <View style={{ minHeight: 180, borderRadius: 16, backgroundColor: '#14110F', padding: 16, justifyContent: 'flex-end' }}>
          <Text style={{ color: '#F6F1EA', fontFamily: 'Figtree_600SemiBold' }}>{coachActive?'Private voice coach active · Room audio and camera paused':videoNote || 'The video stage is quiet until the host is live.'}</Text>
        </View>
      )}
      {session?.mediaWarning?<Text accessibilityRole="alert" style={{color:colors.error}}>{session.mediaWarning}</Text>:null}
      {media&&['error','disconnected'].includes(stageState.status)?<Button label="Reconnect live media" variant="secondary" onPress={()=>setMediaAttempt(value=>value+1)}/>:null}
      <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>
        {session?.status === 'live'
          ? (coachActive?'Private voice coach · Room media paused':stageState.status!=='connected'?'Live media · '+stageState.status:stageState.mic && stageState.camera ? 'Microphone and camera on' : stageState.mic ? 'Microphone on · camera off' : stageState.camera ? 'Camera on · microphone off' : 'Listening · mic and camera off')
          : 'Recording is off.'}
      </Text>
      {cohostOffer && you ? (
        <View style={{ gap: 8, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{session?.hostName} invited you to co-host.</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Accept to help run the room. You can keep watching until you do.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button label="Accept" onPress={() => act(() => studioApi.accept(String(code), { personId: you.id, name: you.name, adult: true, conduct: true }))} /></View>
            <View style={{ flex: 1 }}><Button label="Decline" variant="secondary" onPress={() => act(() => studioApi.decline(String(code), { personId: you.id, name: you.name, adult: true, conduct: true }))} /></View>
          </View>
        </View>
      ) : null}
      {session?.status === 'live' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Tool label={mic ? 'Mic on' : 'Mic'} on={mic} colors={colors} onPress={() => coachActive?setMessage('End private voice before broadcasting to the room.'):(onStage ? setMic((value) => !value) : (setMessage('Ask to join the camera from More. Your microphone stays off while you listen.'), setPanel('more')))} />
          <Tool label={camera ? 'Camera on' : 'Camera'} on={camera} colors={colors} onPress={() => coachActive?setMessage('End private voice before broadcasting to the room.'):(onStage ? setCamera((value) => !value) : (setMessage('Ask to join the camera from More. Your camera stays off while you listen.'), setPanel('more')))} />
          <Tool label="Voice coach" on={coachOpen} colors={colors} onPress={()=>{setPanel('recipe');setCoachOpen(value=>!value);}}/>
          <Tool label="Chat" on={panel === 'chat'} colors={colors} onPress={() => toggle('chat')} />
          <Tool label="People" on={panel === 'people'} colors={colors} onPress={() => toggle('people')} />
          <Tool label="Recipe" on={panel === 'recipe'} colors={colors} onPress={() => toggle('recipe')} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Tool label="Chat" on={panel === 'chat'} colors={colors} onPress={() => toggle('chat')} />
          <Tool label="People" on={panel === 'people'} colors={colors} onPress={() => toggle('people')} />
          <Tool label="Recipe" on={panel === 'recipe'} colors={colors} onPress={() => toggle('recipe')} />
        </View>
      )}
      {recipe && session?.status !== 'ended' ? <Button label="Cook along" onPress={cookAlong} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {canInvite ? <Tool label="Invite" on={panel === 'invite'} colors={colors} onPress={() => toggle('invite')} /> : null}
        <Tool label="Share" on={panel === 'share'} colors={colors} onPress={() => toggle('share')} />
        <Tool label="More" on={panel === 'more'} colors={colors} onPress={() => toggle('more')} />
      </View>
    </View>
  );

  const side = panel === 'none' ? null : (
    <View style={{ flexGrow: wide ? 1 : 0, flexShrink: 0, gap: 12, width: '100%', minWidth: wide ? 280 : 0, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 20, padding: 16 }}>
      {panel === 'chat' ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Chat</Text>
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
            <View key={item.id} style={{ gap: 2, backgroundColor: colors.accentSoft, borderRadius: 12, padding: 10 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Question · {item.name}: {item.text}</Text>
              {host ? (
                <Pressable accessibilityRole="button" onPress={() => you && act(() => studioApi.pin(String(code), you, item.id))}>
                  <Text style={{ color: colors.accent, fontSize: 12 }}>Pin for everyone</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {!joined ? <Text style={{ color: colors.textMuted }}>Join with a display name to comment.</Text> : null}
        </View>
      ) : null}
      {panel === 'people' ? (
        <View style={{ gap: 8 }}>
          {(session?.people || []).map((person) => (
            <View key={person.id} style={{ gap: 2 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{person.name} · {person.role === 'host' ? 'Host' : person.role === 'cohost' ? 'Co-host' : person.onStage ? 'On camera' : 'Watching'}</Text>
              {host && person.role !== 'host' ? (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Pressable accessibilityRole="button" onPress={() => you && act(() => studioApi.reviewStage(String(code), you, person.id, 'remove'))}><Text style={{ color: colors.textMuted }}>Remove from camera</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => you && act(() => studioApi.block(String(code), you, person.name, person.id))}><Text style={{ color: colors.error }}>Block</Text></Pressable>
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
          {(session?.invites || []).filter((item) => item.status === 'invited').map((item) => (
            <Text key={`${item.role}-${item.name}`} style={{ color: colors.textMuted }}>{item.name} · invited as {item.role === 'cohost' ? 'co-host' : 'participant'}</Text>
          ))}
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
      {panel === 'recipe' && !recipe ? <Text style={{ color: colors.textMuted }}>The recipe for this room is still loading.</Text> : null}
      {panel === 'recipe' && recipe ? (
        <View style={{ flex: 1, gap: 8, minWidth: 240 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{recipe.title}</Text>
          <Text style={{ color: colors.textMuted }}>Step {hostStep + 1} of {steps.length} for the host. {joined ? `You are on step ${myStep + 1}.` : ''}</Text>
          <Text style={{ color: colors.text, lineHeight: 20 }}>
            {joined ? (myStep === hostStep ? 'You are on the same step as the host.' : myStep < hostStep ? `The host is ${hostStep - myStep} ${hostStep - myStep === 1 ? 'step' : 'steps'} ahead.` : `You are ${myStep - hostStep} ${myStep - hostStep === 1 ? 'step' : 'steps'} ahead of the host.`) : 'Join to keep your own step.'}
          </Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Host step</Text>
          <Rise key={hostStep}><View style={{backgroundColor:colors.surface,borderColor:colors.line,borderWidth:1,borderRadius:24,padding:18}}><Text accessibilityLiveRegion="polite" style={{ color: colors.text, lineHeight: 26, fontSize: 18 }}>{steps[hostStep]}</Text></View></Rise>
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
              <Pressable key={item.name} accessibilityRole="checkbox" aria-checked={ready} accessibilityState={{ checked: ready }} onPress={() => act(() => studioApi.checkIngredient(String(code), you, item.name))}>
                <Text style={{ color: ready ? colors.accent : colors.text, lineHeight: 22 }}>{line}</Text>
              </Pressable>
            ) : <Text key={item.name} style={{ color: colors.text }}>{line}</Text>;
          })}
          <Button label="Add missing items to shopping" variant="secondary" onPress={shopMissing} />
          <Button label="Open the recipe" variant="secondary" onPress={() => router.push(`/home/recipe/${recipe.id}`)} />
          {coachOpen&&session?.status==='live'?<LiveVoiceCoach context={{roomCode:String(code),recipeId:recipe?.id,step:joined?myStep:hostStep}} beforeStart={beforePrivateVoice} onActiveChange={privateVoiceChanged}/>:null}
          <TextInput value={ask} onChangeText={setAsk} placeholder="Ask Cuisine Chef about this step" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
          <Button label="Ask Cuisine Chef" variant="secondary" onPress={async () => {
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
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Cuisine Chef, separate from the host</Text>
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
      {panel === 'invite' && session ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Invite someone</Text>
          <TextInput value={inviteName} onChangeText={setInviteName} placeholder="Name or @username" placeholderTextColor={colors.textMuted} accessibilityLabel="Who would you like to invite" style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
          {host ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Tool label="Participant" on={inviteRole === 'viewer'} colors={colors} onPress={() => setInviteRole('viewer')} />
              <Tool label="Co-host" on={inviteRole === 'cohost'} colors={colors} onPress={() => setInviteRole('cohost')} />
            </View>
          ) : <Text style={{ color: colors.textMuted, lineHeight: 20 }}>You can invite a participant. Only the host can invite a co-host.</Text>}
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{inviteRole === 'cohost' && host ? 'A co-host helps run the room after they accept. Cooking along stays separate.' : 'They can watch, chat, and cook along. This does not make them a co-host.'}</Text>
          <Button label="Send invite" onPress={sendInvite} />
          {(session.invites || []).filter((item) => item.status === 'invited').map((item) => (
            <Text key={`wait-${item.role}-${item.name}`} style={{ color: colors.textMuted }}>{item.name} · {item.role === 'cohost' ? 'co-host invite waiting' : 'invited to join'}</Text>
          ))}
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Room access · {roomAccess(session.visibility)}</Text>
          {host && session.status !== 'live' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Tool label="Invite only" on={session.visibility === 'invite'} colors={colors} onPress={() => you && act(() => studioApi.update(String(code), { personId: you.id, name: you.name, visibility: 'invite' }))} />
              <Tool label="Private" on={session.visibility === 'followers'} colors={colors} onPress={() => you && act(() => studioApi.update(String(code), { personId: you.id, name: you.name, visibility: 'followers' }))} />
              <Tool label="Public" on={session.visibility === 'public'} colors={colors} onPress={() => you && act(() => studioApi.update(String(code), { personId: you.id, name: you.name, visibility: 'public' }))} />
            </View>
          ) : (
            <Text style={{ color: colors.textMuted, lineHeight: 20 }}>
              {session.visibility === 'invite' ? 'Invite only. The link does not let someone in. They need an invite by name.' : session.visibility === 'followers' ? 'Private. People who follow you can open this room.' : 'Public. Anyone can open this room.'}
              {host && session.status === 'live' ? ' Room access stays as it is until this cook ends.' : ''}
            </Text>
          )}
        </View>
      ) : null}
      {panel === 'share' ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Share</Text>
          <Text selectable style={{ color: colors.text, lineHeight: 20 }}>{roomLink(String(code))}</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{session?.visibility === 'invite' ? 'The link does not admit anyone. Invite them by name first.' : session?.visibility === 'followers' ? 'People who follow you can open this link.' : 'Anyone with this link can open the room.'}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button label="Copy link" variant="secondary" onPress={copyRoom} /></View>
            <View style={{ flex: 1 }}><Button label="Share" variant="secondary" onPress={shareRoom} /></View>
          </View>
        </View>
      ) : null}
      {panel === 'more' && session ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>More</Text>
          {host && session.status !== 'live' && session.status !== 'ended' ? <DeviceCheck /> : null}
          {host && session.status !== 'live' && session.status !== 'ended' ? <Button label="Start live" onPress={() => you && act(() => studioApi.start(String(code), you))} /> : null}
          {session.startsAt && session.status === 'scheduled' ? <Button label="Add to calendar" variant="secondary" onPress={() => {
            const start = new Date(session.startsAt || '');
            const end = new Date(start.getTime() + (session.duration || 60) * 60000);
            const stamp = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
            Linking.openURL(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(session.title)}&dates=${stamp(start)}/${stamp(end)}`);
          }} /> : null}
          {me && !onStage && me.role !== 'host' && session.status === 'live' ? (
            <Button
              label={me.role === 'cohost' || session.stageRequests.some((item) => item.personId === me.id && item.status === 'approved') ? 'Join the camera' : 'Ask to join the camera'}
              variant="secondary"
              onPress={() => you && act(() => (me.role === 'cohost' || session.stageRequests.some((item) => item.personId === me.id && item.status === 'approved') ? studioApi.joinStage(String(code), you) : studioApi.requestStage(String(code), you)))}
            />
          ) : null}
          {onStage && me?.role !== 'host' ? <Button label="Leave the camera" variant="secondary" onPress={() => { setMic(false); setCamera(false); if (you) act(() => studioApi.leaveStage(String(code), you)); }} /> : null}
          {joined && !host ? (leaving ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.text, lineHeight: 20 }}>Leave this cook? Your step and checklist stay saved if you rejoin.</Text>
              <Button label="Stay" variant="secondary" onPress={() => setLeaving(false)} />
              <Button label="Leave room" variant="destructive" onPress={async () => { if (!you) return; await act(() => studioApi.leave(String(code), you)); router.back(); }} />
            </View>
          ) : <Button label="Leave room" variant="secondary" onPress={() => setLeaving(true)} />) : null}
          {host && (session.status === 'draft' || session.status === 'scheduled') ? <Button label="Cancel session" variant="secondary" onPress={async () => { if (!you) return; await studioApi.cancel(String(code), you); router.back(); }} /> : null}
          {host && session.status === 'live' ? (ending ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.text, lineHeight: 20 }}>End the session for everyone?</Text>
              <Button label="Keep cooking" variant="secondary" onPress={() => setEnding(false)} />
              <Button label="End session" variant="destructive" onPress={() => you && act(() => studioApi.end(String(code), you)).then(() => setEnding(false))} />
            </View>
          ) : <Button label="End session" variant="destructive" onPress={() => setEnding(true)} />) : null}
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Recording is off.</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 20, paddingBottom: 120, gap: 16, maxWidth: 1100, alignSelf: 'center', width: '100%' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/challenges'))}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Back</Text></Pressable>
      {!session ? (message ? (
        <View style={{ gap: 12, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 24, padding: 22, alignItems: 'center' }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22, textAlign: 'center' }}>This room isn't available</Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22, textAlign: 'center' }}>{message} Check the code {String(code).toUpperCase()} with the host, or start your own room.</Text>
          <View style={{ width: '100%', gap: 10 }}>
            <Button label="Host a room" onPress={() => router.replace('/studio/host')} />
            <Button label="See open rooms" variant="secondary" onPress={() => router.replace('/challenges/feed?lane=live')} />
          </View>
        </View>
      ) : <Text style={{ color: colors.textMuted }}>Opening the room…</Text>      ) : session.status === 'ended' ? (
        <View style={{ gap: 14, width: '100%', maxWidth: 520 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold' }}>Finished</Text>
          <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 32, lineHeight: 38 }}>{session.title}</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{[session.hostName, session.cuisine, session.language].filter((part) => part && String(part).trim()).join(' · ')}</Text>
          {recipe ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 18 }}>{recipe.title}</Text> : null}
          {recipe ? (
            <View style={{ gap: 8 }}>
              <Button label="Save this recipe" variant="secondary" onPress={async () => {
                await kitchen.remember({ id: `${recipe.id}-${Date.now()}`, title: recipe.title, recipeId: recipe.id, when: 'Today' });
                const saved = await kitchen.saved();
                if (!saved.includes(recipe.id)) await kitchen.saveSaved([...saved, recipe.id]);
                setMessage('Saved to your recipes.');
              }} />
              <Button label="Cook together again" variant="secondary" onPress={() => router.push(`/studio/host?recipe=${recipe.id}`)} />
              {recipe.id !== 'library' ? <Button label="Share your finished dish" variant="secondary" onPress={() => router.push(`/challenges/feed?compose=post&recipe=${recipe.id}`)} /> : null}
            </View>
          ) : null}
          <View style={{ gap: 8 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Send this to friends</Text>
            <Text selectable style={{ color: colors.text, lineHeight: 20 }}>{roomLink(String(code))}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button label="Copy link" variant="secondary" onPress={copyRoom} /></View>
              <View style={{ flex: 1 }}><Button label="Share with friends" variant="secondary" onPress={shareRoom} /></View>
            </View>
          </View>
          {session.attendance > 0 ? <Text style={{ color: colors.textMuted }}>{session.attendance} {session.attendance === 1 ? 'person' : 'people'} joined.</Text> : null}
          {(session.comments || []).filter((item) => !item.hidden).slice(-6).map((item) => (
            <Text key={item.id} style={{ color: colors.text, lineHeight: 20 }}>{item.name}: {item.text}</Text>
          ))}
          {you ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.text }}>{session.ratingCount ? `${session.ratingAverage} from ${session.ratingCount} ${session.ratingCount === 1 ? 'rating' : 'ratings'}` : 'No ratings yet.'}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <View key={star} style={{ flex: 1 }}><Button label={String(star)} variant={session.yourStars === star ? 'primary' : 'secondary'} onPress={() => act(() => studioApi.rate(String(code), you, star, 'The cooking session'))} /></View>
                ))}
              </View>
            </View>
          ) : null}
          {message ? <Text selectable style={{ color: message.startsWith('Select') || message === 'Link copied.' || message === 'Saved to your recipes.' ? colors.text : colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
        </View>
      ) : (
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
          {joined ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={asQuestion ? 'Sending a question' : 'Sending a comment'} accessibilityState={{ selected: asQuestion }} onPress={() => setAsQuestion((value) => !value)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16, backgroundColor: asQuestion ? colors.accentFill : colors.surface, borderWidth: 1, borderColor: colors.line }}>
                <Text style={{ color: asQuestion ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{asQuestion ? 'Question' : 'Comment'}</Text>
              </Pressable>
              <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={sendDraft} placeholder={`Comment or ask ${session.hostName}…`} placeholderTextColor={colors.textMuted} accessibilityLabel={`Comment or ask ${session.hostName}`} style={{ flex: 1, minHeight: 44, color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 8 }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={sendDraft} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
                <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Send</Text>
              </Pressable>
            </View>
          ) : null}
          {message ? <Text selectable style={{ color: plainNote(message) ? colors.text : colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
        </>
      )}
    </ScrollView>
  );
}

function plainNote(value: string) {
  return value === 'Link copied.'
    || value.startsWith('Select')
    || value.startsWith('Invite sent')
    || value.startsWith('Co-host invite')
    || value.startsWith('Saved')
    || value.startsWith('Added')
    || value.startsWith('Those ingredients')
    || value.startsWith('You follow')
    || value.startsWith('Ask to join');
}

function Tool({ label, on, onPress, colors }: { label: string; on: boolean; onPress: () => void; colors: { text: string; onAccent: string; accentFill: string; surface: string; line: string } }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accentFill : colors.surface, borderColor: colors.line, borderWidth: 1 }}>
      <Text style={{ color: on ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{label}</Text>
    </Pressable>
  );
}

function Check({ on, label, onPress, colors }: { on: boolean; label: string; onPress: () => void; colors: { text: string; background: string } }) {
  return (
    <Pressable accessibilityRole="checkbox" aria-checked={on} accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: colors.text, backgroundColor: on ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Text style={{ color: colors.background }}>✓</Text> : null}
      </View>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>{label}</Text>
    </Pressable>
  );
}
