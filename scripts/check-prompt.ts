import { buildFanProject } from "../prisma/fan-data";
import { lockedElementsBlock } from "../src/lib/locked-elements";
import {
  BASE_EDIT_INSTRUCTION,
  STRUCTURAL_LOCKS,
  UNIVERSAL_CONSTRAINTS,
  buildGenerationRequest,
  structuralLockConstraint,
} from "../src/server/image-gen/prompt";

const project = buildFanProject();

function expect(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

function scheme(key: string) {
  const found = project.schemes.find((item) => item.key === key);
  if (!found) throw new Error(`missing scheme ${key}`);
  return found;
}

const promptFor = (key: string) => buildGenerationRequest(project, scheme(key)).prompt;

expect(STRUCTURAL_LOCKS.length === 6, "six structural locks");
for (const lock of [
  "sliding doors",
  "sliding windows",
  "hallway door openings",
  "kitchen door openings",
  "ceiling height",
  "camera viewpoint",
]) {
  expect(STRUCTURAL_LOCKS.includes(lock as (typeof STRUCTURAL_LOCKS)[number]), `lock list contains ${lock}`);
}

const lockLine = structuralLockConstraint();
expect(lockLine.includes("Do not add a sliding door"), "locks forbid adding a sliding door");
expect(lockLine.includes("hallway door opening"), "locks name hallway openings");
expect(lockLine.includes("kitchen door opening"), "locks name kitchen openings");
expect(lockLine.includes("only when the element is already present"), "locks apply only when present");
expect(!/(?:^|[.]\s*)Add a sliding door/i.test(lockLine), "lock sentence does not request a new sliding door");

for (const line of [
  "Never move, add, or resize windows.",
  "Do not preset whether a scheme includes a television.",
  "never on a window or in a wet spot",
  "never let it block or replace any window",
  "Anything the requirements and the selected scheme do not explicitly ask to change keeps the house's structure as it is.",
]) {
  expect(UNIVERSAL_CONSTRAINTS.some((item) => item.includes(line)), `universal constraint includes: ${line}`);
}

const keys = ["open", "wetroom", "alcove", "panel"] as const;
const lockedBlock = lockedElementsBlock(project.lockedElements);
expect(lockedBlock, "fan project has a locked-elements block");
expect(project.lockedElements.some((lock) => lock.label === "窗 / window"), "fan locks the window");
expect(project.lockedElements.some((lock) => lock.label === "墙 / walls"), "fan locks the walls");
for (const key of keys) {
  const prompt = promptFor(key);
  expect(prompt.startsWith(BASE_EDIT_INSTRUCTION), `${key} starts with the edit-the-photo rule`);
  const lockedAt = prompt.indexOf("LOCKED ELEMENTS:");
  const schemeAt = prompt.indexOf("Selected scheme:");
  expect(lockedAt > 0 && lockedAt < schemeAt, `${key} lists locked elements above the scheme`);
  expect(prompt.includes(lockedBlock!), `${key} includes the shared lock block`);
  expect(prompt.includes("must not move, resize, or change shape"), `${key} locks shape`);
  expect(prompt.includes("override any scheme instruction"), `${key} locks override the scheme`);
  expect(prompt.includes("Hard constraints:"), `${key} has a hard-constraint section`);
  expect(prompt.includes(`Selected scheme:`), `${key} names the selected scheme`);
  expect(prompt.includes(scheme(key).name), `${key} names ${scheme(key).name}`);
  for (const line of UNIVERSAL_CONSTRAINTS) {
    expect(prompt.includes(line), `${key} includes universal constraint`);
  }
  expect(prompt.includes("70 inches wide"), `${key} states the 70-inch back wall`);
  expect(prompt.includes("high on the right side of the back wall"), `${key} keeps the window on the right`);
  expect(prompt.includes("All dimensions in this project are inches."), `${key} states inches`);
  expect(prompt.includes("standard 60-inch tub"), `${key} states the 60-inch tub`);
  expect(prompt.includes("shows no sliding door"), `${key} does not invent a sliding door for this bathroom`);
  expect(!prompt.includes("嵌入式"), `${key} does not preset a wall television`);
  expect(!/must include a television|add a wall television|require a television/i.test(prompt), `${key} does not require a television`);
}

for (const key of keys) {
  const prompt = promptFor(key);
  expect(prompt.includes("Fixed window:"), `${key} states the fixed window`);
  expect(prompt.includes("high on the RIGHT side of the 70-inch back wall"), `${key} keeps that window on the right`);
  expect(prompt.includes("Do not add a window, door, skylight"), `${key} forbids new openings`);
}

const alcove = promptFor("alcove");
expect(alcove.includes("Selected scheme: 方形浴缸 (alcove)"), "alcove label keeps the key");
expect(alcove.includes("square soaking tub"), "alcove is a square soaking tub");
expect(alcove.includes("flat tub-deck platform on its right"), "alcove deck is on the right of the tub");
expect(alcove.includes("spans the full 70-inch back wall"), "alcove spans the back wall");
expect(alcove.includes("Do not add a short wall or a stub wall on either side"), "alcove has no stub wall");
expect(alcove.includes("left side wall, above the tub"), "alcove shower is on the left side wall");
expect(alcove.includes("double vanity on the right wall"), "alcove vanity stays on the right wall");
expect(!alcove.includes("短墙嵌缸"), "alcove prompt drops the old name");
expect(!alcove.includes("60-inch tub alcove"), "alcove is not a 60-inch alcove");

const panel = promptFor("panel");
expect(panel.includes("do not add a stub wall"), "panel has no stub wall");
expect(panel.includes("not a wall"), "panel platform is not a wall");
expect(panel.includes("10 inches wide"), "panel platform is 10 inches");
expect(panel.includes("level with the tub rim"), "panel ledge is at tub-rim height");
expect(!panel.includes("stub wall is on the LEFT"), "panel prompt does not ask for the alcove stub wall");

const open = promptFor("open");
expect(open.includes("10-inch leftover section sits on the LEFT"), "方案一 leftover is on the left");
expect(open.includes("reference position for that window"), "方案一 is the window reference");
expect(!open.includes("stub wall is on the LEFT"), "方案一 does not ask for the alcove stub wall");

const wetroom = promptFor("wetroom");
expect(wetroom.includes("10-inch leftover section sits on the LEFT"), "方案一变体 leftover is on the left");
expect(wetroom.includes("without covering the window"), "方案一变体 shower does not cover the window");

const projectOnly = buildGenerationRequest(project).prompt;
expect(!projectOnly.includes("Selected scheme:"), "project-level prompt does not pretend a scheme was selected");
expect(!projectOnly.includes("stub wall is on the LEFT"), "project-level prompt does not apply the alcove stub wall");
expect(projectOnly.includes(lockLine), "project-level prompt still includes structural locks");

console.log("prompt checks ok");
