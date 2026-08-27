export type RoleId = "investigator" | "tracker" | "empath" | "scholar" | "observer" | "archivist" | "scout";
export type LocationId = "library" | "greenhouse" | "society";
export type SuspectId = "mara" | "elias" | "inez";
export type SymbolId = "moon" | "bell" | "thorn" | "eye";

export interface RoleDefinition {
  id: RoleId;
  name: string;
  icon: string;
  strength: string;
  flavor: string;
}

export interface ClueDefinition {
  id: string;
  title: string;
  short: string;
  shared: string;
  roleNotes: Partial<Record<RoleId, string>>;
  evidenceTags: string[];
  optional?: boolean;
  redHerring?: boolean;
}

export interface HotspotDefinition {
  id: string;
  label: string;
  clueId: string;
  x: number;
  y: number;
  shape: "wide" | "tall" | "round";
}

export interface LocationDefinition {
  id: LocationId;
  name: string;
  subtitle: string;
  description: string;
  objective: string;
  accent: string;
  hotspots: HotspotDefinition[];
}

export interface QuestionDefinition {
  id: string;
  prompt: string;
  answer: string;
  roleNotes: Partial<Record<RoleId, string>>;
}

export interface SuspectDefinition {
  id: SuspectId;
  name: string;
  role: string;
  relationship: string;
  demeanor: string;
  monogram: string;
  questions: QuestionDefinition[];
}

export const ROLES: RoleDefinition[] = [
  { id: "investigator", name: "Investigator", icon: "⌖", strength: "Timeline contradictions", flavor: "You notice when the minutes refuse to agree." },
  { id: "tracker", name: "Tracker", icon: "⌁", strength: "Physical traces", flavor: "You notice what everyone else walks past." },
  { id: "empath", name: "Empath", icon: "◐", strength: "Behavioral tells", flavor: "A pause can confess more than a sentence." },
  { id: "scholar", name: "Scholar", icon: "✦", strength: "Symbols and history", flavor: "The dead left footnotes for you." },
  { id: "observer", name: "Observer", icon: "◉", strength: "Fine details", flavor: "Nothing stays hidden when you look twice." },
  { id: "archivist", name: "Archivist", icon: "▤", strength: "Documents and ink", flavor: "Paper remembers every hand that touched it." },
  { id: "scout", name: "Scout", icon: "↟", strength: "Routes and movement", flavor: "Every locked room still has a way through." },
];

export const CLUES: Record<string, ClueDefinition> = {
  ledger: {
    id: "ledger", title: "The Broken Ledger", short: "The final entry ends at 11:42 PM.",
    shared: "Tonight’s visitor ledger lies open beneath a stopped clock. Its last complete line is stamped 11:42 PM; the next leaf has been torn away.",
    roleNotes: {
      investigator: "The 11:42 entry conflicts with the curfew log that places Mara in the archive at 11:40.",
      empath: "The final handwriting grows hurried, as though Lucian recognized someone entering.",
      archivist: "The torn edge and laid paper are identical to the threatening message.",
      observer: "Fresh indigo ink beads inside the binding; it was spilled less than an hour ago.",
    }, evidenceTags: ["timeline", "paper", "mara"],
  },
  window: {
    id: "window", title: "Rain at the Window", short: "A secret meeting happened here.",
    shared: "The casement is open to the storm. A rain-spotted prefect ribbon is caught on the latch.",
    roleNotes: {
      investigator: "The gust explains why the pendulum stopped at 11:42; it does not prove an escape.",
      tracker: "Only one set of wet prints turns back into the room. No one climbed out.",
      empath: "Someone hid a meeting, not a route of escape.",
      scout: "The ledge is too narrow and its moss is undisturbed.",
    }, evidenceTags: ["inez", "timeline"], redHerring: true,
  },
  ash: {
    id: "ash", title: "Words in the Ash", short: "A burned fragment names a west key.",
    shared: "Among the new fireplace ash, a ledger fragment survives: “…M. Vale — west key…” Black wax clings to one corner.",
    roleNotes: {
      investigator: "The fragment fits the missing ledger leaf and was burned after its 11:42 entry.",
      scholar: "Black wax marked Bell Society documents, but archivists also kept it for restoration.",
      archivist: "The ink recipe matches the fresh spill in the ledger binding.",
      observer: "The singed edge slots perfectly against the ledger tear.",
    }, evidenceTags: ["mara", "paper", "method"],
  },
  soil: {
    id: "soil", title: "Fertilizer Mud", short: "Fresh soil crosses the Library after 11:42.",
    shared: "A narrow print of wet, silver-flecked mud cuts across the carpet toward the west stair.",
    roleNotes: {
      tracker: "The silver grains are greenhouse night-bloom fertilizer. The mud is fresh—tracked after the window opened.",
      investigator: "The trail begins over Lucian’s 11:42 entry, so its owner arrived later.",
      scout: "The west stair meets the Greenhouse shortcut and the Society Room.",
    }, evidenceTags: ["greenhouse", "route", "mara"],
  },
  moonwort: {
    id: "moonwort", title: "A Missing Cutting", short: "Elias stole a plant, but left early.",
    shared: "A moonwort cabinet stands open. One medicinal cutting is missing, and the sign-out slate is blank.",
    roleNotes: {
      tracker: "The cut is clean and already sealed with sap—it was taken around 11:35, well before the fresh Library track.",
      empath: "This looks like a private theft someone would lie about, not an abduction.",
      scholar: "Moonwort is medicine in small doses, not a sleeping poison.",
    }, evidenceTags: ["elias", "greenhouse"], redHerring: true,
  },
  boots: {
    id: "boots", title: "Dry Mud", short: "Elias’s soil is older than the Library print.",
    shared: "Groundskeeper boots hide beneath a bench. Their soles hold the same silver fertilizer.",
    roleNotes: {
      tracker: "This mud is dry and crusted. It cannot have made the glossy print in the Library.",
      investigator: "The boots support a Greenhouse visit, but not the later west-stair journey.",
      empath: "A guilty secret can be true and still be the wrong secret.",
    }, evidenceTags: ["elias", "soil"], redHerring: true,
  },
  pollen: {
    id: "pollen", title: "Moonwort Pollen", short: "Someone brushed the fresh cutting after Elias left.",
    shared: "Blue-gold pollen glows on the cabinet latch and along the shortcut door.",
    roleNotes: {
      tracker: "The pollen smears upward at skirt height, not across a work boot.",
      observer: "The same blue-gold dust marks the chair Mara used during questioning.",
      scout: "The smear continues through the shortcut toward the Society Room.",
    }, evidenceTags: ["mara", "route", "greenhouse"],
  },
  brokenPot: {
    id: "brokenPot", title: "The Broken Pot", short: "A loud crash hid a hurried passage.",
    shared: "A terracotta pot lies shattered beside the shortcut. Its plant is untouched.",
    roleNotes: {
      tracker: "The wet print steps around the new shards; the pot fell before the later traveler passed.",
      empath: "Elias admits breaking it. His embarrassing lie explains the crash witnesses heard.",
      investigator: "The crash at 11:35 cannot be the midnight incident.",
    }, evidenceTags: ["elias", "timeline"], redHerring: true,
  },
  inscription: {
    id: "inscription", title: "The Cabinet Inscription", short: "Night opens what the witness closes.",
    shared: "Four brass symbols surround the cabinet lock. Beneath them: NIGHT OPENS WHAT THE WITNESS CLOSES.",
    roleNotes: {
      scholar: "Moon means night; Eye means witness. They must be the first and final symbols.",
      investigator: "The bell rang before the muddy crossing through the thorn beds.",
      empath: "A margin note reads: ‘I dread the bell; beyond the thorns, the eye sees everything.’",
      tracker: "Fresh soil lies in the Thorn recess, but not the Bell recess. Bell was pressed first.",
    }, evidenceTags: ["puzzle", "society"],
  },
  portraits: {
    id: "portraits", title: "The Erased Founder", short: "Mara’s mother tried to expose the society.",
    shared: "One founder’s plaque has been scraped away. Behind it is a photograph of Mara’s mother beside Lucian.",
    roleNotes: {
      scholar: "The academy erased Elara Vale after she denounced the Bell Society, not because she joined it.",
      empath: "Mara had a sympathetic reason to restore these records—and a desperate reason to fear another scandal.",
      archivist: "The photograph was developed this week. Lucian and Mara were investigating together.",
    }, evidenceTags: ["mara", "motive", "society"],
  },
  rope: {
    id: "rope", title: "Two Bell Pulls", short: "The frayed secondary rope was used tonight.",
    shared: "A ceremonial rope hangs beside a shorter, dust-coated pull. The shorter rope’s fibers are freshly split.",
    roleNotes: {
      tracker: "The new break carries the same black wax found in the Library ash.",
      investigator: "One person could close the passage, return upstairs, and ring the main bell seven minutes later.",
      observer: "A blue-gold pollen grain is trapped in the frayed fibers.",
    }, evidenceTags: ["mara", "method", "pollen"],
  },
  key: {
    id: "key", title: "The Prefect Key", short: "Inez helped Lucian investigate.",
    shared: "A brass key stamped PREFECT EVIDENCE fits the Society Room but not the inner cabinet.",
    roleNotes: {
      empath: "Inez lied to hide an unauthorized handoff, not to conceal violence.",
      investigator: "A dormitory door record places Inez across campus by 11:45.",
      scholar: "This key opens the outer room only. The symbol sequence opens the cabinet.",
    }, evidenceTags: ["inez", "society"], redHerring: true,
  },
  diagram: {
    id: "diagram", title: "Bellkeeper Diagram", short: "The second pull closes the keeper gate.",
    shared: "Inside the cabinet, a tower diagram labels the secondary rope: SECOND PULL — KEEPER GATE. A counterweight pin is bent.",
    roleNotes: {
      investigator: "This is the method: Lucian was sealed below, not taken beyond the academy.",
      tracker: "Storm moisture swelled the gate. The bent pin prevented it reopening.",
      empath: "Mara described a ‘jammed gate’ before anyone showed her the diagram.",
      scholar: "Three pipe knocks were the bellkeeper’s historic distress signal.",
    }, evidenceTags: ["method", "mara", "lucian"],
  },
};

export const LOCATIONS: LocationDefinition[] = [
  {
    id: "library", name: "Old Library", subtitle: "The last trustworthy minute", accent: "amber",
    description: "Rain worries the windows. The fire is almost dead. Somewhere in the paper trail, a minute has been stolen.",
    objective: "Inspect the room itself. Find what changed after 11:42.",
    hotspots: [
      { id: "ledger-desk", label: "Open ledger", clueId: "ledger", x: 48, y: 66, shape: "wide" },
      { id: "storm-window", label: "Rainy window", clueId: "window", x: 18, y: 35, shape: "tall" },
      { id: "fireplace", label: "Fireplace ash", clueId: "ash", x: 78, y: 55, shape: "round" },
      { id: "mud-print", label: "Muddy footprint", clueId: "soil", x: 62, y: 82, shape: "wide" },
    ],
  },
  {
    id: "greenhouse", name: "Moonlit Greenhouse", subtitle: "Every secret leaves a trace", accent: "verdigris",
    description: "Condensation slides down cold glass. Medicinal plants lean toward a moon none of them should see.",
    objective: "Separate the suspicious visit from the journey that followed.",
    hotspots: [
      { id: "plant-cabinet", label: "Rare plant cabinet", clueId: "moonwort", x: 72, y: 42, shape: "tall" },
      { id: "work-boots", label: "Hidden boots", clueId: "boots", x: 22, y: 78, shape: "wide" },
      { id: "glowing-pollen", label: "Glowing pollen", clueId: "pollen", x: 54, y: 57, shape: "round" },
      { id: "shattered-pot", label: "Broken pot", clueId: "brokenPot", x: 84, y: 80, shape: "round" },
    ],
  },
  {
    id: "society", name: "Forbidden Society Room", subtitle: "The bell has two voices", accent: "violet",
    description: "Dust covers a ritual table. Old portraits watch a cabinet whose brass symbols are polished by anxious hands.",
    objective: "Learn why Lucian came here and how the passage was sealed.",
    hotspots: [
      { id: "symbol-cabinet", label: "Symbol cabinet", clueId: "inscription", x: 52, y: 48, shape: "wide" },
      { id: "founder-wall", label: "Altered portraits", clueId: "portraits", x: 19, y: 35, shape: "tall" },
      { id: "bell-pulls", label: "Bell ropes", clueId: "rope", x: 82, y: 40, shape: "tall" },
      { id: "prefect-key", label: "Discarded key", clueId: "key", x: 34, y: 79, shape: "round" },
    ],
  },
];

export const SUSPECTS: SuspectDefinition[] = [
  {
    id: "mara", name: "Mara Vale", role: "Student Archivist", relationship: "Lucian’s research partner", demeanor: "Measured, precise, sleepless", monogram: "MV",
    questions: [
      { id: "midnight", prompt: "Where were you at midnight?", answer: "In the archive. Catalog cards do not repair themselves, however much the prefects wish they did.", roleNotes: { investigator: "Her curfew signature is backdated with ink mixed after 11:46.", empath: "Rehearsed. She answers before you finish saying ‘midnight.’" } },
      { id: "ledger", prompt: "Why is your name in the burned ledger?", answer: "I request keys every week. Lucian must have copied an old entry before someone burned it.", roleNotes: { archivist: "The fragment is tonight’s paper, not an old entry.", empath: "She is frightened by the word ‘burned,’ not by Lucian’s disappearance." } },
      { id: "greenhouse", prompt: "Did you use the Greenhouse shortcut?", answer: "No. I have not been inside the Greenhouse this term.", roleNotes: { tracker: "Fresh moonwort pollen glows along the hem of her skirt.", observer: "The pollen on her chair matches the shortcut-door smear." } },
      { id: "symbol", prompt: "What does the secondary bell pull do?", answer: "If the gate jammed, Lucian could still be— I mean, I do not know what gate you mean.", roleNotes: { empath: "She names a jammed gate before you mention one.", investigator: "Only the cabinet diagram identifies the second pull’s function." } },
    ],
  },
  {
    id: "elias", name: "Elias Crowe", role: "Groundskeeper’s Assistant", relationship: "Argued with Lucian over rare plants", demeanor: "Defensive, muddy, direct", monogram: "EC",
    questions: [
      { id: "midnight", prompt: "Where were you at midnight?", answer: "Tool shed. Alone. Yes, I know how convenient that sounds.", roleNotes: { empath: "He is ashamed, but his fear spikes around the plants—not the bell.", investigator: "The pot crash was heard at 11:35, too early for the abduction." } },
      { id: "boots", prompt: "Why hide your muddy boots?", answer: "Because I took a moonwort cutting. My sister needs it. I did not take Lucian.", roleNotes: { tracker: "The confession fits the dry mud and the clean cut exactly.", empath: "His relief after admitting theft reads as genuine." } },
      { id: "lucian", prompt: "Why did you argue with Lucian?", answer: "He called me a seller. I told him the plant was medicine. He said he would check.", roleNotes: { investigator: "A motive to hide theft, but no link to the west-key fragment.", empath: "Anger, not calculation." } },
      { id: "route", prompt: "Who uses the west shortcut?", answer: "Archivists. Grounds staff. Anyone who hates the main stairs. Mara knows it better than I do.", roleNotes: { scout: "That route connects all three clue sites in under four minutes.", tracker: "His boots never made the later glossy track." } },
    ],
  },
  {
    id: "inez", name: "Inez Harrow", role: "Academy Prefect", relationship: "Lucian’s former friend and source", demeanor: "Controlled, formal, quietly guilty", monogram: "IH",
    questions: [
      { id: "midnight", prompt: "Where were you at midnight?", answer: "East dormitory patrol. The door record will confirm it.", roleNotes: { investigator: "It does: Inez opened the east dormitory at 11:45.", empath: "This answer is the first one she gives without hesitation." } },
      { id: "key", prompt: "Why was your key in the Society Room?", answer: "It was confiscated property. Lucian persuaded me that the room held proof the academy buried.", roleNotes: { scholar: "The key opens only the outer room, not the symbol cabinet.", empath: "She expects punishment for helping him, not for harming him." } },
      { id: "window", prompt: "Did you meet Lucian in the Library?", answer: "At 11:39. I lied because giving him that key ends my prefectship.", roleNotes: { tracker: "Her rain-spotted ribbon confirms the meeting at the window.", investigator: "She was across campus before Mara arrived after 11:46." } },
      { id: "society", prompt: "What did Lucian hope to find?", answer: "A bellkeeper diagram and Elara Vale’s testimony. He thought Mara deserved the truth about her mother.", roleNotes: { scholar: "That motive explains Mara and Lucian’s research partnership.", empath: "Inez is protecting Mara’s family history even now." } },
    ],
  },
];

export const PUZZLE_SEQUENCE: SymbolId[] = ["moon", "bell", "thorn", "eye"];
export const SYMBOL_LABELS: Record<SymbolId, string> = { moon: "Moon", bell: "Bell", thorn: "Thorn", eye: "Eye" };
export const CULPRIT: SuspectId = "mara";

export function getClue(id: string): ClueDefinition {
  const clue = CLUES[id];
  if (!clue) throw new Error(`Unknown clue: ${id}`);
  return clue;
}
