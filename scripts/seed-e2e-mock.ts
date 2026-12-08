// Fills the throwaway E2E database with realistic-looking mock content —
// posts, galleries, placeholder photos, locations and comment threads — so
// the site can be clicked through (UI/UX review, manual testing) with
// something closer to real use than the E2E suite's bare fixtures.
//
// Run from the repo root, against the same DB scripts/run-e2e-dev.sh uses:
//   npx tsx scripts/seed-e2e-mock.ts [--many]
//
// --many also inserts short text-only filler posts and galleries spread
// through 2026, so the home and galleries lists run to three batches and
// loading as you scroll (specs/020-load-as-you-scroll) can be clicked
// through. Without it the seed is unchanged.
//
// Resets the E2E DB first (the same resetDb() the Playwright suite's
// global setup runs), so it's safe to re-run — and it has to be re-run
// after any `npm run test:e2e`, which wipes everything this inserts.
//
// Only ever touches E2E_DATABASE_URL (via tests/e2e/db-helpers.ts), never
// the real DATABASE_URL. Photos are generated SVG placeholders written to
// public/e2e-mock/ (gitignored, so they never deploy), in a spread of
// aspect ratios so cropping/layout behavior is visible; their blobUrl is a
// local path, which PostImage renders fine since it's `unoptimized`.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import * as schema from "../lib/db/schema";
import { resetDb, testDb } from "../tests/e2e/db-helpers";

const MOCK_DIR = path.join(process.cwd(), "public", "e2e-mock");
const MOCK_URL_PREFIX = "/e2e-mock";

// ---------------------------------------------------------------------------
// Placeholder images
// ---------------------------------------------------------------------------

type Aspect = "landscape" | "portrait" | "wide" | "square" | "pano" | "tall";

const ASPECTS: Record<Aspect, { w: number; h: number; label: string }> = {
  landscape: { w: 1600, h: 1200, label: "4:3 landscape" },
  portrait: { w: 1200, h: 1600, label: "3:4 portrait" },
  wide: { w: 1920, h: 1080, label: "16:9 wide" },
  square: { w: 1400, h: 1400, label: "1:1 square" },
  pano: { w: 2400, h: 800, label: "3:1 panorama" },
  tall: { w: 1080, h: 1920, label: "9:16 tall" },
};

type Scene = "coast" | "mountain" | "town" | "shrine" | "food" | "terraces";

const PALETTES: Record<Scene, { sky: [string, string]; a: string; b: string; c: string }> = {
  coast: { sky: ["#8ec5e8", "#f3d9b1"], a: "#2f7fa8", b: "#3d6b4f", c: "#f6f1e3" },
  mountain: { sky: ["#b9c9e6", "#f1e4d3"], a: "#5d7a64", b: "#34503f", c: "#e9eef5" },
  town: { sky: ["#f2b27a", "#6b5b95"], a: "#3b3350", b: "#ffd873", c: "#26213a" },
  shrine: { sky: ["#dfe9e2", "#b8d3c0"], a: "#c8412e", b: "#2d4a3a", c: "#f4efe6" },
  food: { sky: ["#f3e6d4", "#e8d2b4"], a: "#b5522f", b: "#f8f4ec", c: "#6a8f3c" },
  terraces: { sky: ["#cfe3f0", "#eef3d8"], a: "#7fae4e", b: "#5c8c3a", c: "#3f6b2c" },
};

// Deterministic pseudo-random, so re-running the seed produces identical
// files (and identical contentHash values).
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function sceneShapes(scene: Scene, w: number, h: number, rand: () => number) {
  const p = PALETTES[scene];
  const horizon = h * (0.45 + rand() * 0.15);
  const parts: string[] = [];
  switch (scene) {
    case "coast": {
      parts.push(`<rect x="0" y="${horizon}" width="${w}" height="${h - horizon}" fill="${p.a}"/>`);
      for (let i = 0; i < 3; i++) {
        const cx = rand() * w;
        const rw = w * (0.15 + rand() * 0.25);
        parts.push(
          `<ellipse cx="${cx}" cy="${horizon}" rx="${rw}" ry="${h * 0.06}" fill="${p.b}"/>`,
        );
      }
      for (let i = 0; i < 40; i++) {
        const y = horizon + rand() * (h - horizon);
        parts.push(
          `<rect x="${rand() * w}" y="${y}" width="${w * 0.05}" height="3" fill="${p.c}" opacity="0.35"/>`,
        );
      }
      break;
    }
    case "mountain": {
      for (let layer = 0; layer < 3; layer++) {
        const base = horizon + layer * h * 0.12;
        const peak = base - h * (0.25 - layer * 0.06);
        const color = layer === 2 ? p.b : p.a;
        const opacity = 0.55 + layer * 0.2;
        const x1 = rand() * w * 0.5;
        const x2 = w * 0.5 + rand() * w * 0.5;
        parts.push(
          `<polygon points="${-w * 0.1},${h} ${x1},${peak} ${w * 0.55},${base} ${x2},${peak + h * 0.05} ${w * 1.1},${h}" fill="${color}" opacity="${opacity}"/>`,
        );
      }
      parts.push(`<polygon points="${w * 0.3},${horizon - h * 0.18} ${w * 0.27},${horizon - h * 0.13} ${w * 0.33},${horizon - h * 0.13}" fill="${p.c}"/>`);
      break;
    }
    case "town": {
      // Deliberately busy — lots of small bright windows — so white text
      // laid over it (titles on the carousel/featured card) gets a real
      // legibility test.
      let x = 0;
      while (x < w) {
        const bw = w * (0.05 + rand() * 0.08);
        const bh = h * (0.2 + rand() * 0.45);
        parts.push(`<rect x="${x}" y="${h - bh}" width="${bw}" height="${bh}" fill="${p.a}"/>`);
        for (let wy = h - bh + 12; wy < h - 12; wy += 26) {
          for (let wx = x + 8; wx < x + bw - 12; wx += 20) {
            if (rand() > 0.45) {
              parts.push(`<rect x="${wx}" y="${wy}" width="10" height="14" fill="${p.b}" opacity="${0.5 + rand() * 0.5}"/>`);
            }
          }
        }
        x += bw + 4;
      }
      break;
    }
    case "shrine": {
      parts.push(`<rect x="0" y="${horizon}" width="${w}" height="${h - horizon}" fill="${p.b}" opacity="0.8"/>`);
      const tw = Math.min(w, h) * 0.55;
      const tx = (w - tw) / 2;
      const top = horizon - tw * 0.55;
      parts.push(`<rect x="${tx - tw * 0.08}" y="${top}" width="${tw * 1.16}" height="${tw * 0.07}" rx="6" fill="${p.a}"/>`);
      parts.push(`<rect x="${tx}" y="${top + tw * 0.16}" width="${tw}" height="${tw * 0.05}" fill="${p.a}"/>`);
      parts.push(`<rect x="${tx + tw * 0.12}" y="${top}" width="${tw * 0.07}" height="${h - top}" fill="${p.a}"/>`);
      parts.push(`<rect x="${tx + tw * 0.81}" y="${top}" width="${tw * 0.07}" height="${h - top}" fill="${p.a}"/>`);
      break;
    }
    case "food": {
      const r = Math.min(w, h) * 0.32;
      parts.push(`<circle cx="${w / 2}" cy="${h / 2}" r="${r * 1.15}" fill="${p.b}"/>`);
      parts.push(`<circle cx="${w / 2}" cy="${h / 2}" r="${r}" fill="${p.a}" opacity="0.85"/>`);
      for (let i = 0; i < 14; i++) {
        const ang = rand() * Math.PI * 2;
        const d = rand() * r * 0.7;
        parts.push(
          `<circle cx="${w / 2 + Math.cos(ang) * d}" cy="${h / 2 + Math.sin(ang) * d}" r="${r * (0.06 + rand() * 0.08)}" fill="${i % 3 === 0 ? p.c : p.b}" opacity="0.9"/>`,
        );
      }
      break;
    }
    case "terraces": {
      const bands = 9;
      for (let i = 0; i < bands; i++) {
        const y = horizon + ((h - horizon) / bands) * i;
        const color = [p.a, p.b, p.c][i % 3];
        parts.push(
          `<path d="M0 ${y} Q ${w * 0.5} ${y - h * 0.05 * rand()} ${w} ${y + h * 0.02} L ${w} ${h} L 0 ${h} Z" fill="${color}" opacity="0.9"/>`,
        );
      }
      break;
    }
  }
  return parts.join("");
}

function placeholderSvg(scene: Scene, aspect: Aspect, seed: number, caption: string) {
  const { w, h, label } = ASPECTS[aspect];
  const p = PALETTES[scene];
  const rand = rng(seed);
  const font = Math.round(Math.min(w, h) * 0.028);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset="1" stop-color="${p.sky[1]}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#sky)"/>
${sceneShapes(scene, w, h, rand)}
<g font-family="Helvetica, Arial, sans-serif" font-size="${font}" fill="#ffffff">
<rect x="${font}" y="${font}" width="${font * 16}" height="${font * 2.6}" rx="${font * 0.6}" fill="#000000" opacity="0.35"/>
<text x="${font * 1.6}" y="${font * 2}">Placeholder · ${label}</text>
<text x="${font * 1.6}" y="${font * 3.2}" font-size="${font * 0.8}" opacity="0.9">${caption}</text>
</g>
</svg>`;
}

type PhotoSpec = { name: string; scene: Scene; aspect: Aspect; caption: string };

function writePlaceholder(spec: PhotoSpec, seed: number) {
  const file = `${spec.name}.svg`;
  writeFileSync(
    path.join(MOCK_DIR, file),
    placeholderSvg(spec.scene, spec.aspect, seed, spec.caption),
  );
  return `${MOCK_URL_PREFIX}/${file}`;
}

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

// Every photo, once — posts and galleries reference them by name, and a
// gallery can reuse a post's photos (a photo can belong to more than one,
// per 010-galleries/plan.md §1b).
const PHOTOS: PhotoSpec[] = [
  { name: "hirado-apartment", scene: "town", aspect: "portrait", caption: "My apartment building" },
  { name: "hirado-bridge", scene: "coast", aspect: "wide", caption: "Hirado Bridge at dusk" },
  { name: "hirado-castle", scene: "mountain", aspect: "landscape", caption: "Hirado Castle from the harbor" },
  { name: "hirado-konbini", scene: "food", aspect: "square", caption: "First konbini dinner" },
  { name: "hirado-harbor-pano", scene: "coast", aspect: "pano", caption: "Harbor panorama" },
  { name: "hirado-church", scene: "shrine", aspect: "tall", caption: "St. Francis Xavier Memorial Church" },
  { name: "hirado-street", scene: "town", aspect: "landscape", caption: "Old Dutch trading post street" },
  { name: "enkai-table", scene: "food", aspect: "landscape", caption: "The enkai spread" },
  { name: "enkai-staff", scene: "town", aspect: "wide", caption: "Staff room group photo" },
  { name: "enkai-sashimi", scene: "food", aspect: "square", caption: "Sashimi boat" },
  { name: "peace-statue", scene: "shrine", aspect: "portrait", caption: "Peace Statue" },
  { name: "peace-cranes", scene: "shrine", aspect: "tall", caption: "Paper cranes" },
  { name: "peace-park-pano", scene: "mountain", aspect: "pano", caption: "Peace Park from the hill" },
  { name: "goto-ferry", scene: "coast", aspect: "landscape", caption: "Ferry out of Sasebo" },
  { name: "goto-church", scene: "shrine", aspect: "portrait", caption: "Dozaki Church" },
  { name: "goto-beach", scene: "coast", aspect: "wide", caption: "Takahama Beach" },
  { name: "goto-udon", scene: "food", aspect: "square", caption: "Goto udon" },
  { name: "goto-cliffs", scene: "mountain", aspect: "tall", caption: "Osezaki cliffs" },
  { name: "goto-pano", scene: "coast", aspect: "pano", caption: "Sunset from the ferry deck" },
  { name: "goto-terraces", scene: "terraces", aspect: "landscape", caption: "Rice terraces on the drive back" },
  { name: "sports-relay", scene: "terraces", aspect: "wide", caption: "Class relay" },
  { name: "sports-tug", scene: "town", aspect: "landscape", caption: "Tug of war" },
  { name: "sports-bento", scene: "food", aspect: "portrait", caption: "Lunch on the field" },
  { name: "food-curry", scene: "food", aspect: "square", caption: "School lunch curry" },
  { name: "food-ramen", scene: "food", aspect: "square", caption: "Champon in Nagasaki" },
  { name: "food-castella", scene: "food", aspect: "landscape", caption: "Castella cake" },
  { name: "food-onigiri", scene: "food", aspect: "portrait", caption: "Onigiri haul" },
  { name: "food-market", scene: "town", aspect: "wide", caption: "Morning fish market" },
  { name: "kunchi-draft", scene: "town", aspect: "landscape", caption: "Kunchi rehearsal" },
  { name: "kunchi-dragon", scene: "shrine", aspect: "wide", caption: "Jaodori dragon dance" },
  { name: "kunchi-ship", scene: "town", aspect: "landscape", caption: "Spinning float ship" },
  { name: "kunchi-steps", scene: "shrine", aspect: "tall", caption: "Suwa Shrine steps" },
  { name: "kunchi-crowd", scene: "town", aspect: "pano", caption: "Crowd on the stands" },
  { name: "kunchi-yatai", scene: "food", aspect: "square", caption: "Festival stalls" },
  { name: "kayak-launch", scene: "coast", aspect: "landscape", caption: "Kayak launch" },
  { name: "kayak-islands-pano", scene: "coast", aspect: "pano", caption: "Kujūku-shima islands" },
  { name: "kayak-cove", scene: "coast", aspect: "portrait", caption: "Hidden cove" },
  { name: "halloween-class", scene: "town", aspect: "landscape", caption: "Third-grade costumes" },
  { name: "halloween-board", scene: "town", aspect: "square", caption: "The whiteboard aftermath" },
  { name: "unzen-jigoku", scene: "mountain", aspect: "wide", caption: "Unzen Jigoku steam vents" },
  { name: "unzen-eggs", scene: "food", aspect: "square", caption: "Onsen eggs" },
  { name: "unzen-ropeway", scene: "mountain", aspect: "portrait", caption: "Ropeway up Mt. Fugen" },
  { name: "unzen-maples", scene: "terraces", aspect: "landscape", caption: "Maples on the ridge" },
  { name: "unzen-ryokan", scene: "shrine", aspect: "tall", caption: "Ryokan dinner room" },
  { name: "three-months-desk", scene: "town", aspect: "landscape", caption: "My desk in the staff room" },
  { name: "hasami-shelves", scene: "food", aspect: "wide", caption: "Kiln shop shelves" },
  { name: "hasami-cups", scene: "food", aspect: "square", caption: "The cups I bought" },
  { name: "hasami-kiln", scene: "mountain", aspect: "portrait", caption: "Old climbing kiln" },
  { name: "kotatsu", scene: "town", aspect: "portrait", caption: "Kotatsu season" },
  { name: "koyo-temple", scene: "shrine", aspect: "landscape", caption: "Temple maples" },
  { name: "koyo-path", scene: "terraces", aspect: "tall", caption: "Leaf-covered path" },
  { name: "koyo-river", scene: "mountain", aspect: "wide", caption: "River gorge in red" },
  { name: "koyo-ginkgo", scene: "terraces", aspect: "square", caption: "Ginkgo carpet" },
  { name: "night-inasayama", scene: "town", aspect: "pano", caption: "View from Mt. Inasa" },
  { name: "night-megane", scene: "town", aspect: "landscape", caption: "Megane Bridge at night" },
  { name: "night-chinatown", scene: "town", aspect: "portrait", caption: "Shinchi Chinatown lanterns" },
  { name: "night-glover", scene: "town", aspect: "wide", caption: "Glover Garden lights" },
  { name: "night-tram", scene: "town", aspect: "square", caption: "Last tram home" },
];

type LocationSpec = { lat: number; lng: number; label: string };
type CommentSpec = {
  author: string;
  body: string;
  byAuthor?: boolean;
  hoursAfter: number;
  deleted?: boolean;
  unread?: boolean;
  replies?: CommentSpec[];
};

type PostSpec = {
  kind: "post" | "gallery";
  title: string;
  body: string;
  // ISO string in UTC — the site's date-formatting behavior is itself
  // under review, so these are chosen on purpose (see the Sports day one).
  publishedAt: string | null;
  media: (string | { youtubeId: string })[];
  locations?: LocationSpec[];
  comments?: CommentSpec[];
};

const YOUTUBE_SAMPLE = "jNQXAC9IVRw";

const POSTS: PostSpec[] = [
  {
    kind: "post",
    title: "First week in Hirado: moving into a teacher's apartment",
    publishedAt: "2026-08-08T11:15:00Z",
    media: ["hirado-apartment", "hirado-bridge", "hirado-castle", "hirado-konbini"],
    locations: [{ lat: 33.3681, lng: 129.5536, label: "Hirado, Nagasaki" }],
    body: `I made it! After two days of orientation in Tokyo and a very long bus ride, I'm finally in Hirado.

## The apartment

It's a 2DK on the third floor of a teachers' building, about ten minutes' walk from my base school. [Here's the outside](photo:1). The previous ALT left me a rice cooker, a kotatsu, and a laminated guide to garbage day.

## First impressions

- Everyone says "otsukaresama" constantly and I'm still learning when to say it back
- The bridge lights up at night. [It looks like this](photo:2)
- There is a castle. On a hill. Five minutes away. [Castle](photo:3)

> The konbini is going to be my best friend for a while. [Exhibit A](photo:4)

More soon once school starts!`,
    comments: [
      {
        author: "Mom",
        body: "So glad you made it safe!! The apartment looks bigger than I expected. Call us this weekend?",
        hoursAfter: 2,
        replies: [
          { author: "Tim", byAuthor: true, body: "Will do! Sunday morning your time works best.", hoursAfter: 5 },
          { author: "Mom", body: "Perfect ❤️", hoursAfter: 6 },
        ],
      },
      {
        author: "Uncle Rob",
        body: "A castle five minutes away is a pretty good commute perk. Jealous.",
        hoursAfter: 9,
      },
      {
        author: "Sarah",
        body: "What did you actually buy at the konbini?? I need a full breakdown.",
        hoursAfter: 26,
        replies: [
          {
            author: "Tim",
            byAuthor: true,
            body: "Egg sando, karaage, and a melon soda. Full breakdown coming in a food post.",
            hoursAfter: 30,
          },
        ],
      },
    ],
  },
  {
    kind: "post",
    title: "Nagasaki Peace Park on August 9",
    publishedAt: "2026-08-10T03:40:00Z",
    media: ["peace-statue", "peace-park-pano", "peace-cranes"],
    // The first label is exactly what the location search's geocoder
    // returns by default — kept on purpose so that behavior stays visible
    // in review; the second is what a hand-edited label looks like.
    locations: [
      { lat: 32.7764, lng: 129.8636, label: "長崎市平和公園, 岡町, 長崎市, 長崎県, 850-8685, 日本" },
      { lat: 32.7727, lng: 129.8644, label: "Atomic Bomb Museum, Nagasaki" },
    ],
    body: `I went into the city for the memorial ceremony on the 9th. At 11:02 the whole park went silent for a minute.

I don't have much to add that the place doesn't say better itself. [The statue](photo:1) is much bigger in person, and there are [thousands of paper cranes](photo:3) from school groups all over Japan.`,
    comments: [
      {
        author: "Grandma Pat",
        body: "Thank you for sharing this, Tim. Very moving.",
        hoursAfter: 14,
      },
    ],
  },
  {
    kind: "post",
    title: "Welcome party (enkai) with the staff room",
    publishedAt: "2026-08-22T12:05:00Z",
    media: [{ youtubeId: YOUTUBE_SAMPLE }, "enkai-table", "enkai-staff", "enkai-sashimi"],
    locations: [{ lat: 33.1799, lng: 129.7151, label: "Sasebo, Nagasaki" }],
    body: `The teachers threw a welcome enkai for me and the two other new staff members. I gave my self-introduction speech in Japanese and only forgot one word (it was "nervous", which felt appropriate).

The food did not stop coming. [The sashimi boat](photo:4) was the highlight.`,
    comments: [
      { author: "Jess", body: "The sashimi BOAT. I'm screaming.", hoursAfter: 3 },
      {
        author: "Coach Dave",
        body: "Did they make you sing karaoke?",
        hoursAfter: 7,
        replies: [
          { author: "Tim", byAuthor: true, body: "Nijikai was karaoke. I will not be elaborating.", hoursAfter: 8 },
        ],
      },
      { author: "spam bot", body: "Buy cheap watches", hoursAfter: 10, deleted: true },
    ],
  },
  {
    kind: "post",
    title:
      "Weekend on the Gotō Islands: churches, ferries, and the bluest water I've ever seen",
    publishedAt: "2026-09-06T09:30:00Z",
    media: [
      "goto-ferry",
      "goto-church",
      "goto-beach",
      { youtubeId: YOUTUBE_SAMPLE },
      "goto-udon",
      "goto-cliffs",
      "goto-pano",
      "goto-terraces",
    ],
    locations: [
      { lat: 32.6955, lng: 128.8412, label: "Fukue, Gotō" },
      { lat: 32.9868, lng: 129.0766, label: "Kamigotō" },
      { lat: 32.6121, lng: 128.6007, label: "Ōsezaki Lighthouse" },
    ],
    body: `Three-day weekend, so a few of us ALTs took the ferry out to the Gotō Islands.

## Day 1: Fukue

The ferry was about four hours. [Leaving Sasebo](photo:1). We rented a car and drove straight to [Takahama Beach](photo:3), which is honestly unfair.

## Day 2: Churches

The islands are full of old Catholic churches from the hidden-Christian period. [Dozaki Church](photo:2) has a small museum inside.

## Day 3: Cliffs and udon

[Goto udon](photo:5) is thinner than regular udon and you eat it from a hot pot. Then the [Ōsezaki cliffs](photo:6), then the ferry home at sunset.`,
    comments: [
      { author: "Priya", body: "Adding this to my list for when I visit!!", hoursAfter: 4 },
      { author: "Dad", body: "That beach photo is the best one yet.", hoursAfter: 20, unread: true },
    ],
  },
  {
    kind: "post",
    title: "Sports day (undōkai) at the junior high",
    // 07:30 on Sep 13 in Japan — which is still Sep 12 in UTC, so this is
    // the post that shows whether dates are rendered in Japan time.
    publishedAt: "2026-09-12T22:30:00Z",
    media: ["sports-relay", "sports-tug", "sports-bento"],
    locations: [{ lat: 33.3681, lng: 129.5536, label: "Hirado, Nagasaki" }],
    body: `Sports day is a Very Big Deal here. The students practiced every afternoon for two weeks.

I was drafted into the teachers' relay. We lost to the third-years by a lot. [The tug of war](photo:2) was the loudest thing I have ever heard.`,
    comments: [
      { author: "Mom", body: "Did you at least not fall??", hoursAfter: 1 },
      { author: "Sarah", body: "Teachers' relay!!! Is there video", hoursAfter: 2 },
      { author: "Uncle Rob", body: "Losing to 15 year olds builds character.", hoursAfter: 3 },
      { author: "Jess", body: "The bento looks amazing", hoursAfter: 5 },
      {
        author: "Grandma Pat",
        body: "What a lovely tradition. Do the parents come to watch?",
        hoursAfter: 9,
        replies: [
          {
            author: "Tim",
            byAuthor: true,
            body: "Yes! Families bring tarps and picnic on the edge of the field all day.",
            hoursAfter: 12,
          },
        ],
      },
      { author: "Coach Dave", body: "Next year you train with me. No excuses.", hoursAfter: 15, unread: true },
      { author: "Priya", body: "This is so wholesome", hoursAfter: 22, unread: true },
      {
        author: "Dad",
        body: "Proud of you for putting yourself out there. Even if you lost badly. Very badly, from the sound of it.",
        hoursAfter: 30,
        unread: true,
      },
    ],
  },
  {
    kind: "post",
    title: "What I eat in a week as an ALT",
    publishedAt: "2026-09-20T10:00:00Z",
    media: ["food-curry", "food-ramen", "food-castella", "food-onigiri", "food-market"],
    body: `As promised, the food post.

| Day | Lunch | Dinner |
| --- | --- | --- |
| Mon | School lunch curry | Konbini onigiri |
| Tue | School lunch fish | Champon |
| Wed | School lunch mystery | Cooked at home (badly) |

School lunch (kyūshoku) is eaten with the students in their classroom. [Curry day](photo:1) is the best day.`,
    comments: [{ author: "Sarah", body: "Finally. The breakdown I was promised.", hoursAfter: 6 }],
  },
  {
    kind: "post",
    title: "Notes on learning Japanese, two months in",
    publishedAt: "2026-09-23T13:20:00Z",
    media: [],
    body: `No photos this time, just some thoughts.

## What's working

1. Reading every sign out loud on the walk to school
2. The staff room. Nobody switches to English for me, which is terrifying and great
3. Anki, every night, no exceptions

## What isn't

- Keigo. I'm still bowing and apologizing in the wrong order
- Listening when people talk fast in the local dialect

> 頑張ります (I'll do my best) has become my catchphrase.`,
  },
  {
    kind: "post",
    title: "Kunchi festival (draft)",
    publishedAt: null,
    media: ["kunchi-draft"],
    body: "Rehearsals have started for Nagasaki Kunchi in October. Notes to write up:",
  },
  {
    kind: "gallery",
    title: "Hirado in photos",
    publishedAt: "2026-08-30T08:00:00Z",
    media: [
      "hirado-bridge",
      "hirado-castle",
      "hirado-harbor-pano",
      "hirado-church",
      "hirado-street",
      "hirado-apartment",
      "sports-relay",
      "food-market",
    ],
    body: "Everyday Hirado, collected from my first month.",
  },
  {
    kind: "gallery",
    title: "Gotō Islands",
    publishedAt: "2026-09-08T08:00:00Z",
    media: ["goto-ferry", "goto-church", "goto-beach", "goto-udon", "goto-cliffs", "goto-pano", "goto-terraces"],
    body: "All the Gotō photos that didn't fit in the post.",
  },
  {
    kind: "post",
    title: "Nagasaki Kunchi: dragons, spinning ships, and a very loud Sunday",
    publishedAt: "2026-10-09T09:45:00Z",
    media: ["kunchi-dragon", "kunchi-ship", "kunchi-steps", "kunchi-crowd", "kunchi-yatai"],
    locations: [{ lat: 32.7517, lng: 129.8797, label: "Suwa Shrine, Nagasaki" }],
    body: `Kunchi is Nagasaki's big autumn festival, and the rehearsals I mentioned finally paid off.

Each neighborhood performs something different every seven years, so the people dancing this year have been waiting a long time. [The dragon dance](photo:1) comes out of the Chinese community and it moves faster than you'd think something that long could.

## The ships

The best part was the [float ships](photo:2). A crew drags a full-size boat across the plaza and then spins it, over and over, while everyone yells "mottekoi!" which basically means "encore." They did it about six times.

## Getting a seat

Tickets for the stands sell out months ahead, so I watched from [the shrine steps](photo:3) with a teacher from my school who has gone every year since she was a kid. She explained everything and refused to let me pay for [the yakitori](photo:5).`,
    comments: [
      { author: "Dad", body: "Spinning a whole boat? How do they not fall over?", hoursAfter: 3 },
      {
        author: "Priya",
        body: "Mottekoi is my new word for everything.",
        hoursAfter: 5,
        replies: [{ author: "Tim", byAuthor: true, body: "It works for dessert too.", hoursAfter: 6 }],
      },
    ],
  },
  {
    kind: "post",
    title: "Kayaking the Kujūku-shima islands",
    publishedAt: "2026-10-18T07:00:00Z",
    media: ["kayak-islands-pano", "kayak-launch", "kayak-cove"],
    locations: [{ lat: 33.1736, lng: 129.6844, label: "Kujūku-shima, Sasebo" }],
    body: `"Ninety-nine islands" is an undercount, apparently. There are about two hundred.

We paddled for three hours and found [a cove](photo:3) with nobody else in it. My arms still hurt.`,
    comments: [{ author: "Coach Dave", body: "Finally, some cardio.", hoursAfter: 4 }],
  },
  {
    kind: "post",
    title: "The Halloween lesson that went off the rails",
    publishedAt: "2026-10-31T06:20:00Z",
    media: ["halloween-class", "halloween-board"],
    locations: [{ lat: 33.3681, lng: 129.5536, label: "Hirado, Nagasaki" }],
    body: `My plan: teach "trick or treat" and a few costume words. What happened: one kid came as a vending machine and the whole lesson became about him.

[The whiteboard afterwards](photo:2) says it all. Best class of the year so far.`,
    comments: [
      { author: "Sarah", body: "A VENDING MACHINE. I need a photo of this child.", hoursAfter: 2 },
      { author: "Mom", body: "Ha! Kids are the same everywhere.", hoursAfter: 8, unread: true },
    ],
  },
  {
    kind: "post",
    title: "Culture Day weekend in Unzen",
    publishedAt: "2026-11-04T10:10:00Z",
    media: ["unzen-jigoku", "unzen-ropeway", "unzen-maples", "unzen-eggs", "unzen-ryokan"],
    locations: [
      { lat: 32.7447, lng: 130.2636, label: "Unzen Onsen" },
      { lat: 32.7611, lng: 130.2939, label: "Mt. Fugen" },
    ],
    body: `November 3rd is Culture Day, so I took the long weekend and went up to Unzen.

## The hells

The whole town smells like sulfur. [Unzen Jigoku](photo:1) is a valley of steam vents with boardwalks running through it. They boil eggs in the vents and sell them for 100 yen. [I ate three](photo:4).

## The mountain

[The ropeway](photo:2) goes most of the way up Mt. Fugen, and the [maples on the ridge](photo:3) were right at their peak.

## The ryokan

First time staying in a proper ryokan. You get a yukata, a dinner that is about fourteen tiny courses, and the futon appears while you're in the bath. [The dinner room](photo:5) alone was worth it.`,
    comments: [
      { author: "Grandma Pat", body: "Those leaves! Your grandfather would have loved this.", hoursAfter: 12 },
      { author: "Jess", body: "Fourteen courses. I'm moving to Japan.", hoursAfter: 15 },
    ],
  },
  {
    kind: "post",
    title: "Three months in: the honest update",
    publishedAt: "2026-11-15T12:30:00Z",
    media: ["three-months-desk"],
    body: `A few people have asked how I'm *actually* doing, so here's the longer answer.

## The good

Teaching is the best part, by far. The first-years have stopped being shy, and every lesson now opens with someone shouting "Tim-sensei, how are you?" before I can say anything. I've started to recognize which kids need a joke and which need a minute.

The town has gotten smaller in the good way. The woman at the bakery saves me the last curry bread on Fridays. The man at the bike shop fixed my brakes and wouldn't take money, so I brought him castella, and now we are in some kind of gift-exchange arms race I don't know how to end.

## The hard

It's lonely some nights. The time difference means the evenings, when I'm free, are your early mornings, so most of my calls happen in a rush before school. Winter is coming and the apartment has no insulation to speak of.

Some days the language wall is exhausting. Being the person who doesn't understand the joke, every day, wears on you in a way I didn't expect.

## What helps

- Writing these posts, honestly. It makes me notice things.
- The other ALTs in the prefecture. We have a group chat that is 90% food photos.
- Your comments. I read every one, usually on the bus.

> I keep a list on [my desk](photo:1) of small things that went right each week. It's longer than I thought it would be.

Thank you for reading. Write back.`,
    comments: [
      {
        author: "Mom",
        body: "Thank you for being honest with us. We're so proud of you. Call whenever, we'll wake up.",
        hoursAfter: 1,
        replies: [{ author: "Tim", byAuthor: true, body: "Love you. Sunday as usual!", hoursAfter: 3 }],
      },
      { author: "Uncle Rob", body: "The castella arms race is the best thing I've read all week.", hoursAfter: 6 },
      { author: "Sarah", body: "Sending a care package. Don't argue.", hoursAfter: 9, unread: true },
    ],
  },
  {
    kind: "post",
    title: "Hasami pottery, and the cups I didn't need",
    publishedAt: "2026-11-22T05:50:00Z",
    media: ["hasami-shelves", "hasami-cups", "hasami-kiln"],
    locations: [{ lat: 33.1381, lng: 129.8956, label: "Hasami, Nagasaki" }],
    body: `Hasami has been making everyday porcelain for 400 years. The town is basically [kiln shops](photo:1) in every direction.

I went in "just to look" and came out with [four cups](photo:2). I live alone.`,
  },
  {
    kind: "post",
    title: "Kotatsu season",
    publishedAt: "2026-12-04T11:00:00Z",
    media: ["kotatsu"],
    body: `First frost this morning. The kotatsu has been switched on and I may not leave it until March.`,
    comments: [{ author: "Dad", body: "Smart move.", hoursAfter: 2 }],
  },
  {
    kind: "gallery",
    title: "Autumn leaves (kōyō)",
    publishedAt: "2026-11-28T08:00:00Z",
    media: ["koyo-temple", "koyo-river", "unzen-maples", "koyo-path", "koyo-ginkgo"],
    body: "Leaf-peeping season, from Unzen down to the temple near school.",
  },
  {
    kind: "gallery",
    title: "Nagasaki city at night",
    publishedAt: "2026-12-06T09:00:00Z",
    media: ["night-inasayama", "night-megane", "night-chinatown", "night-glover", "night-tram", "kunchi-crowd"],
    locations: [{ lat: 32.7524, lng: 129.853, label: "Mt. Inasa, Nagasaki" }],
    body: "One night, one tram pass, as many lights as I could find.",
  },
];

// ---------------------------------------------------------------------------
// Insert
// ---------------------------------------------------------------------------

async function insertComments(postId: string, publishedAt: Date, specs: CommentSpec[], parentId: string | null) {
  for (const spec of specs) {
    const createdAt = new Date(publishedAt.getTime() + spec.hoursAfter * 3_600_000);
    const [row] = await testDb
      .insert(schema.comments)
      .values({
        postId,
        parentId,
        authorName: spec.author,
        body: spec.body,
        byAuthor: spec.byAuthor ?? false,
        createdAt,
        deletedAt: spec.deleted ? new Date(createdAt.getTime() + 3_600_000) : null,
        // Author comments and anything not flagged unread count as seen, so
        // the author's notification bell shows only the handful marked.
        readAt: spec.unread ? null : createdAt,
      })
      .returning();
    if (spec.replies) await insertComments(postId, publishedAt, spec.replies, row.id);
  }
}

const FILLER_POSTS = 45;
const FILLER_GALLERIES = 40;
const FILLER_PLACES = ["Sasebo", "Hirado", "Isahaya", "Omura", "Shimabara", "Unzen", "Saikai", "Goto"];
const FILLER_THINGS = ["market morning", "rainy walk", "school festival", "bus to town", "harbour at dusk", "new noodle place", "hill shrine", "cleaning day", "ferry notes"];

// Evenly spread from early January to the start of December 2026, newest
// last, at midday Japan time so each sits plainly inside its month.
function fillerDates(count: number): Date[] {
  const start = Date.UTC(2026, 0, 6, 3);
  const end = Date.UTC(2026, 11, 2, 3);
  return Array.from({ length: count }, (_, i) => new Date(start + ((end - start) * i) / (count - 1)));
}

async function insertFiller() {
  const rows = [
    ...fillerDates(FILLER_POSTS).map((publishedAt, i) => ({
      kind: "post" as const,
      title: `${FILLER_PLACES[i % FILLER_PLACES.length]}: ${FILLER_THINGS[i % FILLER_THINGS.length]}`,
      body: `Filler post ${i + 1} of ${FILLER_POSTS}, for scrolling through a long list.`,
      publishedAt,
    })),
    ...fillerDates(FILLER_GALLERIES).map((publishedAt, i) => ({
      kind: "gallery" as const,
      title: `Snapshots from ${FILLER_PLACES[i % FILLER_PLACES.length]} ${i + 1}`,
      body: "",
      publishedAt,
    })),
  ].map((row) => ({
    ...row,
    createdAt: row.publishedAt,
    updatedAt: row.publishedAt,
    notifiedAt: row.publishedAt,
  }));
  await testDb.insert(schema.posts).values(rows);
  console.log(`\n--many: ${FILLER_POSTS} filler posts and ${FILLER_GALLERIES} filler galleries`);
}

async function main() {
  await resetDb();

  rmSync(MOCK_DIR, { recursive: true, force: true });
  mkdirSync(MOCK_DIR, { recursive: true });

  const photoIds = new Map<string, string>();
  for (const [i, spec] of PHOTOS.entries()) {
    const url = writePlaceholder(spec, i + 1);
    const [photo] = await testDb
      .insert(schema.photos)
      .values({ blobUrl: url, thumbUrl: null, contentHash: `e2e-mock-${spec.name}` })
      .returning();
    photoIds.set(spec.name, photo.id);
  }

  // resetDb() doesn't clear videos (nothing in the suite needed it to), so
  // reuse the row if a previous run already created it.
  await testDb.insert(schema.videos).values({ youtubeId: YOUTUBE_SAMPLE }).onConflictDoNothing();
  const [video] = await testDb
    .select()
    .from(schema.videos)
    .where(eq(schema.videos.youtubeId, YOUTUBE_SAMPLE));

  for (const spec of POSTS) {
    const publishedAt = spec.publishedAt ? new Date(spec.publishedAt) : null;
    const [post] = await testDb
      .insert(schema.posts)
      .values({
        kind: spec.kind,
        title: spec.title,
        body: spec.body,
        publishedAt,
        createdAt: publishedAt ?? new Date(),
        updatedAt: publishedAt ?? new Date(),
        // Seeded content was never "sent" — marking it notified keeps the
        // publish-notification machinery from ever treating it as pending.
        notifiedAt: publishedAt,
      })
      .returning();

    for (const [position, item] of spec.media.entries()) {
      if (typeof item === "string") {
        const photoId = photoIds.get(item);
        if (!photoId) throw new Error(`Unknown mock photo "${item}" in "${spec.title}"`);
        await testDb.insert(schema.postMedia).values({ postId: post.id, photoId, position });
      } else {
        await testDb.insert(schema.postMedia).values({ postId: post.id, videoId: video.id, position });
      }
    }

    for (const [position, loc] of (spec.locations ?? []).entries()) {
      await testDb.insert(schema.postLocations).values({
        postId: post.id,
        latitude: loc.lat,
        longitude: loc.lng,
        locationLabel: loc.label,
        position,
      });
    }

    if (spec.comments && publishedAt) {
      await insertComments(post.id, publishedAt, spec.comments, null);
    }

    console.log(`${spec.kind.padEnd(7)} ${post.id}  ${spec.publishedAt ? "published" : "draft    "}  ${spec.title}`);
  }

  if (process.argv.includes("--many")) await insertFiller();

  console.log(`\n${PHOTOS.length} placeholder photos written to public/e2e-mock/`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
