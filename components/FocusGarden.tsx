"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { buildGarden, type GardenStage, type GardenStageId } from "@/lib/garden";
import { plural } from "@/lib/format";
import type { FocusSession } from "@/lib/sessions";

type LayerProps = {
  x: number;
  y: number;
  stage: GardenStage;
  delay?: number;
  children: ReactNode;
};

function GardenLayer({ x, y, stage, delay = 0, children }: LayerProps) {
  const scale = 0.68 + 0.32 * stage.growth;
  const delayMs = Math.min(stage.order * 70, 360) + delay;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        className="garden-plant"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        <g
          className="garden-plant-scale"
          style={{ transform: `scale(${scale})` }}
        >
          {children}
        </g>
      </g>
    </g>
  );
}

type FlowerProps = {
  x?: number;
  height?: number;
  color?: string;
  center?: string;
  size?: number;
  tilt?: number;
  petals?: number;
  stem?: string;
};

function Flower({
  x = 0,
  height = 30,
  color = "var(--garden-coral)",
  center = "var(--garden-flower-center)",
  size = 5.2,
  tilt = 0,
  petals = 5,
  stem = "var(--garden-leaf-deep)",
}: FlowerProps) {
  const headX = x + tilt;
  const headY = -height;
  const petalDots = Array.from({ length: petals }, (_, index) => {
    const angle = (index / petals) * Math.PI * 2 - Math.PI / 2;
    return {
      x: headX + Math.cos(angle) * size * 0.88,
      y: headY + Math.sin(angle) * size * 0.88,
    };
  });

  return (
    <g>
      <path
        d={`M${x} 0 Q ${x + tilt * 0.25} ${-height * 0.52} ${headX} ${headY}`}
        fill="none"
        stroke={stem}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <ellipse
        cx={x - 4}
        cy={-height * 0.4}
        rx={size * 1.15}
        ry={size * 0.42}
        fill="var(--garden-leaf-mid)"
        transform={`rotate(-34 ${x - 4} ${-height * 0.4})`}
      />
      <ellipse
        cx={x + 4}
        cy={-height * 0.58}
        rx={size * 0.95}
        ry={size * 0.36}
        fill="var(--garden-leaf-light)"
        transform={`rotate(30 ${x + 4} ${-height * 0.58})`}
      />
      {petalDots.map((dot, index) => (
        <circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={size * 0.58}
          fill={color}
        />
      ))}
      <circle cx={headX} cy={headY} r={size * 0.44} fill={center} />
    </g>
  );
}

function Blossom({
  x,
  y,
  size = 4,
  color = "var(--garden-coral)",
}: {
  x: number;
  y: number;
  size?: number;
  color?: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 1, 2, 3, 4].map((index) => {
        const angle = (index / 5) * Math.PI * 2 - Math.PI / 2;
        return (
          <circle
            key={index}
            cx={Math.cos(angle) * size}
            cy={Math.sin(angle) * size}
            r={size * 0.68}
            fill={color}
          />
        );
      })}
      <circle r={size * 0.46} fill="var(--garden-flower-center)" />
    </g>
  );
}

const TREE_BLOSSOMS = [
  [-88, -196, 4.2, "coral"],
  [-68, -224, 4.8, "cream"],
  [-42, -246, 4.2, "pink"],
  [-12, -262, 4.8, "coral"],
  [22, -250, 4.4, "cream"],
  [54, -236, 5, "coral"],
  [78, -212, 4.2, "pink"],
  [96, -184, 4.8, "cream"],
  [-100, -166, 4.4, "coral"],
  [-78, -150, 4.6, "pink"],
  [-48, -166, 4.4, "cream"],
  [-16, -220, 4.2, "pink"],
  [12, -190, 4.6, "coral"],
  [38, -206, 4.2, "cream"],
  [62, -174, 4.8, "coral"],
  [78, -150, 4.2, "pink"],
  [-28, -188, 4.8, "coral"],
  [0, -146, 4.2, "cream"],
  [28, -156, 4.6, "pink"],
  [-58, -194, 4.4, "coral"],
  [44, -224, 4.4, "cream"],
  [-10, -230, 4.2, "pink"],
] as const;

const BLOSSOM_COLORS = {
  coral: "var(--garden-coral)",
  cream: "var(--garden-cream)",
  pink: "var(--garden-pink)",
};

function SproutArt() {
  return (
    <g>
      <ellipse
        cx="0"
        cy="1"
        rx="10"
        ry="3"
        fill="var(--garden-soil-shadow)"
        opacity="0.55"
      />
      <path
        d="M0 0 C -1 -10 1 -20 0 -31"
        fill="none"
        stroke="var(--garden-leaf-deep)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M0 -21 C -8 -29 -18 -26 -21 -17 C -13 -14 -4 -16 0 -21Z"
        fill="var(--garden-leaf-mid)"
      />
      <path
        d="M0 -27 C 8 -36 18 -34 22 -23 C 13 -19 4 -21 0 -27Z"
        fill="var(--garden-leaf-light)"
      />
      <path
        d="M0 -12 C -5 -18 -11 -17 -14 -11 C -9 -8 -3 -9 0 -12Z"
        fill="var(--garden-leaf-deep)"
        opacity="0.85"
      />
    </g>
  );
}

function WildflowersArt() {
  return (
    <g>
      <path
        d="M-35 0 Q -27 -14 -31 -23 M33 0 Q 25 -12 29 -21"
        fill="none"
        stroke="var(--garden-leaf-deep)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <Flower x={-28} height={32} color="var(--garden-coral)" size={5.5} tilt={-4} />
      <Flower
        x={-8}
        height={47}
        color="var(--garden-cream)"
        center="var(--garden-amber)"
        size={5}
        tilt={2}
      />
      <Flower x={11} height={38} color="var(--garden-lavender)" size={5} tilt={5} />
      <Flower x={27} height={27} color="var(--garden-pink)" size={4.4} tilt={-2} />
    </g>
  );
}

const FROND_ANGLES = [-68, -46, -23, 0, 23, 46, 68];

function FernArt() {
  return (
    <g>
      {FROND_ANGLES.map((angle, frondIndex) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path
            d="M0 0 C -3 -22 3 -44 0 -66"
            fill="none"
            stroke={frondIndex % 2 === 0 ? "var(--garden-leaf-deep)" : "var(--garden-leaf-mid)"}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {Array.from({ length: 6 }, (_, leafIndex) => {
            const y = -16 - leafIndex * 8;
            const len = 13 - leafIndex * 1.25;
            const fill =
              (frondIndex + leafIndex) % 3 === 0
                ? "var(--garden-leaf-light)"
                : (frondIndex + leafIndex) % 2 === 0
                  ? "var(--garden-leaf-mid)"
                  : "var(--garden-leaf-deep)";
            return (
              <g key={leafIndex}>
                <ellipse
                  cx={-len}
                  cy={y}
                  rx={len}
                  ry="3.1"
                  fill={fill}
                  transform={`rotate(-26 ${-len} ${y})`}
                />
                <ellipse
                  cx={len}
                  cy={y - 3}
                  rx={len}
                  ry="3.1"
                  fill={fill}
                  transform={`rotate(26 ${len} ${y - 3})`}
                />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}

function YoungTreeArt() {
  return (
    <g>
      <ellipse
        cx="3"
        cy="4"
        rx="34"
        ry="8"
        fill="var(--garden-soil-shadow)"
        opacity="0.55"
      />
      <path
        d="M-8 0 C -6 -28 -5 -54 -4 -78 L 8 -78 C 8 -55 10 -26 14 0 Z"
        fill="var(--garden-trunk)"
      />
      <path
        d="M-3 -55 C -16 -72 -27 -83 -38 -91 M4 -64 C 16 -80 28 -89 40 -95 M0 -74 C -1 -86 -2 -95 -6 -104"
        fill="none"
        stroke="var(--garden-trunk)"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <circle cx="-27" cy="-102" r="28" fill="var(--garden-tree-deep)" />
      <circle cx="28" cy="-107" r="30" fill="var(--garden-tree-deep)" />
      <circle cx="0" cy="-119" r="36" fill="var(--garden-tree-mid)" />
      <circle cx="-19" cy="-86" r="24" fill="var(--garden-tree-mid)" />
      <circle cx="21" cy="-84" r="23" fill="var(--garden-tree-mid)" />
      <circle cx="-12" cy="-133" r="23" fill="var(--garden-tree-light)" opacity="0.9" />
      <circle cx="24" cy="-128" r="20" fill="var(--garden-tree-light)" opacity="0.75" />
      <circle cx="-42" cy="-112" r="4" fill="var(--garden-amber)" opacity="0.9" />
      <circle cx="44" cy="-126" r="3.4" fill="var(--garden-coral)" opacity="0.9" />
    </g>
  );
}

function StonesArt() {
  const stones = [
    { x: -32, y: -4, rx: 27, ry: 9, rotate: -8 },
    { x: -6, y: -20, rx: 22, ry: 7.5, rotate: -6 },
    { x: 18, y: -36, rx: 18, ry: 6.5, rotate: -4 },
    { x: 40, y: -50, rx: 14, ry: 5, rotate: -4 },
    { x: 60, y: -63, rx: 11, ry: 4, rotate: -3 },
  ];
  return (
    <g>
      {stones.map((stone, index) => (
        <g
          key={index}
          transform={`translate(${stone.x} ${stone.y}) rotate(${stone.rotate})`}
        >
          <ellipse
            cx="0"
            cy="4"
            rx={stone.rx}
            ry={stone.ry}
            fill="var(--garden-soil-shadow)"
            opacity="0.35"
          />
          <ellipse
            cx="0"
            cy="0"
            rx={stone.rx}
            ry={stone.ry}
            fill="var(--garden-stone)"
          />
          <ellipse
            cx={-stone.rx * 0.16}
            cy={-stone.ry * 0.24}
            rx={stone.rx * 0.66}
            ry={stone.ry * 0.45}
            fill="var(--garden-stone-light)"
            opacity="0.72"
          />
        </g>
      ))}
    </g>
  );
}

function PondArt() {
  return (
    <g>
      <ellipse cx="0" cy="-8" rx="80" ry="26" fill="var(--garden-pond-rim)" />
      <ellipse cx="0" cy="-11" rx="73" ry="22" fill="var(--garden-pond-water)" />
      <ellipse
        cx="-22"
        cy="-17"
        rx="32"
        ry="7"
        fill="var(--garden-pond-shine)"
        opacity="0.55"
      />
      <path
        d="M18 -8 q 12 4 24 0"
        fill="none"
        stroke="var(--garden-pond-ripple)"
        strokeWidth="1.8"
        strokeLinecap="round"
        className="garden-ripple"
      />
      <g transform="translate(-32 -10)">
        <ellipse rx="15" ry="5" fill="var(--garden-leaf-mid)" />
        <path
          d="M0 0 L10 -2 L4 3 Z"
          fill="var(--garden-pond-water)"
        />
        <g transform="translate(0 -4)">
          {[0, 1, 2, 3, 4, 5].map((index) => {
            const angle = (index / 6) * Math.PI * 2;
            return (
              <ellipse
                key={index}
                cx={Math.cos(angle) * 4.2}
                cy={Math.sin(angle) * 2.4}
                rx="2.8"
                ry="4.6"
                fill="var(--garden-pink)"
                transform={`rotate(${(angle * 180) / Math.PI + 90} ${Math.cos(angle) * 4.2} ${Math.sin(angle) * 2.4})`}
              />
            );
          })}
          <circle r="2.5" cy="-0.5" fill="var(--garden-flower-center)" />
        </g>
      </g>
      <g transform="translate(40 -8)">
        <ellipse rx="11" ry="4" fill="var(--garden-leaf-deep)" />
        <path d="M0 0 L8 -1.5 L3 2.4 Z" fill="var(--garden-pond-water)" />
      </g>
      <path
        d="M61 2 Q 68 -16 64 -35 M67 2 Q 73 -12 70 -28"
        fill="none"
        stroke="var(--garden-leaf-deep)"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <ellipse cx="64" cy="-36" rx="3.2" ry="7" fill="var(--garden-stem-dark)" />
      <ellipse cx="70" cy="-29" rx="2.8" ry="6" fill="var(--garden-stem-dark)" />
    </g>
  );
}

function BlossomTreeArt() {
  return (
    <g>
      <ellipse
        cx="4"
        cy="5"
        rx="58"
        ry="12"
        fill="var(--garden-soil-shadow)"
        opacity="0.55"
      />
      <path
        d="M-15 0 C -12 -45 -11 -85 -20 -122 L 18 -122 C 10 -86 12 -44 20 0 Z"
        fill="var(--garden-trunk)"
      />
      <path
        d="M-10 -104 C -30 -130 -48 -152 -64 -174 M12 -108 C 30 -132 48 -150 66 -168 M-4 -118 C -4 -146 -2 -170 4 -194 M-22 -128 C -42 -136 -60 -140 -80 -140 M18 -126 C 40 -136 58 -140 78 -142"
        fill="none"
        stroke="var(--garden-trunk)"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <circle cx="-66" cy="-178" r="54" fill="var(--garden-tree-deep)" />
      <circle cx="68" cy="-174" r="54" fill="var(--garden-tree-deep)" />
      <circle cx="0" cy="-210" r="74" fill="var(--garden-tree-mid)" />
      <circle cx="-44" cy="-140" r="48" fill="var(--garden-tree-mid)" />
      <circle cx="46" cy="-136" r="48" fill="var(--garden-tree-mid)" />
      <circle cx="-26" cy="-234" r="44" fill="var(--garden-tree-mid)" />
      <circle cx="38" cy="-232" r="42" fill="var(--garden-tree-deep)" />
      <circle cx="-82" cy="-205" r="32" fill="var(--garden-tree-mid)" />
      <circle cx="84" cy="-200" r="32" fill="var(--garden-tree-mid)" />
      <circle cx="-10" cy="-182" r="52" fill="var(--garden-tree-mid)" />
      <circle cx="-52" cy="-220" r="26" fill="var(--garden-tree-light)" opacity="0.85" />
      <circle cx="30" cy="-252" r="28" fill="var(--garden-tree-light)" opacity="0.78" />
      <circle cx="74" cy="-194" r="22" fill="var(--garden-tree-light)" opacity="0.62" />
      {TREE_BLOSSOMS.map(([x, y, size, color], index) => (
        <Blossom
          key={index}
          x={x}
          y={y}
          size={size}
          color={BLOSSOM_COLORS[color]}
        />
      ))}
    </g>
  );
}

function LanternArt() {
  return (
    <g>
      <circle
        cx="22"
        cy="-52"
        r="39"
        fill="url(#garden-lantern-glow)"
        className="garden-lantern-glow"
      />
      <path
        d="M0 0 C -2 -22 2 -40 -1 -58 C -1 -68 8 -74 20 -72"
        fill="none"
        stroke="var(--garden-stem-dark)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M13 -66 C 15 -73 29 -73 31 -66 Z"
        fill="var(--garden-lantern-frame)"
      />
      <rect
        x="12"
        y="-67"
        width="20"
        height="27"
        rx="8"
        fill="var(--garden-lantern-glass)"
        stroke="var(--garden-lantern-frame)"
        strokeWidth="2"
      />
      <line
        x1="12"
        y1="-67"
        x2="32"
        y2="-67"
        stroke="var(--garden-lantern-frame)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <ellipse cx="22" cy="-53" rx="4.5" ry="6.5" fill="var(--garden-lantern-core)" />
      <path
        d="M10 -42 h24"
        stroke="var(--garden-lantern-frame)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </g>
  );
}

const MEADOW_BEDS = [
  {
    x: 112,
    y: 400,
    flowers: [
      { x: -16, height: 25, color: "var(--garden-pink)", size: 4.4, tilt: -3 },
      { x: 3, height: 34, color: "var(--garden-cream)", size: 4.6, tilt: 2, center: "var(--garden-amber)" },
      { x: 20, height: 22, color: "var(--garden-lavender)", size: 4.2, tilt: 4 },
    ],
  },
  {
    x: 252,
    y: 414,
    flowers: [
      { x: -18, height: 22, color: "var(--garden-coral)", size: 4.4, tilt: -2 },
      { x: 0, height: 31, color: "var(--garden-pink)", size: 4.6, tilt: 2 },
      { x: 17, height: 24, color: "var(--garden-cream)", size: 4.2, tilt: 3, center: "var(--garden-amber)" },
    ],
  },
  {
    x: 614,
    y: 407,
    flowers: [
      { x: -18, height: 24, color: "var(--garden-lavender)", size: 4.4, tilt: -3 },
      { x: 0, height: 33, color: "var(--garden-coral)", size: 4.6, tilt: 2 },
      { x: 18, height: 22, color: "var(--garden-cream)", size: 4.2, tilt: 4, center: "var(--garden-amber)" },
    ],
  },
  {
    x: 510,
    y: 420,
    flowers: [
      { x: -15, height: 21, color: "var(--garden-pink)", size: 4.2, tilt: -2 },
      { x: 4, height: 29, color: "var(--garden-cream)", size: 4.4, tilt: 2, center: "var(--garden-amber)" },
      { x: 21, height: 20, color: "var(--garden-coral)", size: 4, tilt: 4 },
    ],
  },
] as const;

function MeadowArt({ bedIndex }: { bedIndex: number }) {
  const bed = MEADOW_BEDS[bedIndex];
  return (
    <g>
      <path
        d="M-30 2 Q -26 -10 -22 -17 M28 2 Q 24 -9 20 -15"
        fill="none"
        stroke="var(--garden-leaf-mid)"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      {bed.flowers.map((flower, index) => (
        <Flower
          key={index}
          x={flower.x}
          height={flower.height}
          color={flower.color}
          size={flower.size}
          tilt={flower.tilt}
          center={"center" in flower ? flower.center : undefined}
        />
      ))}
    </g>
  );
}

function Butterfly({
  x,
  y,
  color,
  delay,
}: {
  x: number;
  y: number;
  color: string;
  delay: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <g className="garden-butterfly" style={{ animationDelay: `${delay}ms` }}>
        <g className="garden-butterfly-wings">
          <ellipse
            cx="-5"
            cy="-1"
            rx="6"
            ry="4"
            fill={color}
            transform="rotate(-28 -5 -1)"
          />
          <ellipse
            cx="5"
            cy="-1"
            rx="6"
            ry="4"
            fill={color}
            transform="rotate(28 5 -1)"
          />
          <ellipse
            cx="-4"
            cy="3"
            rx="4"
            ry="2.8"
            fill="var(--garden-cream)"
            transform="rotate(24 -4 3)"
          />
          <ellipse
            cx="4"
            cy="3"
            rx="4"
            ry="2.8"
            fill="var(--garden-cream)"
            transform="rotate(-24 4 3)"
          />
          <line
            x1="0"
            y1="-2"
            x2="0"
            y2="4"
            stroke="var(--garden-stem-dark)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      </g>
    </g>
  );
}

const STARS = [
  [74, 58, 1.2],
  [148, 112, 1],
  [238, 44, 1.4],
  [312, 78, 1],
  [392, 42, 1.2],
  [476, 96, 1],
  [548, 54, 1.3],
  [598, 126, 1],
  [704, 46, 1.2],
  [434, 142, 1],
  [176, 156, 1.1],
  [278, 148, 1],
  [666, 166, 1],
] as const;

const SOIL_SPECKS = [
  [92, 380, 2],
  [168, 408, 2.4],
  [214, 364, 1.8],
  [366, 402, 2.2],
  [418, 378, 1.8],
  [584, 400, 2.2],
  [652, 382, 1.8],
  [700, 414, 2.2],
  [300, 432, 2],
  [472, 430, 1.8],
] as const;

export default function FocusGarden({ sessions }: { sessions: FocusSession[] }) {
  const garden = buildGarden(sessions);
  const stage = (id: GardenStageId) =>
    garden.stages.find((item) => item.id === id);

  const sprout = stage("sprout");
  const wildflowers = stage("wildflowers");
  const fern = stage("fern");
  const youngTree = stage("youngTree");
  const stones = stage("stones");
  const pond = stage("pond");
  const blossomTree = stage("blossomTree");
  const lanterns = stage("lanterns");
  const meadow = stage("meadow");

  const nextText = garden.nextStage
    ? `${garden.nextStage.title} in ${plural(garden.sessionsToNext, "more session")}`
    : garden.isFullBloom
      ? "Every corner is in full bloom."
      : `Full bloom in ${plural(garden.sessionsToNext, "more session")}`;

  return (
    <section className="garden" aria-labelledby="garden-title">
      <div className="garden-head">
        <div className="garden-head-copy">
          <p className="garden-eyebrow">Focus Garden</p>
          <h2 id="garden-title">What your focus has grown</h2>
          <p className="garden-lead">
            {garden.completed === 0
              ? "Every finished focus session plants something new."
              : "Every finished focus session helps this little patch grow."}
          </p>
        </div>
        <div className="garden-tally" aria-live="polite">
          <span className="garden-tally-value">{garden.completed}</span>
          <span className="garden-tally-label">
            {plural(garden.completed, "focus session")} grown
          </span>
        </div>
      </div>

      <div className="garden-scene">
        <svg
          viewBox="0 0 760 440"
          role="img"
          aria-labelledby="garden-svg-title garden-svg-desc"
          className="garden-art"
        >
          <title id="garden-svg-title">Focus garden</title>
          <desc id="garden-svg-desc">
            {garden.completed === 0
              ? "An empty garden bed waiting for a first focus session."
              : `A growing garden illustration shaped by ${plural(garden.completed, "completed focus session")}.`}
          </desc>
          <defs>
            <linearGradient id="garden-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--garden-sky-top)" />
              <stop offset="1" stopColor="var(--garden-sky-bottom)" />
            </linearGradient>
            <radialGradient id="garden-orb-glow">
              <stop offset="0" stopColor="var(--garden-orb)" stopOpacity="0.55" />
              <stop offset="1" stopColor="var(--garden-orb)" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="garden-ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--garden-ground-top)" />
              <stop offset="1" stopColor="var(--garden-ground-bottom)" />
            </linearGradient>
            <radialGradient id="garden-lantern-glow">
              <stop offset="0" stopColor="var(--garden-lantern-glow)" stopOpacity="0.6" />
              <stop offset="1" stopColor="var(--garden-lantern-glow)" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect width="760" height="440" fill="url(#garden-sky)" />
          <g className="garden-stars" aria-hidden="true">
            {STARS.map(([cx, cy, r], index) => (
              <circle key={index} cx={cx} cy={cy} r={r} fill="var(--garden-star)" />
            ))}
          </g>
          <circle cx="640" cy="88" r="92" fill="url(#garden-orb-glow)" />
          <circle cx="640" cy="88" r="34" fill="var(--garden-orb)" />
          <circle cx="628" cy="78" r="9" fill="var(--garden-orb-soft)" opacity="0.65" />

          <g className="garden-clouds" aria-hidden="true">
            <g transform="translate(120 82)" opacity="0.42">
              <ellipse cx="0" cy="0" rx="34" ry="13" fill="var(--garden-cloud)" />
              <ellipse cx="26" cy="-7" rx="27" ry="16" fill="var(--garden-cloud)" />
              <ellipse cx="54" cy="1" rx="31" ry="12" fill="var(--garden-cloud)" />
            </g>
            <g transform="translate(458 62)" opacity="0.28">
              <ellipse cx="0" cy="0" rx="30" ry="11" fill="var(--garden-cloud)" />
              <ellipse cx="25" cy="-6" rx="24" ry="14" fill="var(--garden-cloud)" />
              <ellipse cx="49" cy="0" rx="27" ry="10" fill="var(--garden-cloud)" />
            </g>
          </g>

          <path
            d="M0 292 C 90 250 170 260 250 282 C 330 250 430 235 520 275 C 600 255 690 255 760 280 L760 440 L0 440 Z"
            fill="var(--garden-hill-far)"
          />
          <path
            d="M0 330 C 110 300 200 310 300 322 C 400 300 500 300 600 320 C 680 305 720 310 760 318 L760 440 L0 440 Z"
            fill="var(--garden-hill-mid)"
          />
          <path
            d="M0 352 C 120 330 230 338 360 348 C 500 336 640 336 760 348 L760 440 L0 440 Z"
            fill="url(#garden-ground)"
          />
          <path
            d="M330 440 C 350 405 365 382 420 357 C 447 345 474 348 486 363 C 462 389 420 416 400 440 Z"
            fill="var(--garden-path)"
            opacity="0.32"
          />
          <g opacity="0.55" aria-hidden="true">
            {SOIL_SPECKS.map(([cx, cy, r], index) => (
              <circle key={index} cx={cx} cy={cy} r={r} fill="var(--garden-soil-speck)" />
            ))}
          </g>

          {blossomTree ? (
            <GardenLayer x={210} y={340} stage={blossomTree}>
              <BlossomTreeArt />
            </GardenLayer>
          ) : null}
          {youngTree ? (
            <GardenLayer x={595} y={336} stage={youngTree}>
              <YoungTreeArt />
            </GardenLayer>
          ) : null}
          {lanterns ? (
            <>
              <GardenLayer x={96} y={356} stage={lanterns} delay={0}>
                <LanternArt />
              </GardenLayer>
              <GardenLayer x={472} y={350} stage={lanterns} delay={110}>
                <LanternArt />
              </GardenLayer>
              <GardenLayer x={708} y={362} stage={lanterns} delay={220}>
                <LanternArt />
              </GardenLayer>
            </>
          ) : null}
          {pond ? (
            <GardenLayer x={548} y={380} stage={pond}>
              <PondArt />
            </GardenLayer>
          ) : null}
          {stones ? (
            <GardenLayer x={458} y={426} stage={stones}>
              <StonesArt />
            </GardenLayer>
          ) : null}
          {fern ? (
            <GardenLayer x={672} y={376} stage={fern}>
              <FernArt />
            </GardenLayer>
          ) : null}
          {wildflowers ? (
            <GardenLayer x={392} y={378} stage={wildflowers}>
              <WildflowersArt />
            </GardenLayer>
          ) : null}
          {sprout ? (
            <GardenLayer x={318} y={376} stage={sprout}>
              <SproutArt />
            </GardenLayer>
          ) : null}
          {meadow ? (
            <>
              {MEADOW_BEDS.map((bed, index) => (
                <GardenLayer
                  key={index}
                  x={bed.x}
                  y={bed.y}
                  stage={meadow}
                  delay={index * 90}
                >
                  <MeadowArt bedIndex={index} />
                </GardenLayer>
              ))}
              <Butterfly x={340} y={244} color="var(--garden-coral)" delay={0} />
              <Butterfly x={520} y={300} color="var(--garden-lavender)" delay={900} />
              <Butterfly x={650} y={236} color="var(--garden-cream)" delay={1800} />
            </>
          ) : null}

          {garden.completed === 0 ? (
            <g className="garden-seed" aria-hidden="true" transform="translate(380 378)">
              <ellipse cx="0" cy="2" rx="30" ry="8" fill="var(--garden-soil-shadow)" opacity="0.5" />
              <ellipse cx="0" cy="-1" rx="21" ry="5" fill="var(--garden-soil-mound)" />
              <ellipse cx="0" cy="-6" rx="4.5" ry="6" fill="var(--garden-seed)" transform="rotate(18)" />
              <path
                d="M10 -22 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 l4 -2 Z"
                fill="var(--garden-orb)"
                opacity="0.7"
              />
            </g>
          ) : null}
        </svg>

        {garden.completed === 0 ? (
          <div className="garden-empty">
            <div className="garden-empty-card">
              <p className="garden-empty-title">Your garden is waiting</p>
              <p className="garden-empty-copy">
                Finish one focus session to plant your first sprout.
              </p>
              <Link href="/" className="garden-cta">
                Start focusing
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      <div className="garden-foot">
        <p className="garden-latest">
          {garden.latestStage ? (
            <>
              Latest growth <strong>{garden.latestStage.title}</strong>
            </>
          ) : (
            "A quiet patch of soil, ready for you."
          )}
        </p>
        <p className="garden-next" aria-live="polite">
          {nextText}
        </p>
      </div>
    </section>
  );
}
