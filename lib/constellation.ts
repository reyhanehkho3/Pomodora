import type { FocusSession } from "./sessions";

export type StarPoint = readonly [number, number];
export type StarEdge = readonly [number, number];

export type ConstellationDefinition = {
  id: string;
  name: string;
  subtitle: string;
  stars: readonly StarPoint[];
  edges: readonly StarEdge[];
};

export const CONSTELLATIONS: readonly ConstellationDefinition[] = [
  {
    id: "spark",
    name: "The Spark",
    subtitle: "Your first triangle of focus",
    stars: [
      [154, 248],
      [206, 206],
      [234, 266],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
    ],
  },
  {
    id: "compass",
    name: "The Compass",
    subtitle: "Finding your daily direction",
    stars: [
      [380, 134],
      [428, 198],
      [380, 262],
      [332, 198],
      [380, 198],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [0, 4],
      [4, 2],
      [3, 4],
      [4, 1],
    ],
  },
  {
    id: "hourglass",
    name: "The Hourglass",
    subtitle: "Turning minutes into momentum",
    stars: [
      [536, 178],
      [608, 178],
      [572, 232],
      [536, 286],
      [608, 286],
      [572, 205],
    ],
    edges: [
      [0, 1],
      [0, 5],
      [1, 5],
      [5, 2],
      [2, 3],
      [2, 4],
      [3, 4],
    ],
  },
  {
    id: "lantern",
    name: "The Lantern",
    subtitle: "Steady light through deep work",
    stars: [
      [118, 92],
      [154, 118],
      [118, 166],
      [82, 118],
      [118, 66],
      [142, 148],
      [94, 148],
    ],
    edges: [
      [4, 0],
      [0, 1],
      [1, 5],
      [5, 2],
      [2, 6],
      [6, 3],
      [3, 0],
    ],
  },
  {
    id: "crown",
    name: "The Crown",
    subtitle: "Earned through consistent streaks",
    stars: [
      [246, 120],
      [278, 76],
      [314, 108],
      [352, 60],
      [390, 108],
      [426, 76],
      [458, 120],
      [352, 116],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [0, 7],
      [7, 6],
    ],
  },
  {
    id: "astrolabe",
    name: "The Astrolabe",
    subtitle: "Mastering your rhythm and craft",
    stars: [
      [660, 82],
      [694, 102],
      [708, 142],
      [694, 182],
      [660, 202],
      [626, 182],
      [612, 142],
      [626, 102],
      [660, 142],
      [648, 256],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 0],
      [0, 8],
      [8, 4],
      [6, 8],
      [8, 2],
      [4, 9],
    ],
  },
  {
    id: "horizon",
    name: "The Horizon",
    subtitle: "A vast sky shaped by persistence",
    stars: [
      [70, 294],
      [112, 326],
      [172, 316],
      [230, 342],
      [294, 320],
      [344, 344],
      [410, 336],
      [464, 318],
      [522, 344],
      [584, 332],
      [640, 318],
      [694, 338],
      [720, 290],
      [294, 272],
      [464, 266],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [8, 9],
      [9, 10],
      [10, 11],
      [11, 12],
      [2, 13],
      [13, 4],
      [7, 14],
      [14, 10],
    ],
  },
];

export const TOTAL_CONSTELLATION_STARS = CONSTELLATIONS.reduce(
  (sum, item) => sum + item.stars.length,
  0
);

export type PlacedStar = {
  index: number;
  x: number;
  y: number;
  constellationId: string | null;
  constellationName: string;
  session: FocusSession;
  size: number;
};

export type PlacedConstellation = ConstellationDefinition & {
  unlockedCount: number;
  totalStars: number;
  complete: boolean;
  startIndex: number;
  lines: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    lit: boolean;
  }>;
  ghostStars: Array<{ x: number; y: number }>;
};

export type ConstellationState = {
  completed: number;
  stars: PlacedStar[];
  constellations: PlacedConstellation[];
  unlockedConstellations: number;
  activeConstellation: PlacedConstellation | null;
  nextConstellation: PlacedConstellation | null;
  starsToNext: number;
  isCompleteAtlas: boolean;
  deepFieldCount: number;
};

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function deepFieldPosition(extraIndex: number): StarPoint {
  const x = 42 + pseudoRandom(extraIndex * 3 + 11) * 676;
  const y = 34 + pseudoRandom(extraIndex * 5 + 29) * 332;
  return [Math.round(x), Math.round(y)];
}

export function buildConstellation(
  sessions: ReadonlyArray<FocusSession>
): ConstellationState {
  const completedSessions = [...sessions]
    .filter((session) => session.completed !== false)
    .sort((a, b) => a.completedAt - b.completedAt);

  const completed = completedSessions.length;
  const stars: PlacedStar[] = [];
  const constellations: PlacedConstellation[] = [];

  let cursor = 0;
  for (const def of CONSTELLATIONS) {
    const startIndex = cursor;
    const totalStars = def.stars.length;
    const unlockedCount = Math.max(
      0,
      Math.min(totalStars, completed - startIndex)
    );
    const complete = unlockedCount >= totalStars;

    for (let i = 0; i < unlockedCount; i += 1) {
      const [x, y] = def.stars[i];
      const session = completedSessions[startIndex + i];
      stars.push({
        index: startIndex + i,
        x,
        y,
        constellationId: def.id,
        constellationName: def.name,
        session,
        size: Math.max(3.6, Math.min(6.2, 3.6 + (session.minutes / 25) * 1.4)),
      });
    }

    const lines = def.edges.map(([a, b]) => ({
      x1: def.stars[a][0],
      y1: def.stars[a][1],
      x2: def.stars[b][0],
      y2: def.stars[b][1],
      lit: a < unlockedCount && b < unlockedCount,
    }));

    const ghostStars = def.stars
      .slice(unlockedCount)
      .map(([x, y]) => ({ x, y }));

    constellations.push({
      ...def,
      unlockedCount,
      totalStars,
      complete,
      startIndex,
      lines,
      ghostStars,
    });

    cursor += totalStars;
  }

  let deepFieldCount = 0;
  for (let i = cursor; i < completed; i += 1) {
    const [x, y] = deepFieldPosition(deepFieldCount);
    const session = completedSessions[i];
    stars.push({
      index: i,
      x,
      y,
      constellationId: null,
      constellationName: "Deep field",
      session,
      size: 3.1 + (deepFieldCount % 3) * 0.45,
    });
    deepFieldCount += 1;
  }

  const unlockedConstellations = constellations.filter((c) => c.complete).length;
  const activeConstellation =
    constellations.find((c) => c.unlockedCount > 0 && !c.complete) ??
    (completed === 0 ? constellations[0] : null);
  const nextConstellation =
    constellations.find((c) => !c.complete) ?? null;
  const isCompleteAtlas = nextConstellation === null;
  const starsToNext = nextConstellation
    ? nextConstellation.totalStars - nextConstellation.unlockedCount
    : 0;

  return {
    completed,
    stars,
    constellations,
    unlockedConstellations,
    activeConstellation,
    nextConstellation,
    starsToNext,
    isCompleteAtlas,
    deepFieldCount,
  };
}
