export type GardenStageId =
  | "sprout"
  | "wildflowers"
  | "fern"
  | "youngTree"
  | "stones"
  | "pond"
  | "blossomTree"
  | "lanterns"
  | "meadow";

export type GardenStageDefinition = {
  id: GardenStageId;
  threshold: number;
  matureAt: number;
  title: string;
};

export const GARDEN_STAGES: readonly GardenStageDefinition[] = [
  { id: "sprout", threshold: 1, matureAt: 3, title: "First sprout" },
  { id: "wildflowers", threshold: 3, matureAt: 6, title: "Coral wildflowers" },
  { id: "fern", threshold: 6, matureAt: 10, title: "Soft fern" },
  { id: "youngTree", threshold: 10, matureAt: 15, title: "Young tree" },
  { id: "stones", threshold: 15, matureAt: 20, title: "Stepping stones" },
  { id: "pond", threshold: 20, matureAt: 30, title: "Little pond" },
  { id: "blossomTree", threshold: 30, matureAt: 40, title: "Blossom tree" },
  { id: "lanterns", threshold: 40, matureAt: 55, title: "Garden lanterns" },
  { id: "meadow", threshold: 55, matureAt: 70, title: "Wildflower meadow" },
];

export type GardenStage = GardenStageDefinition & {
  order: number;
  growth: number;
};

export type GardenState = {
  completed: number;
  stages: GardenStage[];
  nextStage: GardenStageDefinition | null;
  latestStage: GardenStage | null;
  sessionsToNext: number;
  isFullBloom: boolean;
};

export function buildGarden(
  sessions: ReadonlyArray<{ completed?: boolean }>
): GardenState {
  const completed = sessions.reduce(
    (total, session) => total + (session.completed === false ? 0 : 1),
    0
  );

  const stages = GARDEN_STAGES.flatMap((stage, order) => {
    if (completed < stage.threshold) return [];
    const span = Math.max(1, stage.matureAt - stage.threshold);
    const growth = Math.max(
      0,
      Math.min(1, (completed - stage.threshold) / span)
    );
    return [{ ...stage, order, growth }];
  });

  const nextStage = GARDEN_STAGES.find((stage) => completed < stage.threshold) ?? null;
  const latestStage = stages.length > 0 ? stages[stages.length - 1] : null;
  const finalDefinition = GARDEN_STAGES[GARDEN_STAGES.length - 1];
  const finalStage = stages.find((stage) => stage.id === finalDefinition.id) ?? null;
  const isFullBloom = Boolean(finalStage && finalStage.growth >= 1);

  let sessionsToNext = 0;
  if (nextStage) {
    sessionsToNext = nextStage.threshold - completed;
  } else if (finalStage && !isFullBloom) {
    sessionsToNext = Math.max(1, finalStage.matureAt - completed);
  }

  return {
    completed,
    stages,
    nextStage,
    latestStage,
    sessionsToNext,
    isFullBloom,
  };
}
