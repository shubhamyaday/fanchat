// Video on phones, through Agora.
import { File, Paths } from 'expo-file-system';
import { createElement } from 'react';
import { PermissionsAndroid, Platform, StyleSheet } from 'react-native';
import { ChannelProfileType, ClientRoleType, createAgoraRtcEngine, RtcSurfaceView, VideoSourceType, type IRtcEngine, type IRtcEngineEventHandler } from 'react-native-agora';
import { fn, oops } from '../lib/supabase';
import type { Events, Frames } from './types';

let engine: IRtcEngine | null = null, peer = 0, events: Events | null = null, handler: IRtcEngineEventHandler | null = null;
const shots = new Map<string, (ok: boolean) => void>();

async function allow() {
  if (Platform.OS !== 'android') return; // iPhones ask by themselves when the camera starts
  const need = [PermissionsAndroid.PERMISSIONS.CAMERA, PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  const got = await PermissionsAndroid.requestMultiple(need);
  if (need.some((p) => got[p] !== 'granted')) throw oops('Fanchat needs your camera and microphone for calls. Allow both in your phone settings, then try again.');
}
let starting: Promise<void> | null = null;
export function prepare() { return (starting ??= start().catch((e) => { starting = null; throw e; })); }
async function start() {
  await allow();
  const { appId } = await fn('call-token');
  const e = createAgoraRtcEngine();
  const code = e.initialize({ appId, channelProfile: ChannelProfileType.ChannelProfileCommunication });
  if (code < 0) throw oops("Your camera couldn't start. Close other apps that use it, then try again.");
  handler = {
    onUserJoined: (_c, uid) => { peer = uid; },
    onFirstRemoteVideoFrame: (_c, uid) => { peer = uid; events?.onPeer(true); },
    onUserOffline: () => { events?.onPeer(false); },
    onSnapshotTaken: (_c, _uid, path, _w, _h, err) => { shots.get(path)?.(err === 0); shots.delete(path); },
  };
  e.registerEventHandler(handler);
  e.setVideoEncoderConfiguration({ dimensions: { width: 720, height: 720 }, frameRate: 24, bitrate: 0 });
  e.enableVideo(); e.startPreview();
  engine = e;
}
export async function join(call: string, ev: Events) {
  await prepare();
  events = ev; peer = 0;
  const { token, uid } = await fn('call-token', { call });
  const code = engine!.joinChannel(token, call, uid, { clientRoleType: ClientRoleType.ClientRoleBroadcaster, publishCameraTrack: true, publishMicrophoneTrack: true, autoSubscribeAudio: true, autoSubscribeVideo: true });
  if (code < 0) throw oops("The call couldn't connect. Trying again may help.");
  engine!.setEnableSpeakerphone(true);
}
export function leave() { events = null; peer = 0; engine?.leaveChannel(); engine?.muteLocalAudioStream(false); }
export function stop() { leave(); starting = null; if (engine) { if (handler) engine.unregisterEventHandler(handler); engine.stopPreview(); engine.release(); engine = null; } }
export function mute(on: boolean) { engine?.muteLocalAudioStream(on); }
/** Takes both pictures at once. */
export async function snap(): Promise<Frames> {
  const take = (uid: number, name: string) => new Promise<string | null>((done) => {
    const uri = new File(Paths.cache, `${name}-${Date.now()}.jpg`).uri, path = decodeURI(uri.replace('file://', ''));
    const t = setTimeout(() => { shots.delete(path); done(null); }, 4000);
    shots.set(path, (ok) => { clearTimeout(t); done(ok ? uri : null); });
    if (!engine || engine.takeSnapshot(uid, path) < 0) { clearTimeout(t); shots.delete(path); done(null); }
  });
  const [own, other] = await Promise.all([take(0, 'own'), peer ? take(peer, 'peer') : null]);
  return { own, peer: other };
}
export const Mine = () => createElement(RtcSurfaceView, { style: StyleSheet.absoluteFill, canvas: { uid: 0, sourceType: VideoSourceType.VideoSourceCamera } });
export const Theirs = () => createElement(RtcSurfaceView, { style: StyleSheet.absoluteFill, canvas: { uid: peer } });
