import { legacyRooms } from './legacy-public.mjs';

function pick(record, keys) {
  return Object.fromEntries(keys.filter(key => record[key] !== undefined).map(key => [key, record[key]]));
}

export function publicLink(value) {
  if (typeof value !== 'string' || /[\\\s\x00-\x1f]/.test(value)) return undefined;
  if (/^\/(?!\/)/.test(value)) {
    try {
      const path = decodeURIComponent(new URL(value, 'https://icy.invalid').pathname);
      if (/^\/(?![\\/]|__|@|src(?:\/|$)|\.)/.test(path) && !/[\\\x00-\x1f]/.test(path)) return value;
    } catch {}
    return undefined;
  }
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol === 'https:' && !url.username && !url.password &&
        host.includes('.') && !/^\d+\.\d+\.\d+\.\d+$/.test(host) &&
        !/\.(localhost|local|internal|ts\.net)\.?$/.test(host)) return value;
  } catch {}
}

export function publicEntry(entry) {
  const result = pick(entry, ['id', 'kind', 'title', 'titleSource', 'ideas', 'signals', 'visibility', 'status',
    'hour', 'hourSource', 'domains', 'featured', 'words', 'glyph', 'light', 'youtube', 'aspect', 'links',
    'year', 'experienced', 'video', 'audio', 'preview']);
  result.href = publicLink(entry.href);
  if (entry.hourSource === 'post') result.captured = entry.captured;
  if (entry.hourSource === 'exif' && /^\d{4}-\d{2}(?:-|$)/.test(entry.captured || '')) {
    result.captured = entry.captured.slice(0, 7);
  }
  if (entry.hourSource === 'file') delete result.hour;
  if (entry.media) result.media = pick(entry.media, ['src', 'thumb', 'w', 'h', 'cols', 'rows', 'contact']);
  if (entry.elsewhere) result.elsewhere = entry.elsewhere.flatMap(place => {
    const url = publicLink(place.url);
    return url ? [{ platform: place.platform, url }] : [];
  });
  if (entry.live) {
    result.live = pick(entry.live, ['form', 'access', 'note', 'verbs', 'previewNote', 'checked']);
    if (entry.live.access === 'public') {
      result.live.url = publicLink(entry.live.url);
      result.live.embed = !!result.live.url && entry.live.embed === true;
    }
  }
  return result;
}

export function visibleRoom(items, room, author = false) {
  return author ? items : items.filter(item => item.visibility === 'public' ||
    (item.visibility === undefined && legacyRooms[room]?.includes(item.id)));
}

export function publicMoments(items) {
  return visibleRoom(items, 'moments').filter(item => !item.deleted).flatMap(item => {
    if (item.kind === 'image' && !/^\/media\/moments\/[a-z0-9.-]+\.display\.webp$/i.test(item.displaySrc || '')) return [];
    const result = pick(item, ['id', 'kind', 'desktop', 'mobile', 'shape', 'rotation', 'z', 'objectPosition',
      'fit', 'pixelWidth', 'pixelHeight', 'featured', 'font', 'color', 'textSize', 'align', 'text', 'title',
      'label', 'alt', 'description', 'group', 'note', 'date']);
    if (item.kind === 'image') result.src = result.displaySrc = item.displaySrc;
    const fields = ['title', 'label', 'alt', 'description', 'note', 'date', 'category'];
    if (item.metadata) result.metadata = pick(item.metadata, [...fields, 'aspect']);
    if (item.overrides) {
      result.overrides = pick(item.overrides, fields);
      result.overrides.link = publicLink(item.overrides.link);
    }
    result.href = publicLink(item.href);
    result.link = publicLink(item.link);
    return [result];
  });
}
