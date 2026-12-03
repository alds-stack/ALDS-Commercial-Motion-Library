import tessel from "../../config/clients/tessel-goods.json";
import kilo from "../../config/clients/kilo-labs.json";

/**
 * Three complete 9:16 demo commercials built only from ALDS presets and original placeholder art.
 * They are ordinary Workbench projects: open one from the ALDS tab and every clip is editable on
 * the timeline / inspector / canvas. The same data is registered as Remotion compositions
 * (`ALDS-<id>`) so the CLI renders exactly what the editor shows. No music is bundled: add your
 * own licensed audio from the Sound tab.
 */

// Structural copy of the Workbench project model (workbench/src/types.ts).
export interface CommercialClip {
  id: string;
  cardId: string;
  start: number;
  duration: number;
  inOffset: number;
  speed: number;
  opacity: number;
  scale: number;
  x: number;
  y: number;
  props: Record<string, unknown>;
  label?: string;
}
export interface CommercialProject {
  name: string;
  fps: number;
  width: number;
  height: number;
  background?: string;
  brand?: Record<string, unknown>;
  brandProfile?: string;
  tracks: { id: string; name: string; clips: CommercialClip[] }[];
}
export interface Commercial {
  id: string;
  name: string;
  summary: string;
  client: string;
  build: () => CommercialProject;
}

const FPS = 30;
const s = (sec: number) => Math.round(sec * FPS);

const clip = (id: string, cardId: string, start: number, duration: number, props: Record<string, unknown>, label?: string): CommercialClip => ({
  id,
  cardId,
  start,
  duration,
  inOffset: 0,
  speed: 1,
  opacity: 1,
  scale: 1,
  x: 0,
  y: 0,
  props,
  label,
});

/** Shots back to back; returns the clips and the cut points (frames). */
const sequence = (prefix: string, shots: { cardId: string; sec: number; props: Record<string, unknown>; label: string }[]) => {
  let at = 0;
  const cuts: number[] = [];
  const clips = shots.map((sh, i) => {
    const c = clip(`${prefix}-s${i + 1}`, sh.cardId, at, s(sh.sec), sh.props, sh.label);
    at += c.duration;
    if (i < shots.length - 1) cuts.push(at);
    return c;
  });
  return { clips, cuts, end: at };
};

/** A transition clip centred on a cut. */
const over = (id: string, cardId: string, cut: number, frames: number, props: Record<string, unknown> = {}, label?: string) =>
  clip(id, cardId, cut - Math.round(frames / 2), frames, props, label);

const project = (name: string, brand: { name: string; overrides: Record<string, unknown> } | null, shots: CommercialClip[], transitions: CommercialClip[]): CommercialProject => ({
  name,
  fps: FPS,
  width: 1080,
  height: 1920,
  background: (brand?.overrides.background as string) ?? "#0B0B0C",
  brand: brand?.overrides,
  brandProfile: brand?.name,
  tracks: [
    { id: "trk-transitions", name: "Transitions", clips: transitions },
    { id: "trk-shots", name: "Shots", clips: shots },
  ],
});

// 1 — premium everyday tote (client: Tessel Goods, warm light brand)
const tote = (): CommercialProject => {
  const { clips, cuts } = sequence("tote", [
    {
      cardId: "alds-type-behind-subject",
      sec: 3.6,
      label: "Hook · behind-subject word",
      props: { text: "CARRY", kicker: "THE EVERYDAY TOTE", caption: "Waxed canvas · full-grain leather", exit: "none" },
    },
    {
      cardId: "alds-reveal-spotlight",
      sec: 4.6,
      label: "Product reveal",
      props: { kicker: "NEW FOR AUTUMN", name: "The Everyday Tote", sub: "18 L · fits a 16-inch laptop", stageColor: "text", textColor: "background", exit: "none" },
    },
    {
      cardId: "alds-callout-leaders",
      sec: 4.6,
      label: "Feature callouts",
      props: {
        title: "Every detail, on purpose.",
        c1Label: "Laptop sleeve",
        c1Detail: "Padded, fits 16-inch",
        c2Label: "Solid brass rivets",
        c2Detail: "Rated to 25 kg",
        c3Label: "Waxed leather base",
        c3Detail: "Stands up in the rain",
        exit: "none",
      },
    },
    {
      cardId: "alds-callout-loupe",
      sec: 3.6,
      label: "Detail loupe",
      props: { statValue: 12, statUnit: "SPI", label: "Hand-stitched seams", detail: "Twelve stitches per inch in waxed thread.", focusX: 31, focusY: 52, zoom: 3.2, exit: "none" },
    },
    {
      cardId: "alds-end-lockup",
      sec: 4,
      label: "End card",
      props: { product: "alds/products/tote.svg" },
    },
  ]);
  return project("Tessel Everyday Tote · 9:16", tessel, clips, [
    over("tote-t1", "alds-tr-band-wipe", cuts[0], 22, { direction: "up", colorB: "text", colorC: "surface" }, "Wipe"),
    over("tote-t2", "alds-tr-iris", cuts[2], 20, { originX: 31, originY: 48 }, "Iris"),
    over("tote-t3", "alds-tr-band-wipe", cuts[3], 22, { direction: "right", bands: "2", colorB: "text" }, "Wipe"),
  ]);
};

// 2 — technology accessory feature showcase (client: Kilo Labs, dark + lime)
const puck = (): CommercialProject => {
  const { clips, cuts } = sequence("puck", [
    {
      cardId: "alds-type-headline",
      sec: 3,
      label: "Hook headline",
      props: { kicker: "NEW · KILO PUCK 10K", text: "Snap on.\n*Power up.*", sub: "A 10,000 mAh magnetic battery the size of a coaster.", entrance: "slam", stagger: 0.12, exit: "none" },
    },
    {
      cardId: "alds-reveal-crane",
      sec: 5,
      label: "Detail → whole crane",
      props: {
        product: "alds/products/power-puck.svg",
        headline: "Small. Seriously strong.",
        detailLabel: "LIVE BATTERY GAUGE",
        focusX: 48,
        focusY: 73,
        statValue: 10000,
        statSuffix: " mAh",
        statLabel: "in your pocket",
        exit: "none",
      },
    },
    {
      cardId: "alds-callout-leaders",
      sec: 4.4,
      label: "Spec callouts",
      props: {
        product: "alds/products/power-puck.svg",
        title: "Built to snap.",
        c1Label: "N52 magnet ring",
        c1Detail: "Holds through thin cases",
        c1X: 50,
        c1Y: 25,
        c2Label: "Battery gauge",
        c2Detail: "Four-step LED readout",
        c2X: 52,
        c2Y: 73,
        c3Label: "USB-C 20 W",
        c3Detail: "Charges in and out",
        c3X: 50,
        c3Y: 83,
        exit: "none",
      },
    },
    {
      cardId: "alds-cta-offer",
      sec: 4.4,
      label: "Offer + CTA",
      props: { headline: "Launch week.", oldPrice: "$79", newPrice: "$59", badge: "-25%", fineprint: "Ships in November. Free returns for 30 days.", exit: "none" },
    },
    { cardId: "alds-end-lockup", sec: 3.6, label: "End card", props: {} },
  ]);
  return project("Kilo Puck 10K · 9:16", kilo, clips, [
    over("puck-t1", "alds-tr-iris", cuts[0], 20, { originX: 50, originY: 44 }, "Iris"),
    over("puck-t2", "alds-tr-band-wipe", cuts[1], 22, { direction: "left" }, "Wipe"),
    over("puck-t3", "alds-tr-band-wipe", cuts[3], 22, { direction: "up", bands: "2" }, "Wipe"),
  ]);
};

// 3 — creator / brand service with a premium end card (ALDS default profile: black, white, teal)
const service = (): CommercialProject => {
  const { clips, cuts } = sequence("svc", [
    {
      cardId: "alds-type-headline",
      sec: 3.2,
      label: "Hook headline",
      props: { kicker: "FOR CREATORS & BRANDS", text: "Your product,\n*in motion.*", sub: "Vertical ads, launch films and motion kits.", exit: "none" },
    },
    {
      cardId: "alds-reveal-spotlight",
      sec: 4.4,
      label: "Service reveal",
      props: { product: "alds/products/creator-camera.svg", kicker: "ALDS STUDIO", name: "Commercials, done for you", sub: "Delivered in 9:16, 1:1 and 16:9", exit: "none" },
    },
    {
      cardId: "alds-callout-leaders",
      sec: 4.4,
      label: "What you get",
      props: {
        product: "alds/products/creator-camera.svg",
        title: "What you get.",
        c1Label: "Script + storyboard",
        c1Detail: "Built around one hook",
        c1X: 32,
        c1Y: 26,
        c2Label: "Motion + sound",
        c2Detail: "Licensed, ready to post",
        c2X: 42,
        c2Y: 52,
        c3Label: "Every feed size",
        c3Detail: "9:16 · 1:1 · 16:9",
        c3X: 22,
        c3Y: 60,
        exit: "none",
      },
    },
    {
      cardId: "alds-cta-offer",
      sec: 4.2,
      label: "Offer",
      props: {
        product: "alds/products/creator-camera.svg",
        headline: "Founding-client rate.",
        oldPrice: "$1,200",
        newPrice: "$890",
        badge: "3 left",
        fineprint: "Per 15-second spot. Two revision rounds included.",
        exit: "none",
      },
    },
    { cardId: "alds-end-lockup", sec: 4.6, label: "Premium end card", props: {} },
  ]);
  return project("ALDS Studio service · 9:16", null, clips, [
    over("svc-t1", "alds-tr-band-wipe", cuts[0], 22, { direction: "right" }, "Wipe"),
    over("svc-t2", "alds-tr-iris", cuts[1], 20, { originX: 50, originY: 42 }, "Iris"),
    over("svc-t3", "alds-tr-band-wipe", cuts[3], 24, { direction: "up", bands: "3" }, "Wipe"),
  ]);
};

export const ALDS_COMMERCIALS: Commercial[] = [
  {
    id: "tote",
    name: "Everyday Tote",
    summary: "Premium everyday tote: behind-subject hook, spotlight reveal, leader-line callouts, stitch loupe, end card.",
    client: "Tessel Goods (example client profile)",
    build: tote,
  },
  {
    id: "power-puck",
    name: "Kilo Puck 10K",
    summary: "Tech accessory feature showcase: slam headline, detail-to-whole crane, spec callouts, launch offer, end card.",
    client: "Kilo Labs (example client profile)",
    build: puck,
  },
  {
    id: "studio-service",
    name: "ALDS Studio service",
    summary: "Creator / brand service ad on the ALDS default theme, closing on the premium end card.",
    client: "ALDS default profile",
    build: service,
  },
];

export const commercialEnd = (p: Pick<CommercialProject, "tracks">) =>
  Math.max(0, ...p.tracks.flatMap((t) => t.clips.map((c) => c.start + c.duration)));
