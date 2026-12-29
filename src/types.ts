export type Face = { id: string; name: string; handle: string; color: number; photo: string };
export type Host = Face & { category: string; bio: string; live: boolean; accepting: boolean; waiting: number; served: number; onCall: boolean };
export type Ticket = { id: string; host: Host; kind: string; question: string; ahead: number; total: number; waitMs: number; missed: number };
export type Call = { id: string; role: 'host' | 'fan'; phase: 'ringing' | 'connecting' | 'live'; until: number; leftMs: number; peer: Face; hostId: string; question: string; peerOnline: boolean };
export type Moment = { id: string; at: number; question: string; host: Face; fan: Face; frames: Record<string, string> };
export type Notice = { id: string; type: string; title: string; body: string; link: string; at: number; read: boolean };
export type Studio = { live: boolean; auto: boolean; accepting: boolean; served: number; sessionServed: number; waiting: number; nextInMs: number | null; nextAt: number | null; line: { id: string; fan: Face; question: string; online: boolean; busy: boolean; missed: number }[] };
export type Safety = { open: { id: string; name: string; handle: string; reason: string; details: string; question: string; duringCall: boolean; urgent: boolean; gone: boolean; before: number; at: number }[]; suspended: Face[] };
export type State = { me: (Face & { role: string; category: string; bio: string; accepted: boolean; blocked: Face[] }) | null; safety: Safety | null; hosts: Host[]; tickets: Ticket[]; call: Call | null; studio: Studio | null; moments: Moment[]; notices: Notice[] };
export type Signal = any;
export type Snapshot = { state: State | null; link: 'connecting' | 'on' | 'off'; notice?: string };
export type AlertStatus = 'on' | 'off' | 'blocked' | 'unsupported' | 'install';
export interface Backend {
  demo: boolean;
  get(): Snapshot;
  subscribe(fn: () => void): () => void;
  onNotice(fn: (n: Notice) => void): () => void;
  act(name: string, args?: any): Promise<void>;
  signup(p: any): Promise<void>;
  login(p: any): Promise<void>;
  logout(): Promise<void>;
  deleteAccount(handle: string, password: string): Promise<void>;
  saveProfile(p: any): Promise<void>;
  findHost(handle: string): Promise<Host | null>;
  uploadPhoto(callId: string, own: string | null, peer: string | null): Promise<void>;
  frame(momentId: string, side: 'host' | 'fan'): Promise<string>;
  saveFile(name: string, dataUrl: string): Promise<void>;
  alerts(): Promise<AlertStatus>;
  enableAlerts(): Promise<AlertStatus>;
  openCamera(): Promise<MediaStream>;
  /** Connects the two sides of a call. Returns a function that closes it. */
  connect(call: Call, local: MediaStream, onRemote: (s: MediaStream) => void): () => void;
}
