'use client';
import { errorMessage,type TextValue,message as uiMessage,failureText } from '@tabtalk/i18n';

import { useText } from '../ui/text';

import { useTranslations } from 'use-intl';
import { useAppearance } from '../settings/appearance';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AlertDialog } from '@tabtalk/ui/dialog';
import { Toaster, toast } from '@tabtalk/ui/toast';
import { ImageEditor, preloadImageEditor } from '../media/image-editor-lazy';
import { useTabtalk, type TabtalkProps } from './use-tabtalk';
import { PersonCard } from '../account/person-card';
import { PaymentSheet, usePaymentSession } from '../wallet/payment-sheet';
import { teamDefaultAvatars, TeamPortraits } from '../account/default-avatar';
import { SocialSession, captureSocialUi, setSocialUi } from '../annotations/social-state';
import { Chat } from '../chat/chat';
import { InviteSheet, RoomPersonSheet } from '../rooms/danmaku-view';
import { DanmakuSheet } from '../rooms/danmaku-sheet';
import { openRoom } from '../rooms/rooms';
import { Onboarding, onboardingBack, onboardingScreens } from '../account/onboarding';
const Panels = lazy(() => import('./panels').then(module => ({ default: module.Panels })));
const SiteSheets = lazy(() => import('../settings/site-sheets').then(module => ({ default: module.SiteSheets })));
import { JoinSheet, TeamStart } from '../teams/team-start';
import { ConnectionEmpty } from '../feedback/connection-empty';
import { siteForUrl, SiteDirectoryContext } from '../settings/site-catalog';
import { FirstRunTour } from './first-run-tour';
import type { OnboardingFlow, Working } from './panel-props';
import s from './tabtalk.module.css';

export function TabtalkApp(props: TabtalkProps) {
  const [working, setWorking] = useState<Working>(false);
  const [flow, setFlow] = useState<OnboardingFlow>('create');
  const accountId = props.live.state.account?.id ?? 'signed-out';
  const session = { key: `${accountId}:${props.live.state.authenticated ?? 'preview'}`, accountId };
  // Registration writes the account and then signs in while the wait screen is up. Keep the session it started in until the
  // wait ends, so the screen is not remounted half-way; the next session opens on chat (or the invitation) by default.
  const [held, setHeld] = useState(session);
  if (!working && held.key !== session.key) setHeld(session);
  const active = working ? held : session;
  return <SocialSession key={active.key} accountId={active.accountId}><TabtalkSession {...props} onboarding={{ working, setWorking, flow, setFlow }} /></SocialSession>;
}

function TabtalkSession(props: TabtalkProps) {
  const t = useTranslations();
  const text = useText();
  const root = useRef<HTMLElement>(null);
  const [jumpOrigin, setJumpOrigin] = useState<{ screen: 'search'; scrollTop: number; teamId: string }>();
  const c = useTabtalk(props);
  usePaymentSession(c.live.state.authenticated ? c.live.state.account?.id : undefined);
  const appearance = useAppearance();
  const incomingInvite = c.data.pendingInvite;
  const [observedInvite, setObservedInvite] = useState(incomingInvite);
  if (incomingInvite !== observedInvite) {
    setObservedInvite(incomingInvite);
    if (incomingInvite) { c.setConfirmation(undefined); c.setJoinPrompt(undefined); c.openInvitation(); }
  }
  // After the runtime signs this device out, the sign-in screens carry the reason and its error in the page, not in a toast.
  const signedOutPage = Boolean(c.live.state.signedOut) && onboardingScreens.includes(c.screen);
  const liveNotice = c.live.state.notice ?? (signedOutPage ? undefined : c.live.state.error);
  const liveNoticeIdentity = JSON.stringify(liveNotice);
  const liveCommand = c.live.command;
  const onOpenRoom = c.live.onOpenRoom;
  const latest = useRef(c);
  useEffect(() => { latest.current = c; });
  // A danmaku clicked on the page opens its token's danmaku (Details); a red packet clicked there also opens its envelope.
  useEffect(() => onOpenRoom?.((key, packet) => { openRoom(latest.current, key); setSocialUi({ roomPacket: packet ? { key, id: packet } : undefined }); }), [onOpenRoom]);
  const liveNoticeText = text(liveNotice);
  const shownLiveNotice = useRef('');
  // The runtime's notice survives panel reconnects; closing or timing out its toast clears that same notice only.
  useEffect(() => {
    const id = liveNoticeText ? `runtime:${liveNoticeIdentity}` : '';
    if (shownLiveNotice.current && shownLiveNotice.current !== id) toast.dismiss(shownLiveNotice.current);
    shownLiveNotice.current = id;
    if (!id) return;
    const dismiss = () => { if (shownLiveNotice.current !== id) return; shownLiveNotice.current = ''; void liveCommand?.('dismiss-notice').catch(() => {}); };
    toast(liveNoticeText, { id, duration: 6000, onDismiss: dismiss, onAutoClose: dismiss });
  }, [liveNoticeText, liveNoticeIdentity, liveCommand]);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmFailure, setConfirmFailure] = useState<{ target: typeof c.confirmation; message: TextValue }>();
  const [jumpTarget, setJumpTarget] = useState<{ id: string; teamId: string }>();
  const incomingJump = c.live.state.jumpMessageId;
  const incomingWindow = c.live.state.jumpWindowId;
  const [observedJump, setObservedJump] = useState<string>();
  const noKnownTeam = !c.team.joined && !c.team.readonly;
  const portraits = useMemo(() => teamDefaultAvatars(c.team.memberIds), [c.team.memberIds]);
  // Every site face in the panel resolves through this directory, including faces drawn without the controller.
  const siteIcons = c.live.siteIcons;
  const sites = useMemo(() => ({ sites: c.sites, live: { siteIcons } }), [c.sites, siteIcons]);
  // The screen a jump into the chat came from; the first return stop leads back to it.
  const origin = jumpOrigin?.teamId === c.current ? jumpOrigin : undefined;
  // Account setup owns the whole panel, including the moment a restored account becomes signed in.
  const onboarding = c.working || onboardingScreens.includes(c.screen);
  // The image viewer is fetched once the chat is up and the panel is idle, so the first image opens at once.
  useEffect(() => { if (onboarding) return; const id = requestIdleCallback(preloadImageEditor, { timeout: 3000 }); return () => cancelIdleCallback(id); }, [onboarding]);
  // The first-run tour waits for a squad chat with nothing else open on it, once per account on this device. It saves `toured` as soon as
  // it shows, so `tourTeam` keeps that run on screen; leaving the chat ends the run, and coming back does not start it over.
  const tourFits = Boolean(c.live.state.authenticated) && !onboarding && !noKnownTeam && c.screen === 'chat' && c.team.joined && !c.team.readonly && !c.personId && !c.confirmation && !c.image;
  const [tourTeam, setTourTeam] = useState<string>();
  if (tourTeam && (!tourFits || tourTeam !== c.current)) setTourTeam(undefined);
  // A connection problem only pauses it: what it shows cannot work then, and it would cover the status card. It comes back once connected.
  const touring = tourFits && c.connection === 'connected' && (tourTeam === c.current || !c.live.state.preferences.toured);
  // One kind of message at a time: a blocking state outranks a confirmation, which outranks the guide, which outranks notices.
  const blocking = !onboarding && Boolean(c.live.state.authenticated) && noKnownTeam && c.screen === 'chat' && c.disconnected;
  const noticesHeld = blocking || Boolean(c.confirmation) || touring;
  useEffect(() => {
    if (incomingJump && incomingJump === observedJump && liveCommand) void liveCommand('dismiss-jump', { messageId: incomingJump, windowId: incomingWindow }).catch(() => {});
  }, [incomingJump, incomingWindow, observedJump, liveCommand]);
  if (incomingJump !== observedJump) {
    setObservedJump(incomingJump);
    if (incomingJump) { setJumpTarget({ id: incomingJump, teamId: c.current }); setJumpOrigin(undefined); c.openNotification(); }
  }
  return <main ref={root} className={s.app} data-tabtalk-app data-appearance={appearance} onClick={event => { const link = event.target instanceof Element ? event.target.closest('a') : null; if (!event.defaultPrevented && link?.href && /^https?:/.test(link.href)) { event.preventDefault(); const live = c.live; const href = link.href; const session = captureSocialUi(); const open = () => { if (!session.current()) return Promise.resolve(); return live.openPage(href).catch(error => { if (session.current()) c.setNotice(errorMessage(error)); }); }; if (siteForUrl(href)) void open(); else c.setConfirmation({ title: uiMessage('extension.copy.openLinkTitle'), description: uiMessage('extension.dynamic.openLinkDescription', { host: new URL(href).hostname }), confirm: async () => { await open(); } }); } }} onKeyDown={e => { if (e.key !== 'Escape' || e.defaultPrevented || c.screen === 'chat') return; const back = onboarding ? (c.working ? undefined : onboardingBack(c.screen)) : 'chat'; if (back) { e.preventDefault(); c.go(back); } }}><TeamPortraits value={portraits}><SiteDirectoryContext value={sites}>
    {onboarding || !c.live.state.authenticated ? null : noKnownTeam ? c.screen === 'chat' ? c.disconnected ? <ConnectionEmpty c={c} /> : <TeamStart c={c} /> : null : <Chat key={c.current} c={c} jumpId={jumpTarget?.teamId === c.current ? jumpTarget.id : undefined} clearJump={() => { setJumpTarget(undefined); setJumpOrigin(undefined); }} originLabel={origin ? t('extension.copy.searchMessages') : undefined} searchQuery={origin?.screen === 'search' ? c.query : undefined} onReturn={origin ? () => { c.go(origin.screen); requestAnimationFrame(() => { const element = root.current?.querySelector<HTMLElement>('[data-tabtalk-panel-scroll]'); if (element) element.scrollTop = origin.scrollTop; }); } : undefined} />}
    {onboarding ? <Onboarding c={c} /> : c.screen !== 'chat' ? <Suspense fallback={<div className={s.empty} data-lazy role="status">{t('extension.copy.loading')}</div>}><Panels key={c.screen} c={c} onJump={id => { if (c.screen === 'search') setJumpOrigin({ screen: c.screen, scrollTop: root.current?.querySelector<HTMLElement>('[data-tabtalk-panel-scroll]')?.scrollTop ?? 0, teamId: c.current }); setJumpTarget({ id, teamId: c.current }); c.go('chat'); }} /></Suspense> : null}
    {!onboarding && <JoinSheet c={c} />}
    {touring && <FirstRunTour key={`tour:${c.current}`} c={c} onRun={setTourTeam} />}
    <Toaster held={noticesHeld} label={t('extension.copy.notices')} closeLabel={t('extension.copy.closeNotice')} />
    <AlertDialog confirmLabel={text(c.confirmation?.action) || t('common.confirm')} tone={c.confirmation?.danger ? 'danger' : undefined} cancelLabel={t('common.cancel')} placement="bottom" boundarySelector="[data-tabtalk-app]" open={Boolean(c.confirmation)} title={text(c.confirmation?.title)} description={text(c.confirmation?.description)} onOpenChange={open => { if (!open) c.setConfirmation(undefined); }} pending={confirmBusy} error={confirmFailure?.target === c.confirmation ? text(confirmFailure?.message) : undefined} onConfirm={async () => { if (confirmBusy || !c.confirmation) return; const target = c.confirmation; setConfirmBusy(true); setConfirmFailure(undefined); try { await target.confirm(); c.setConfirmation(undefined); } catch (error) { setConfirmFailure({ target, message: failureText(error) }); } finally { setConfirmBusy(false); } }} />
    {c.personId && <PersonCard key={c.personId} c={c} />}
    <PaymentSheet c={c} />
    <DanmakuSheet c={c} />
    <RoomPersonSheet c={c} />
    <InviteSheet c={c} />
    <Suspense fallback={null}><SiteSheets c={c} /></Suspense>
    {c.image && (c.messages.some(message => !message.recalled && message.attachment?.kind === 'image' && message.attachment.src === c.image?.src)) && <ImageEditor mode="view" src={c.image.src} name={c.image.name} teamId={c.current} command={c.live.command} onClose={() => c.setImage(undefined)} />}
  </SiteDirectoryContext></TeamPortraits></main>;
}
