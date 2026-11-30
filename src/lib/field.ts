// ICY Field — the shared content foundation behind every environment (Horizon, Constellation, Listening, List).
// One store: src/data/horizon/field.json. One set of derived media. Environments only differ in how they arrange and let you meet things.
import fieldRaw from '../data/horizon/field.json?raw';
import identitiesRaw from '../data/horizon/identities.json?raw';
import { publicEntry, publicLink } from './public-field.mjs';
import { legacyIdeas } from './legacy-public.mjs';

export type Domain = 'observe' | 'move' | 'play' | 'make' | 'build' | 'think' | 'write' | 'listen';
export const DOMAINS: { id: Domain; label: string; verb: string }[] = [
  { id: 'observe', label: 'Observing', verb: 'looking at the world' },
  { id: 'move', label: 'Moving', verb: 'the body in motion' },
  { id: 'play', label: 'Playing', verb: 'games and competition' },
  { id: 'make', label: 'Making', verb: 'art and visual work' },
  { id: 'build', label: 'Building', verb: 'software and instruments' },
  { id: 'think', label: 'Thinking', verb: 'models and philosophy' },
  { id: 'write', label: 'Writing', verb: 'words said in public' },
  { id: 'listen', label: 'Listening', verb: 'sound and music' },
];

export const authorMode = import.meta.env.DEV && import.meta.env.MODE === 'author';

// Domains are authored when present; otherwise inferred conservatively from kind/signals (and marked inferred).
function inferDomains(e: any): Domain[] {
  const d = new Set<Domain>();
  if (e.kind === 'photo') d.add('observe');
  if (e.kind === 'clip') d.add('play');
  if (e.kind === 'sound') d.add('listen');
  if (e.kind === 'note') d.add('write');
  if (e.kind === 'instrument') d.add('build');
  if (e.kind === 'room') d.add('think');
  for (const s of e.signals ?? []) { if (s === 'OBSERVE') d.add('observe'); if (s === 'PLAY') d.add('play'); if (s === 'MAKE') d.add('make'); if (s === 'VOICE') d.add('write'); }
  return [...d];
}

export function loadField() {
  const field = JSON.parse(fieldRaw);
  const identities = JSON.parse(identitiesRaw);
  // Scalability testing only: PUBLIC_FIELD_MULTIPLY=16 builds a throwaway preview with 16× synthetic copies (never set in normal builds).
  const mult = Math.max(1, Math.min(40, +(import.meta.env.PUBLIC_FIELD_MULTIPLY || 1)));
  const ideas = authorMode ? field.ideas : field.ideas
    .filter((idea: any) => idea.visibility === 'public' || (idea.visibility === undefined && legacyIdeas.has(idea.id)))
    .map(({ id, words, status, href }: any) => ({ id, words, status, href: publicLink(href) }));
  const visible = field.entries.filter((e: any) => authorMode ? e.visibility !== 'deleted' : e.visibility === 'public');
  const recorded = visible.filter((e: any) => e.captured?.length >= 10 && ['exif', 'post'].includes(e.hourSource))
    .map((e: any) => e.captured).sort();
  const middle = recorded[Math.floor(recorded.length / 2)];
  const lightingDay = middle
    ? Math.floor((Date.parse(middle.slice(0, 10)) - Date.UTC(Number(middle.slice(0, 4)), 0, 0)) / 86_400_000)
    : field.environment?.lightingDay;
  const base = authorMode ? visible : visible.map(publicEntry);
  const ideaIds = new Set(ideas.map((idea: any) => idea.id));
  const entries = (mult === 1 ? base : Array.from({ length: mult }, (_, k) => base.map((e: any) => k === 0 ? e : { ...e, id: `${e.id}~${k}`, title: `${e.title} (copy ${k})`, hour: e.hour != null ? (e.hour + k * 0.37) % 24 : e.hour, links: [] })).flat())
    .map((e: any) => {
      const domains = e.domains?.length ? e.domains : inferDomains(e);
      const year = e.captured ? +String(e.captured).slice(0, 4) : e.year ?? null;
      const aspect = e.aspect ?? (e.media ? e.media.w / e.media.h : null);
      return { ...e, domains, domainsInferred: !e.domains?.length, year, aspect, ...timeOf(e) };
    });
  // relations: only recorded ones (shared thoughts or explicit links) — "unrecorded is not absent"
  const entryIds = new Set(entries.map((entry: any) => entry.id));
  const byIdea = new Map<string, string[]>();
  for (const e of entries) {
    e.ideas = (e.ideas ?? []).filter((id: string) => ideaIds.has(id));
    if (e.links) e.links = e.links.filter((id: string) => entryIds.has(id));
    for (const i of e.ideas) byIdea.set(i, [...(byIdea.get(i) ?? []), e.id]);
  }
  for (const e of entries) {
    const near = new Set<string>(e.links ?? []);
    for (const i of e.ideas ?? []) for (const o of byIdea.get(i) ?? []) if (o !== e.id) near.add(o);
    e.near = [...near];
  }
  const places = identities.places.filter((p: any) => p.public === true)
    .map(({ id, platform, handle, carries, role, url }: any) => ({ id, platform, handle, carries, role, url: publicLink(url) ?? '' }));
  return { ideas, entries, places, environment: { lightingDay }, author: authorMode };
}

// Three kinds of time, kept apart (2026-11-30):
//  - recorded: a clock recorded the moment (camera EXIF, the post's own timestamp) — authentic, shown precisely where asked for;
//  - light: placed by the light the piece visibly shows (a sunset) — environmental, not a clock;
//  - experienced: placed by Chad himself, in his own time (Studio) — his day, which need not run morning to night.
// File-save times are kept but anchor nothing ("saved" is not "made"). Everything else is untimed and is never forced onto an hour.
export function timeOf(e: any): { anchor: 'recorded' | 'light' | 'experienced' | null; shoreHour: number | null } {
  if (typeof e.hour !== 'number') return { anchor: null, shoreHour: null };
  const anchor = e.hourSource === 'exif' || e.hourSource === 'post' ? 'recorded' : e.hourSource === 'light' ? 'light' : e.hourSource === 'experienced' ? 'experienced' : null;
  return { anchor, shoreHour: anchor ? e.hour : null };
}
// What a living creation actually is, in a word.
export const formWord: Record<string, string> = { instrument: 'instrument', simulation: 'simulation', application: 'application', model: 'model', room: 'room', native: 'native app', writing: 'writing' };
export const accessWord: Record<string, string> = { public: 'live', 'this-computer': 'on this computer', 'not-online': 'not online', documented: 'documented' };
export const safeJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
export const fmtHour = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
export const kindWord: Record<string, string> = { photo: 'photograph', video: 'moving image', clip: 'clip', room: 'room', instrument: 'instrument', note: 'writing', sound: 'sound' };
export const hourWord = (s?: string) => s === 'exif' ? 'taken' : s === 'post' ? 'posted' : s === 'file' ? 'saved' : s === 'light' ? 'by its light' : s === 'experienced' ? 'in Chad’s time' : 'untimed';
