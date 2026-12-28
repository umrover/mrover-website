import { useEffect, useRef } from "react";
import type { CSSProperties, ReactNode, Ref } from "react";
import * as THREE from "three";
import { groundHeight } from "@/components/scene/shared/marsTerrain";
import type { Mission } from "@/components/scene/mission/mission";
import {
  ASTRONAUT,
  BASE_STATION,
  distanceAtX,
  DRONE_FIND,
  ROCKS,
  routeSamples,
  WAYPOINT,
} from "@/components/scene/mission/missionWorld";
import { presenceOf, progressOf } from "@/components/scene/mission/shots";
import { LaptopDeck } from "./LaptopDeck";
import "./baseStationGui.css";

const METRES_PER_DEGREE = 111_320;
// The University Rover Challenge site, the Mars Desert Research Station.
const ORIGIN = { latitude: 38.4064, longitude: -110.7919 };
const LONGITUDE_SCALE = METRES_PER_DEGREE * Math.cos((ORIGIN.latitude * Math.PI) / 180);
const latitudeAt = (z: number): number => ORIGIN.latitude - z / METRES_PER_DEGREE;
const longitudeAt = (x: number): number => ORIGIN.longitude + x / LONGITUDE_SCALE;

const MAP = { x: 16, z: -6.4, width: 18, height: 12.8 };
const DRIVEN_POINTS = routeSamples(distanceAtX(4), distanceAtX(WAYPOINT.x));
const NEXT_POINTS = routeSamples(distanceAtX(WAYPOINT.x), distanceAtX(ASTRONAUT.x + 3));
const DRIVEN = DRIVEN_POINTS.map(({ x, z }, i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${z.toFixed(2)}`).join("");

const COURSE = [
  { name: "Astronaut 1", x: ASTRONAUT.x, z: ASTRONAUT.y, isDrone: false },
  { name: "Drone drop", x: DRONE_FIND.x, z: DRONE_FIND.z, isDrone: true },
];

const WHEELS = [
  { name: "Front L", current: 2.1 },
  { name: "Front R", current: 2.24 },
  { name: "Mid L", current: 1.86 },
  { name: "Mid R", current: 1.9 },
  { name: "Rear L", current: 2.31 },
  { name: "Rear R", current: 2.2 },
];
const JOINTS = [
  { name: "Gripper", position: 0.02, current: 0.12 },
  { name: "DE Roll", position: 0.41, current: 0.31 },
  { name: "DE Pitch", position: -0.62, current: 0.44 },
  { name: "Joint C", position: 1.18, current: 1.92 },
  { name: "Joint B", position: -0.74, current: 2.81 },
  { name: "Joint A", position: 0.12, current: 0.36 },
];

// Bootstrap Icons (MIT), the set the real GUI uses.
const ICONS = {
  lock: "M8 0a4 4 0 0 1 4 4v2.05a2.5 2.5 0 0 1 2 2.45v5a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 2 13.5v-5a2.5 2.5 0 0 1 2-2.45V4a4 4 0 0 1 4-4m0 1a3 3 0 0 0-3 3v2h6V4a3 3 0 0 0-3-3",
  reset:
    "M8 3a5 5 0 1 1-4.546 2.914.5.5 0 0 0-.908-.417A6 6 0 1 0 8 2zM8 4.466V.534a.25.25 0 0 0-.41-.192L5.23 2.308a.25.25 0 0 0 0 .384l2.36 1.966A.25.25 0 0 0 8 4.466",
  moon: "M6 .278a.77.77 0 0 1 .08.858 7.2 7.2 0 0 0-.878 3.46c0 4.021 3.278 7.277 7.318 7.277q.792-.001 1.533-.16a.79.79 0 0 1 .81.316.73.73 0 0 1-.031.893A8.35 8.35 0 0 1 8.344 16C3.734 16 0 12.286 0 7.71 0 4.266 2.114 1.312 5.124.06A.75.75 0 0 1 6 .278",
  bell: "M8 16a2 2 0 0 0 2-2H6a2 2 0 0 0 2 2m.995-14.901a1 1 0 1 0-1.99 0A5 5 0 0 0 3 6c0 1.098-.5 6-2 7h14c-1.5-1-2-5.902-2-7 0-2.42-1.72-4.44-4.005-4.901",
  chevron:
    "M1.646 4.646a.5.5 0 0 1 .708 0L8 10.293l5.646-5.647a.5.5 0 0 1 .708.708l-6 6a.5.5 0 0 1-.708 0l-6-6a.5.5 0 0 1 0-.708",
  eye: "M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8M1.173 8a13 13 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5s3.879 1.168 5.168 2.457A13 13 0 0 1 14.828 8q-.086.13-.195.288c-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5s-3.879-1.168-5.168-2.457A13 13 0 0 1 1.172 8zM8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0",
  info: "M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16m.93-9.412-2.29.287-.082.38.45.083c.294.07.352.176.288.469l-.738 3.468c-.194.897.105 1.319.808 1.319.545 0 1.178-.252 1.465-.598l.088-.416c-.2.176-.492.246-.686.246-.275 0-.375-.193-.304-.533zM9 4.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0",
  checked:
    "M2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2zm10.03 4.97a.75.75 0 0 1 .011 1.05l-3.992 4.99a.75.75 0 0 1-1.08.02L4.324 8.384a.75.75 0 1 1 1.06-1.06l2.094 2.093 3.473-4.425a.75.75 0 0 1 1.08-.022z",
  unchecked:
    "M14 1a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zM2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2z",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className="gui-icon">
      <path d={ICONS[name]} />
    </svg>
  );
}

// Same padding rules as formatNumber in the real GUI: leading zeros and plus signs are dimmed.
function padded(value: number, digits: number, decimals: number, isSigned = false): [dim: string, bright: string] {
  const fixed = Math.abs(value).toFixed(decimals);
  const zeros = "0".repeat(Math.max(0, digits - fixed.split(".")[0].length));
  if (!isSigned) return [zeros, fixed];
  return value < 0 ? [`-${zeros}`, fixed] : [`+${zeros}`, fixed];
}

interface FigureProps {
  value?: number;
  digits?: number;
  decimals?: number;
  isSigned?: boolean;
  live?: string;
}

function Figure({ value = 0, digits = 3, decimals = 2, isSigned, live }: FigureProps) {
  const [dim, bright] = padded(value, digits, decimals, isSigned);
  return (
    <span data-figure={live}>
      <span className="gui-dim">{dim}</span>
      <span>{bright}</span>
    </span>
  );
}

const Dot = () => <span className="gui-dot" />;

function Island({
  area,
  title,
  status,
  children,
}: {
  area: string;
  title?: string;
  status?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="gui-island" style={{ gridArea: area }}>
      {title && (
        <div className="gui-head">
          <p className="gui-title">{title}</p>
          {status}
        </div>
      )}
      {children}
    </div>
  );
}

function Column({ title, isWideOnly, children }: { title: string; isWideOnly?: boolean; children: ReactNode }) {
  return (
    <div className="gui-column" data-wide={isWideOnly || undefined}>
      <p className="gui-column-title">{title}</p>
      {children}
    </div>
  );
}

function Reading({ label, unit, children }: { label?: string; unit?: string; children: ReactNode }) {
  return (
    <p className="gui-reading">
      {label && <span className="gui-muted">{label}</span>}
      <span className="gui-value">{children}</span>
      {unit && <span className="gui-muted gui-unit">{unit}</span>}
    </p>
  );
}

type Tone = "success" | "danger" | "info" | "primary";

const Button = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className="gui-button" data-tone={tone}>
    {children}
  </span>
);

function StateTable({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  const style: CSSProperties = {
    gridTemplateColumns: `minmax(max-content, 1fr) repeat(${columns.length - 1}, minmax(max-content, 1fr))`,
  };
  return (
    <div className="gui-table" style={style}>
      {columns.map((column) => (
        <span key={column} className="gui-table-head">
          {column}
        </span>
      ))}
      {rows.flatMap((cells, row) =>
        cells.map((cell, column) => (
          <span key={`${row}-${columns[column]}`} data-first={column === 0 || undefined}>
            {cell}
          </span>
        )),
      )}
    </div>
  );
}

// The drawing of the gamepad-display package in its horizontal layout.
function Gamepad() {
  return (
    <svg viewBox="0 0 333 60" className="gui-gamepad">
      {[115, 165].map((x) => (
        <g key={x}>
          <rect x={x} y="5" width="40" height="10" rx="2" />
          <rect x={x} y="20" width="40" height="15" rx="2" />
          <circle cx={x === 115 ? 145 : 175} cy="50" r="5" />
        </g>
      ))}
      {[30, 240].map((x) => (
        <g key={x}>
          <circle cx={x} cy="30" r="23" stroke="#dee2e6" />
          <circle cx={x} cy="30" r="12" />
        </g>
      ))}
      <path d="M75 10h12v15h15v12H87v15H75V37H60V25h15zM75 25h12v12H75z" strokeLinejoin="round" />
      {(
        [
          ["A", 298, 48],
          ["B", 316, 30],
          ["X", 280, 30],
          ["Y", 298, 12],
        ] as const
      ).map(([label, x, y]) => (
        <g key={label}>
          <circle cx={x} cy={y} r="10" />
          <text x={x} y={y + 3.5}>
            {label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function paintMap(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const image = context.createImageData(width, height);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const x = MAP.x + ((column + 0.5) / width) * MAP.width;
      const z = MAP.z + ((row + 0.5) / height) * MAP.height;
      const here = groundHeight(x, z);
      const slope = groundHeight(x + 0.15, z) - here + (groundHeight(x, z + 0.15) - here) * 1.4;
      const isRock = ROCKS.some((rock) => Math.hypot(rock.x - x, rock.z - z) < rock.radius);
      const stain = Math.sin(x * 0.55 + 2 * Math.sin(z * 0.4)) * 14 + Math.sin(z * 1.3 + x * 0.8) * 7;
      const grain = ((column * 73 + row * 151) % 17) - 8;
      const light = isRock ? -75 : slope * 900 + here * 130 + stain + grain * 0.6;
      image.data.set([176 + light, 141 + light * 0.92, 116 + light * 0.82, 255], (row * width + column) * 4);
    }
  }
  context.putImageData(image, 0, 0);
}

const SLIDE_SPEED = 7.5;

export interface GuiHandle {
  update: (mission: Mission, speed: number, delta: number) => void;
}

interface BaseStationGuiProps {
  handle: Ref<GuiHandle>;
  panel: Ref<HTMLDivElement>;
}

// The Delivery view of teleoperation/basestation_gui in its dark theme. BaseStationView draws the 3D island behind it.
export function BaseStationGui({ handle, panel }: BaseStationGuiProps) {
  const root = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const rover = useRef<SVGGElement>(null);
  const track = useRef<SVGPolylineElement>(null);
  const stick = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (map.current) paintMap(map.current);
  }, []);

  useEffect(() => {
    const figures = new Map<string, Element>();
    root.current?.querySelectorAll<HTMLElement>("[data-figure]").forEach((element) => {
      if (element.dataset.figure) figures.set(element.dataset.figure, element);
    });
    const show = (name: string, value: number, digits: number, decimals: number, isSigned = false): void => {
      const [dim, bright] = figures.get(name)?.children ?? [];
      const texts = padded(value, digits, decimals, isSigned);
      [dim, bright].forEach((element, i) => {
        if (element && element.textContent !== texts[i]) element.textContent = texts[i];
      });
    };
    let pull = 0;
    let shown = 0;
    const update: GuiHandle["update"] = (mission, speed, delta) => {
      if (!root.current) return;
      const arrived = THREE.MathUtils.smoothstep(progressOf(mission.timeline, "teleoperation"), 0.05, 0.8);
      const staying = THREE.MathUtils.smoothstep(presenceOf(mission.timeline, "teleoperation"), 0.5, 1);
      // Eased twice in real time, so a fast scroll still slides the screen in from a soft start.
      pull = THREE.MathUtils.damp(pull, Math.min(arrived, staying), SLIDE_SPEED, delta);
      shown = THREE.MathUtils.damp(shown, pull, SLIDE_SPEED, delta);
      root.current.style.visibility = shown > 0.001 ? "visible" : "hidden";
      const stages = { "--slide": [0, 0.3], "--open": [0.15, 0.7], "--lit": [0.7, 0.85] };
      Object.entries(stages).forEach(([name, [from, to]]) =>
        root.current?.style.setProperty(name, THREE.MathUtils.smoothstep(shown, from, to).toFixed(4)),
      );
      root.current.toggleAttribute("data-lit", shown > 0.7);
      if (shown <= 0.001) return;
      const { x, z, yaw } = mission.pose;
      const { x: qx, y: qy, z: qz, w: qw } = mission.tilt;
      show("latitude", latitudeAt(z), 3, 6);
      show("longitude", Math.abs(longitudeAt(x)), 3, 6);
      show("yaw", ((yaw * -180) / Math.PI + 450) % 360, 3, 0);
      show("pitch", (Math.asin(2 * (qw * qz + qx * qy)) * 180) / Math.PI, 3, 0);
      show("roll", (2 * Math.atan2(qx, qw) * 180) / Math.PI, 3, 0);
      show("speed", speed, 2, 2);
      WHEELS.forEach(({ name, current }, i) => {
        show(`velocity:${name}`, speed * (1 + 0.012 * Math.sin(i * 2.4)), 3, 2, true);
        show(`current:${name}`, current * Math.min(1, 0.15 + speed), 3, 2, true);
      });
      stick.current?.setAttribute("cy", String(-38 * Math.min(speed, 1)));
      rover.current?.setAttribute("transform", `translate(${x} ${z}) rotate(${(-yaw * 180) / Math.PI})`);
      const passed = NEXT_POINTS.filter((point) => point.x < x).map((point) => `${point.x},${point.z}`);
      track.current?.setAttribute("points", [...passed, `${x},${z}`].join(" "));
    };
    const api: GuiHandle = { update };
    if (typeof handle === "function") handle(api);
    else if (handle) handle.current = api;
  }, [handle]);

  return (
    <div ref={root} style={{ visibility: "hidden" }} className="gui">
      <div className="laptop">
        <LaptopDeck />
        <div className="laptop-lid">
          <div className="laptop-cover" />
          <div className="gui-screen">
            <div className="gui-bar">
              <p className="gui-page">Delivery Mission</p>
              <span className="gui-box gui-wide">
                <Icon name="moon" />
              </span>
              <span className="gui-box gui-wide">
                <span className="gui-button gui-button-icon" data-tone="danger">
                  <Icon name="lock" />
                </span>
                <span className="gui-button gui-button-icon">
                  <Icon name="reset" />
                </span>
                <span className="gui-muted">Grid</span>
              </span>
              <span className="gui-box gui-stack gui-wide ml-auto">
                <b className="gui-muted">jetson</b>
                <span>
                  <Figure value={8} digits={4} decimals={0} />
                  <span className="gui-muted">ms</span>
                </span>
              </span>
              <span className="gui-topics">
                {["lat", "arm", "drv", "cha", "nav"].map((topic, i) => (
                  <span key={topic} className="gui-box gui-stack items-center">
                    <b>{topic}</b>
                    <span className="flex gap-[0.5em]">
                      <i className="gui-dot" data-tone={i < 3 ? "success" : "idle"} />
                      <i className="gui-dot" data-tone="danger" />
                    </span>
                  </span>
                ))}
              </span>
              <span className="gui-box gui-stack gui-wide">
                <span>
                  <b className="text-[#40a02b]">TX</b> <Figure value={42} digits={4} decimals={0} /> /s{" "}
                  <Figure value={3.12} digits={4} /> KB/s
                </span>
                <span>
                  <b className="text-[#d20f39]">RX</b> <Figure value={96} digits={4} decimals={0} /> /s{" "}
                  <Figure value={14.08} digits={4} /> KB/s
                </span>
              </span>
              <span className="gui-box gui-wide">
                <Icon name="bell" />
              </span>
            </div>

            <div className="gui-grid">
              <div ref={panel} className="gui-hole">
                <div className="gui-tools">
                  <span className="gui-tool">
                    Orbit <Icon name="chevron" />
                  </span>
                  <span className="gui-tool">
                    <Icon name="reset" />
                  </span>
                  <span className="gui-tool ml-auto">Cost Map</span>
                  <span className="gui-tool">
                    <Icon name="eye" />
                  </span>
                </div>
              </div>

              <Island area="odometry">
                <div className="gui-odometry">
                  <Column title="Rover">
                    <Reading unit="N">
                      <Figure live="latitude" />
                    </Reading>
                    <Reading unit="W">
                      <Figure live="longitude" />
                    </Reading>
                    <Reading unit="m">1376.4</Reading>
                  </Column>
                  <Column title="Base" isWideOnly>
                    <Reading unit="N">
                      <Figure value={latitudeAt(BASE_STATION.z)} decimals={6} />
                    </Reading>
                    <Reading unit="W">
                      <Figure value={Math.abs(longitudeAt(BASE_STATION.x))} decimals={6} />
                    </Reading>
                  </Column>
                  <Column title="Orient.">
                    {["Yaw", "Pitch", "Roll"].map((axis) => (
                      <Reading key={axis} label={axis.slice(0, 3)} unit="°">
                        <Figure live={axis.toLowerCase()} decimals={0} />
                      </Reading>
                    ))}
                  </Column>
                  <Column title="Fix">
                    <Reading label="Rov">
                      <Dot />
                    </Reading>
                    <Reading label="Drn">
                      <Dot />
                    </Reading>
                  </Column>
                  <Column title="IMU" isWideOnly>
                    {["Mag", "Gyr", "Acc"].map((sensor) => (
                      <Reading key={sensor} label={sensor}>
                        <Dot />
                      </Reading>
                    ))}
                  </Column>
                  <Column title="Vel">
                    <Reading unit="m/s">
                      <Figure live="speed" digits={2} />
                    </Reading>
                    <Reading unit="°/s">
                      <Figure digits={2} />
                    </Reading>
                  </Column>
                </div>
              </Island>

              <Island area="arm" title="Arm Controls" status={<Dot />}>
                <div className="gui-modes">
                  {["Disabled", "Throttle", "IK Pos", "IK Vel"].map((mode) => (
                    <span key={mode} data-active={mode === "IK Pos" || undefined}>
                      {mode}
                    </span>
                  ))}
                </div>
                <Gamepad />
              </Island>

              <Island area="gimbal" title="Gimbal Controls" status={<Dot />}>
                {[
                  { axis: "Pitch", degrees: -15 },
                  { axis: "Yaw", degrees: 30 },
                ].map(({ axis, degrees }) => (
                  <div key={axis} className="gui-gimbal">
                    <p>
                      <span className="gui-label">{axis}</span>
                      <b>{degrees}°</b>
                    </p>
                    <div>
                      {["-10", "-5", "-1", "+1", "+5", "+10"].map((step) => (
                        <span key={step}>{step}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </Island>

              <Island area="drive" title="Drive Controls" status={<Dot />}>
                <svg viewBox="-42 -42 84 102" className="gui-joystick">
                  <circle r="40" stroke="#495057" strokeWidth="2" />
                  <line y1="40" y2="-40" stroke="#adb5bd" strokeWidth="1.5" strokeDasharray="3 3" />
                  <circle ref={stick} r="8" fill="#adb5bd" />
                  <rect x="-40" y="52" width="80" height="6" rx="3" stroke="#495057" strokeWidth="2" />
                  <rect x="-40" y="52" width="52" height="6" rx="3" fill="#adb5bd" />
                </svg>
              </Island>

              <Island area="joints" title="Arm State" status={<Icon name="info" />}>
                <StateTable
                  columns={["Joint", "State", "Err", "Pos", "Vel", "Cur"]}
                  rows={JOINTS.map(({ name, position, current }) => [
                    name,
                    "POS",
                    "None",
                    <Figure value={position} isSigned />,
                    <Figure isSigned />,
                    <Figure value={current} isSigned />,
                  ])}
                />
              </Island>

              <Island area="wheels" title="Drive State" status={<Icon name="info" />}>
                <StateTable
                  columns={["Wheel", "State", "Err", "Vel", "Cur"]}
                  rows={WHEELS.map(({ name }) => [
                    name,
                    "RUN",
                    "None",
                    <Figure live={`velocity:${name}`} isSigned />,
                    <Figure live={`current:${name}`} isSigned />,
                  ])}
                />
              </Island>

              <div className="gui-island gui-map">
                <canvas ref={map} width="180" height="128" />
                <svg viewBox={`${MAP.x} ${MAP.z} ${MAP.width} ${MAP.height}`} preserveAspectRatio="xMidYMid slice">
                  {COURSE.map(({ name, x, z, isDrone }) => (
                    <g key={name}>
                      <circle cx={x} cy={z} r="5" fill="#3b82f614" stroke="#3b82f6" strokeWidth="0.04" />
                      <path
                        transform={`translate(${x} ${z}) scale(0.022) translate(-32 -56)`}
                        d="M32 8C20 8 12 16 12 28C12 40 32 56 32 56C32 56 52 40 52 28C52 16 44 8 32 8Z"
                        fill={isDrone ? "#06b6d4" : "#ef4444"}
                        stroke="#000"
                        strokeWidth="3"
                      />
                      <circle cx={x} cy={z - 0.62} r="0.18" fill="#fff" />
                    </g>
                  ))}
                  <path d={DRIVEN} fill="none" stroke="blue" strokeWidth="0.08" />
                  <polyline ref={track} fill="none" stroke="blue" strokeWidth="0.08" />
                  <g ref={rover}>
                    <circle r="0.5" fill="#fff" stroke="#000" strokeWidth="0.08" />
                    <path d="M0.36 0L-0.26 0.26L-0.11 0L-0.26 -0.26Z" />
                  </g>
                </svg>
                <div className="gui-zoom">
                  <span>+</span>
                  <span>-</span>
                </div>
                <div className="gui-tools justify-end">
                  <span className="gui-tool">
                    Online <Icon name="checked" />
                  </span>
                  <span className="gui-tool">
                    Follow Rover <Icon name="unchecked" />
                  </span>
                  <span className="gui-tool">
                    Radius <Icon name="checked" />
                  </span>
                  <span className="gui-tool">
                    Center <Icon name="chevron" />
                  </span>
                  <span className="gui-tool">
                    Zoom <Icon name="chevron" />
                  </span>
                </div>
                <span className="gui-scale">2 m</span>
              </div>

              <Island area="course">
                <div className="gui-course">
                  <div>
                    <p className="gui-section gui-title">Course Planning</p>
                    <Button tone="success">Drop Waypoint at Rover</Button>
                    <Button tone="info">Add Drone Position</Button>
                    <div className="gui-form">
                      <p>
                        <span className="gui-label">Name:</span>
                        <span className="gui-input">Waypoint</span>
                      </p>
                      <p>
                        {["N", "W"].map((hemisphere) => (
                          <span key={hemisphere} className="gui-input" data-unit={hemisphere}>
                            0
                          </span>
                        ))}
                      </p>
                      <Button tone="success">Add Waypoint</Button>
                    </div>
                    <p className="gui-section gui-title">Path Recording</p>
                    <p className="gui-record">
                      <span className="gui-label">Rover Telemetry</span>
                      <Button tone="success">Start</Button>
                    </p>
                  </div>
                  <div>
                    <p className="gui-section gui-title">
                      Current Course <Button tone="danger">Clear</Button>
                    </p>
                    <div className="gui-list">
                      {COURSE.map(({ name, x, z, isDrone }, i) => (
                        <div key={name} data-drone={isDrone || undefined}>
                          <p>
                            <b>{name}</b>
                            <span className="gui-label">#{i}</span>
                          </p>
                          <p className="gui-coordinates">
                            <b>{latitudeAt(z).toFixed(5)}</b> N <span>|</span> <b>{longitudeAt(x).toFixed(5)}</b> W
                          </p>
                          <p>
                            <Button tone="primary">Find</Button>
                            <Button tone="info">Search</Button>
                            <Button tone="danger">Delete</Button>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </Island>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
