import {ratioFor,selectedPages,type PresetScene,type PresetSpec,type RevealPage,type RevealProps} from './shared.ts';

/**
 * Pages 1-8 keep the preset's own composition, evaluated with exactly eight pages, so adding a
 * ninth sheet never reflows the arrangement that is already on screen. Pages 9-15 are a separate
 * continuation layer: placed from the rest pose of the frozen deck, animated with the deck's own
 * last-sheet motion, and drawn behind it.
 */
const REST_OFFSET = .5;
const LAG = .055;

type Family = 'stack' | 'wall' | 'band' | 'column' | 'native';
const FAMILIES: Record<string, Family> = {
  '00002370': 'stack', '00006144': 'stack', '00007092': 'stack', '00007809': 'stack', '00010578': 'stack',
  '00003381': 'wall', '00005352': 'band', '00011436': 'column',
  // These five already spread extra pages with their own rules and never move the first eight.
  '00000651': 'native', '00002592': 'native', '00001458': 'native', '00006249': 'native', '00006690': 'native',
};

const center = (p: RevealPage) => ({x: p.x + p.width / 2, y: p.y + p.height / 2});

/** Extra sheets in the preset's own idiom, in world space, before any motion is applied. */
function continuation(spec: PresetSpec, rest: RevealPage[], extra: number[], props: RevealProps, aspects: Record<number, number>): RevealPage[] {
  const family = FAMILIES[spec.id] ?? 'stack';
  const last = rest[rest.length - 1];
  const z = Math.min(...rest.map(p => p.zIndex)) - 1;
  const slot = (id: number, k: number, x: number, y: number, width: number, rotation: number): RevealPage => {
    const ratio = ratioFor(id, props, aspects);
    return {page: id, index: rest.length + k, x, y, width, height: width / ratio, rotation, zIndex: z - k, depth: -(rest.length + k), shadow: Math.max(6, last.shadow * .8)};
  };

  if (family === 'stack') {
    // A gentle fan pinned to the last sheet's bottom edge: the tail stays on the deck while every
    // extra edge separates by a degree and a half, so fifteen sheets never read as one page.
    // Pivot three quarters down the sheet: the tail turns in place instead of orbiting away.
    const pivot = {x: last.x + last.width / 2, y: last.y + last.height * .75};
    const base = {x: last.x + last.width / 2, y: last.y + last.height / 2};
    const dir = base.x < 960 ? 1 : -1;
    return extra.map((id, k) => {
      const angle = dir * 2 * (k + 1), radians = angle * Math.PI / 180;
      const dx = base.x - pivot.x, dy = base.y - pivot.y;
      const cx = pivot.x + dx * Math.cos(radians) - dy * Math.sin(radians);
      const cy = pivot.y + dx * Math.sin(radians) + dy * Math.cos(radians);
      return slot(id, k, cx - last.width / 2, cy - last.height / 2, last.width, last.rotation + angle);
    });
  }

  if (family === 'column') {
    // The narrow column reads better continuing its own offset than fanning; when it reaches the
    // left margin the step turns downward and keeps the same pitch.
    const step = {x: (last.x - rest[0].x) / Math.max(1, rest.length - 1), y: (last.y - rest[0].y) / Math.max(1, rest.length - 1)};
    const pitch = Math.hypot(step.x, step.y) || 12;
    let x = last.x, y = last.y, dx = step.x, dy = step.y;
    return extra.map((id, k) => {
      if (dx < 0 && x + dx < 12) { dx = 0; dy = pitch; }
      x += dx; y += dy;
      return slot(id, k, x, y, last.width, last.rotation);
    });
  }

  if (family === 'wall') {
    // The wall repeats four slots; later bands sit lower and further right so they read as depth.
    return extra.map((id, k) => {
      const base = rest[1 + (k % 4)];
      const band = 2 + Math.floor(k / 4);
      return slot(id, k, base.x + band * 64, base.y + band * 96, base.width, base.rotation);
    });
  }

  if (family === 'band') {
    // The band already fills the frame; new sheets weave in behind it and show along the top and
    // bottom edges, where the rotated front sheets leave gaps.
    const pitch = (last.x - rest[0].x) / Math.max(1, rest.length - 1);
    return extra.map((id, k) => slot(id, k, rest[0].x + pitch * (k + 1) * .5, last.y + (k % 2 ? -96 : 96),
      last.width * .94, last.rotation + (k % 2 ? 13 : -13)));
  }

  // Every declared family returns above; keep a defined fallback for a future one.
  return extra.map((id, k) => slot(id, k, last.x, last.y + 12 * (k + 1), last.width, last.rotation));
}

/** Follow the deck's last sheet: same entrance, same exit, only later. */
function motion(slot: RevealPage, rest: RevealPage, now: RevealPage): RevealPage {
  const scale = now.width / rest.width;
  const dc = {x: center(now).x - center(rest).x, y: center(now).y - center(rest).y};
  const width = slot.width * scale;
  return {
    ...slot, width, height: slot.height * scale,
    x: center(slot).x + dc.x - width / 2, y: center(slot).y + dc.y - slot.height * scale / 2,
    rotation: slot.rotation + (now.rotation - rest.rotation),
  };
}

export function overflowScene(spec: PresetSpec, source: PresetSpec['sample'], t: number, props: RevealProps, aspects: Record<number, number>): PresetScene {
  const ids = selectedPages(props);
  const family = FAMILIES[spec.id] ?? 'stack';
  if (ids.length <= 8 || family === 'native') return source(t, props, aspects);

  const frozen = ids.slice(0, 8), extra = ids.slice(8);
  const baseProps = {...props, pages: frozen};
  const scene = source(t, baseProps, aspects);
  const rest = source(spec.entryEnd + REST_OFFSET, baseProps, aspects);
  const slots = continuation(spec, rest.pages, extra, props, aspects);
  const anchorRest = rest.pages[rest.pages.length - 1];

  const pages = extra.map((id, k) => {
    const now = source(Math.max(0, t - k * LAG), baseProps, aspects);
    return motion({...slots[k], page: id}, anchorRest, now.pages[now.pages.length - 1]);
  });

  return {...scene, pages: [...scene.pages, ...pages]};
}
