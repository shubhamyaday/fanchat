export type Face = { id: string; name: string; handle: string; color: number; photo: string };
export type Host = Face & { topic: string; bio: string; live: boolean; accepting: boolean; served: number; waiting: number };
export type Ticket = { id: string; host: Host; question: string; ahead: number; total: number; waitMs: number };
export type Call = { id: string; role: 'host' | 'fan'; phase: 'ringing' | 'connecting' | 'live'; leftMs: number; until: number; hostId: string; question: string; peer: Face };
export type Studio = { live: boolean; auto: boolean; accepting: boolean; served: number; sessionServed: number; waiting: number; nextInMs: number | null; nextAt: number | null; line: { id: string; fan: Face; question: string; busy: boolean; missed: number }[] };
export type Moment = { id: string; at: string; host: Face; fan: Face; hostFrame: 'own' | 'peer' | null; fanFrame: 'own' | 'peer' | null };
export type Notice = { id: string; type: string; title: string; body: string; link: string; at: string; read: boolean };
export type Report = { id: string; name: string; handle: string; reason: string; details: string; question: string; duringCall: boolean; at: string; gone: boolean; before: number };
export type State = {
  me: (Face & { role: 'host' | 'fan'; topic: string; bio: string; accepted: boolean; suspended: boolean }) | null;
  blocked: Face[]; tickets: Ticket[]; call: Call | null; studio: Studio | null; moments: Moment[]; notices: Notice[]; safety: { open: Report[]; suspended: Face[] } | null;
};
export const REASONS: Record<string, string> = { child: 'Involves someone under 18', sexual: 'Nudity or sexual content', abuse: 'Harassment, threats or hate', impersonation: 'Pretending to be someone else', spam: 'Spam or a scam', other: 'Something else' };
