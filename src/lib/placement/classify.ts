/**
 * Rule-based classification for the Training & Placement bank: category from the file name, then
 * subject / chapter / topic and an Easy–Medium–Hard estimate for every question individually.
 * When an AI provider is configured, src/services/placement.service.ts refines these results;
 * without one, these rules are what the portal uses. Pure functions, no I/O.
 */
import type { Subject } from "@/lib/constants";

export type PlacementCategory = "technical" | "non_technical";
export type Level = "Easy" | "Medium" | "Hard";

/** Non-Technical names are checked before Technical ones ("Non_Tech" contains "Tech"). */
export function categoryFromFilename(name: string): PlacementCategory | null {
  const n = name.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  if (/\bnon ?tech/.test(n) || /nontech/.test(n)) return "non_technical";
  if (/\b(physics|chemistry|maths?|mathematics|pcm|jee|neet|aptitude|reasoning|verbal|english|quant)/.test(n)) return "non_technical";
  if (/\b(tech|technical|techncal|technial|coding|programming|dsa|dbms|sql|oops?|java|python)/.test(n)) return "technical";
  return null;
}

interface Rule {
  subject: Subject;
  chapter: string;
  topic: string;
  words: (string | RegExp)[];
  category: PlacementCategory;
  /** Extra weight for very specific topics (e.g. "binary search" beats generic "complexity"). */
  boost?: number;
}

const T = "technical" as const;
const N = "non_technical" as const;
const r = (category: PlacementCategory, subject: Subject, chapter: string, topic: string, words: (string | RegExp)[]): Rule => ({ category, subject, chapter, topic, words });

/** Ordered, specific topics first. Words are matched case-insensitively on word boundaries. */
const RULES: Rule[] = [
  // ---- Technical: programming, DSA, CS fundamentals ----
  { ...r(T, "Coding", "Searching", "Binary Search", ["binary search"]), boost: 4 },
  { ...r(T, "Coding", "Searching", "Linear Search", ["linear search", "sequential search"]), boost: 3 },
  r(T, "Coding", "Sorting", "Sorting", ["sort", "sorting", "quicksort", "merge sort", "bubble sort", "heap sort", "insertion sort"]),
  r(T, "Coding", "Data Structures", "Stacks & Queues", ["stack", "queue", "lifo", "fifo", "deque", "push", "pop"]),
  r(T, "Coding", "Data Structures", "Linked Lists", ["linked list", "node pointer"]),
  r(T, "Coding", "Data Structures", "Trees", ["tree", "bst", "binary tree", "inorder", "preorder", "postorder", "heap"]),
  r(T, "Coding", "Data Structures", "Graphs", ["graph", "bfs", "dfs", "dijkstra", "vertex", "vertices", "edge"]),
  r(T, "Coding", "Data Structures", "Hashing", ["hash", "hashing", "hashmap", "hash table"]),
  r(T, "Coding", "Data Structures", "Arrays & Strings", ["array", "string", "substring", "index"]),
  r(T, "Coding", "Algorithms", "Complexity Analysis", ["time complexity", "big o", /\bo\(/i, "complexity", "asymptotic"]),
  r(T, "Coding", "Algorithms", "Recursion & DP", ["recursion", "recursive", "dynamic programming", "memoization", "fibonacci", "factorial"]),
  r(T, "Computer Science", "DBMS", "SQL", ["sql", "select", "join", "group by", "where clause", "having", "primary key", "foreign key", "table", "query"]),
  r(T, "Computer Science", "DBMS", "DBMS Concepts", ["dbms", "database", "normalization", "normal form", "acid", "transaction", "er diagram", "schema"]),
  r(T, "Computer Science", "OOPs", "Inheritance & Polymorphism", ["inheritance", "polymorphism", "overriding", "overloading", "virtual"]),
  r(T, "Computer Science", "OOPs", "OOPs Concepts", ["oop", "oops", "object", "class", "encapsulation", "abstraction", "constructor", "destructor", "interface"]),
  r(T, "Computer Science", "Operating Systems", "Operating Systems", ["operating system", "process", "thread", "deadlock", "scheduling", "paging", "semaphore", "kernel", "virtual memory"]),
  r(T, "Computer Science", "Computer Networks", "Computer Networks", ["protocol", "tcp", "udp", "http", "https", "dns", "ip address", "osi", "router", "network", "mac address", "ftp", "smtp"]),
  r(T, "Computer Science", "Web Development", "Web Development", ["html", "css", "javascript", "react", "dom", "api", "json", "frontend", "backend"]),
  r(T, "Computer Science", "Software Engineering", "Software Engineering", ["sdlc", "agile", "scrum", "testing", "waterfall", "requirement", "git", "version control"]),
  r(T, "Computer Science", "Computer Fundamentals", "Computer Fundamentals", ["cpu", "ram", "rom", "memory", "ssd", "hardware", "software", "binary", "bit", "byte", "compiler", "interpreter", "volatile"]),
  r(T, "Coding", "Programming", "Python", ["python", "print(", "def ", "list comprehension"]),
  r(T, "Coding", "Programming", "Java", ["java", "jvm", "public static"]),
  r(T, "Coding", "Programming", "C / C++", ["printf", "scanf", "c++", "cout", "pointer", "malloc", "#include"]),
  r(T, "Coding", "Programming", "Programming Fundamentals", ["output", "loop", "variable", "function", "pseudocode", "integer division", "operator", "keyword"]),
  // ---- Non-Technical: Physics ----
  r(N, "Physics", "Mechanics", "Laws of Motion", ["newton", "friction", "tension", "pulley", "incline", "block", "acceleration"]),
  r(N, "Physics", "Mechanics", "Rotational Motion", ["rotational", "torque", "moment of inertia", "angular", "rolls", "cylinder", "rod", "hinged"]),
  r(N, "Physics", "Mechanics", "Work, Energy & Momentum", ["work done", "kinetic energy", "potential energy", "momentum", "collision", "impulse", "power"]),
  r(N, "Physics", "Mechanics", "Gravitation", ["gravitation", "satellite", "orbit", "escape velocity", "kepler"]),
  r(N, "Physics", "Electricity & Magnetism", "Electrostatics", ["charge", "electric field", "coulomb", "dipole", "capacitor", "potential", "gauss"]),
  r(N, "Physics", "Electricity & Magnetism", "Current Electricity", ["resistance", "current", "ohm", "circuit", "emf", "resistor", "kirchhoff"]),
  r(N, "Physics", "Electricity & Magnetism", "Magnetism & EMI", ["magnetic", "induction", "inductor", "solenoid", "flux", "lorentz", "ac circuit"]),
  r(N, "Physics", "Optics", "Optics", ["lens", "mirror", "refraction", "ydse", "interference", "diffraction", "wavelength", "prism", "polarization"]),
  r(N, "Physics", "Waves & Oscillations", "Waves & Oscillations", ["oscillation", "shm", "spring", "wave", "frequency", "pendulum", "sound", "resonance"]),
  r(N, "Physics", "Thermodynamics", "Thermodynamics", ["heat", "thermodynamic", "adiabatic", "isothermal", "entropy", "gas", "temperature", "carnot"]),
  r(N, "Physics", "Modern Physics", "Modern Physics", ["photoelectric", "nucleus", "radioactive", "half-life", "bohr", "de broglie", "photon", "semiconductor", "x-ray"]),
  // ---- Chemistry ----
  r(N, "Chemistry", "Physical Chemistry", "Chemical Kinetics", ["rate constant", "activation energy", "order of reaction", "half life", "kinetics", "arrhenius"]),
  r(N, "Chemistry", "Physical Chemistry", "Thermochemistry & Equilibrium", ["enthalpy", "gibbs", "equilibrium", "kp", "kc", "le chatelier", "δh", "ΔH"]),
  r(N, "Chemistry", "Physical Chemistry", "Electrochemistry", ["electrode", "electrochemical", "cell potential", "nernst", "faraday", "electrolysis"]),
  r(N, "Chemistry", "Physical Chemistry", "Solutions & Mole Concept", ["molarity", "molality", "mole", "solution", "osmotic", "raoult", "ph", "buffer"]),
  r(N, "Chemistry", "Inorganic Chemistry", "Chemical Bonding", ["bond order", "hybridization", "hybridisation", "vsepr", "bonding", "molecular orbital", "dipole moment", "shape"]),
  r(N, "Chemistry", "Inorganic Chemistry", "Coordination & Periodic Table", ["coordination", "ligand", "complex", "periodic", "ionization energy", "electronegativity", "d-block", "p-block"]),
  r(N, "Chemistry", "Organic Chemistry", "Organic Chemistry", ["organic", "alkane", "alkene", "alkyne", "benzene", "aldehyde", "ketone", "sn1", "sn2", "isomer", "iupac", "reaction mechanism", "carbocation", "alcohol", "ester"]),
  // ---- Mathematics ----
  r(N, "Mathematics", "Calculus", "Integration", ["integral", "integrate", "integration", "∫", "area under"]),
  r(N, "Mathematics", "Calculus", "Differentiation & Limits", ["derivative", "differentiate", "limit", "maxima", "minima", "continuity", "dy/dx", "tangent"]),
  r(N, "Mathematics", "Calculus", "Differential Equations", ["differential equation"]),
  r(N, "Mathematics", "Algebra", "Matrices & Determinants", ["matrix", "matrices", "determinant"]),
  r(N, "Mathematics", "Algebra", "Sequences & Series", ["sequence", "series", "progression", "a.p", "g.p", "sum of"]),
  r(N, "Mathematics", "Algebra", "Complex Numbers & Quadratics", ["complex", "quadratic", "roots", "polynomial", "iota"]),
  r(N, "Mathematics", "Algebra", "Permutations, Combinations & Binomial", ["binomial", "permutation", "combination", "^n c", "ncr"]),
  r(N, "Mathematics", "Coordinate Geometry", "Coordinate Geometry", ["parabola", "ellipse", "hyperbola", "circle", "straight line", "slope", "focus", "directrix", "conic"]),
  r(N, "Mathematics", "Vectors & 3D", "Vectors & 3D Geometry", ["vector", "projection", "plane", "direction cosine"]),
  r(N, "Mathematics", "Trigonometry", "Trigonometry", ["sin", "cos", "tan", "trigonometric", "sec", "cot"]),
  r(N, "Mathematics", "Probability & Statistics", "Probability", ["probability", "events", "mutually exclusive", "random", "dice", "variance", "mean"]),
  // ---- Quantitative Aptitude ----
  r(N, "Quantitative Aptitude", "Arithmetic", "Percentages", ["percent", "%", "percentage"]),
  r(N, "Quantitative Aptitude", "Arithmetic", "Profit & Loss", ["profit", "loss", "cost price", "selling price", "discount", "marked price"]),
  r(N, "Quantitative Aptitude", "Arithmetic", "Simple & Compound Interest", ["interest", "principal", "compound", "simple interest"]),
  r(N, "Quantitative Aptitude", "Arithmetic", "Time, Speed & Distance", ["train", "speed", "km/h", "distance", "boat", "stream", "platform"]),
  r(N, "Quantitative Aptitude", "Arithmetic", "Time & Work", ["work", "pipe", "cistern", "days to complete", "together"]),
  r(N, "Quantitative Aptitude", "Arithmetic", "Ratio, Mixtures & Averages", ["ratio", "proportion", "mixture", "average", "alligation", "partnership"]),
  r(N, "Quantitative Aptitude", "Number System", "Number System", ["divisible", "lcm", "hcf", "remainder", "prime", "number"]),
  r(N, "Quantitative Aptitude", "Data Interpretation", "Data Interpretation", ["table", "chart", "graph", "data", "sales", "same table"]),
  // ---- Logical Reasoning ----
  r(N, "Logical Reasoning", "Reasoning", "Series", ["next term", "series", "missing number", "sequence"]),
  r(N, "Logical Reasoning", "Reasoning", "Coding-Decoding", ["coded as", "code language", "is written as"]),
  r(N, "Logical Reasoning", "Reasoning", "Blood Relations", ["father", "mother", "brother", "sister", "son", "daughter", "uncle", "relation"]),
  r(N, "Logical Reasoning", "Reasoning", "Directions", ["north", "south", "east", "west", "direction", "clockwise", "faces"]),
  r(N, "Logical Reasoning", "Reasoning", "Syllogisms & Statements", ["all ", "some ", "syllogism", "conclusion", "statement", "assumption", "argument"]),
  r(N, "Logical Reasoning", "Reasoning", "Seating & Ranking", ["seated", "sitting", "row", "rank", "position", "arrangement", "higher than", "taller"]),
  r(N, "Logical Reasoning", "Puzzles", "Puzzles, Dice & Cubes", ["puzzle", "dice", "cube", "jumbled", "clock", "calendar"]),
  r(N, "Logical Reasoning", "Reasoning", "Analogy & Classification", ["analogy", "odd one", "same relationship", "related", "pair"]),
  r(N, "Logical Reasoning", "Decision Making", "Analytical & Decision Making", ["decision", "best course", "should", "policy", "choose one"]),
  // ---- Verbal Ability ----
  r(N, "Verbal Ability", "Vocabulary", "Synonyms & Antonyms", ["synonym", "antonym", "closest in meaning", "opposite", "nearest in meaning", "meaning"]),
  r(N, "Verbal Ability", "Grammar", "Grammar & Usage", ["grammatically", "fill in the blank", "passive voice", "active voice", "tense", "preposition", "article", "error", "correct sentence"]),
  r(N, "Verbal Ability", "Vocabulary", "Spelling", ["spelt", "spelled", "spelling"]),
  r(N, "Verbal Ability", "Reading Comprehension", "Reading Comprehension", ["passage", "author", "central argument", "according to the passage", "illustrates", "tone"]),
  r(N, "Verbal Ability", "Vocabulary", "Idioms & One-word Substitution", ["idiom", "phrase", "one word", "substitute"]),
  r(N, "Verbal Ability", "General Awareness", "General Awareness", ["capital", "currency", "president", "prime minister", "invented", "founded", "headquarters", "national", "author of", "awarded"]),
];

/** Section headings carry the strongest signal ("SECTION B: SQL", "SECTION A — PHYSICS"). */
const SECTION_SUBJECT: [RegExp, Subject | "", PlacementCategory, string?][] = [
  [/physics/i, "Physics", N],
  [/chemistry/i, "Chemistry", N],
  [/math/i, "Mathematics", N],
  [/data interpretation/i, "Quantitative Aptitude", N, "Data Interpretation"],
  [/quant/i, "Quantitative Aptitude", N],
  [/reading comprehension/i, "Verbal Ability", N, "Reading Comprehension"],
  [/general awareness/i, "Verbal Ability", N, "General Awareness"],
  [/english|verbal ability|vocabulary|grammar/i, "Verbal Ability", N],
  [/puzzle|dice|cube/i, "Logical Reasoning", N, "Puzzles, Dice & Cubes"],
  [/reason|logical|analytical|critical|decision/i, "Logical Reasoning", N],
  [/\bsql\b|dbms|database/i, "Computer Science", T],
  [/oops?\b|object/i, "Computer Science", T],
  [/coding|pseudo|programming|dsa|data structure|algorithm/i, "Coding", T],
  [/network|operating/i, "Computer Science", T],
  [/technical|computer/i, "", T],
];

function score(text: string, words: (string | RegExp)[]) {
  let s = 0;
  for (const w of words) {
    if (w instanceof RegExp) {
      if (w.test(text)) s += 2;
    } else {
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(/^\w/.test(w) ? `\\b${esc}` : esc, "i");
      if (re.test(text)) s += w.includes(" ") ? 3 : 2;
    }
  }
  return s;
}

export interface TopicResult {
  category: PlacementCategory;
  subject: Subject;
  chapter: string;
  topic: string;
  /** 0–1: how sure the rules are. Below 0.3 the topic is shown as a general one for the subject. */
  confidence: number;
}

export function classifyTopic(input: { text: string; options?: string[]; section?: string; category?: PlacementCategory | null; passage?: boolean }): TopicResult {
  const body = `${input.text} ${(input.options ?? []).join(" ")}`;
  const sec = input.section ? SECTION_SUBJECT.find(([re]) => re.test(input.section!)) : undefined;
  const category = input.category ?? sec?.[2] ?? null;
  let candidates = RULES.filter((x) => (!category || x.category === category) && (!sec?.[1] || x.subject === sec[1]));
  if (!candidates.length) candidates = RULES.filter((x) => !category || x.category === category);
  if (input.passage) {
    const rc = RULES.find((x) => x.topic === "Reading Comprehension")!;
    if (!category || category === N) return { category: N, subject: rc.subject, chapter: rc.chapter, topic: rc.topic, confidence: 0.9 };
  }
  let best: Rule | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    const raw = score(body, c.words);
    const s = raw + (raw && c.boost ? c.boost : 0) + (sec?.[3] && c.topic === sec[3] ? 4 : 0);
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }
  const subject = (best?.subject ?? (sec?.[1] || (category === T ? "Computer Science" : "Logical Reasoning"))) as Subject;
  const cat = best?.category ?? category ?? (sec?.[2] ?? N);
  const confidence = Math.min(1, bestScore / 6 + (sec?.[1] ? 0.3 : 0));
  if (!best || confidence < 0.3) return { category: cat, subject, chapter: "", topic: sec?.[3] ?? `General ${subject}`, confidence: Math.round(confidence * 100) / 100 };
  return { category: cat, subject, chapter: best.chapter, topic: best.topic, confidence: Math.round(confidence * 100) / 100 };
}

const HARD_WORDS = /\b(determine|derive|prove|linearis|lineariz|both|simultaneously|maximum|minimum|optimi[sz]|assume|identify the stability|ratio of|vis-viva|respectively|non-?trivial|which pair|independent(ly)?|equilibrium constant|integral of|limit of)\b/i;
const EASY_WORDS = /^(which|what|who|choose|select|identify|name|full form|define)\b|\b(stands for|is used to|is called|is known as|primary role|full form|synonym|antonym|spelt)\b/i;

/** Easy / Medium / Hard estimate from the question itself (each question separately). */
export function estimateDifficulty(input: { text: string; options?: string[]; subject?: string; fileHint?: string }): { level: Level; score: number } {
  const t = input.text;
  const opts = input.options ?? [];
  let s = 0;
  const words = t.split(/\s+/).length;
  s += words > 70 ? 3 : words > 40 ? 2 : words > 22 ? 1 : 0;
  const mathSymbols = (t.match(/[=√∫∑π^×÷≤≥≠→²³⁻₀-₉]|\b(sin|cos|tan|log|ln)\b/g) ?? []).length;
  s += mathSymbols > 8 ? 2 : mathSymbols > 3 ? 1 : 0;
  const numbers = (t.match(/\d+(?:\.\d+)?/g) ?? []).length;
  s += numbers > 6 ? 2 : numbers > 2 ? 1 : 0;
  const steps = (t.match(/[;,]|\b(then|after|and then|while|whereas|if)\b/gi) ?? []).length;
  s += steps > 6 ? 2 : steps > 3 ? 1 : 0;
  if (HARD_WORDS.test(t)) s += 2;
  const pcm = /^(Physics|Chemistry|Mathematics)$/.test(input.subject ?? "");
  if (!pcm && EASY_WORDS.test(t.trim()) && words < 25) s -= 2;
  const optLen = opts.reduce((a, o) => a + o.length, 0) / Math.max(opts.length, 1);
  s += optLen > 40 ? 2 : optLen > 18 ? 1 : 0;
  if (opts.some((o) => /[,;]\s*\S+\s*=/.test(o))) s += 1; // options with two results ("v=…, f=…")
  // Concept-heavy subjects start higher than direct recall questions.
  if (pcm) s += 2;
  if (/jee|advanced/i.test(input.fileHint ?? "")) s += /advanced/i.test(input.fileHint ?? "") ? 2 : 1;
  const level: Level = s >= 7 ? "Hard" : s >= 3 ? "Medium" : "Easy";
  return { level, score: s };
}

/**
 * Keeps an uploaded paper from collapsing into a single level: when one level covers more than 75% of
 * a file (15+ questions), the highest-scoring quarter moves one level up and the lowest quarter one
 * level down. Order between questions is preserved; each question keeps its own score.
 */
export function spreadLevels<T extends { level: Level; score: number }>(items: T[]): T[] {
  if (items.length < 15) return items;
  const counts = { Easy: 0, Medium: 0, Hard: 0 } as Record<Level, number>;
  items.forEach((i) => counts[i.level]++);
  const dominant = (Object.keys(counts) as Level[]).find((l) => counts[l] / items.length > 0.75);
  if (!dominant) return items;
  const order: Level[] = ["Easy", "Medium", "Hard"];
  const idx = items.map((it, i) => ({ i, s: it.score })).sort((a, b) => a.s - b.s);
  const q = Math.floor(items.length / 4);
  const out = items.map((it) => ({ ...it }));
  idx.slice(0, q).forEach(({ i }) => { const k = order.indexOf(out[i].level); out[i].level = order[Math.max(0, k - 1)]; });
  idx.slice(items.length - q).forEach(({ i }) => { const k = order.indexOf(out[i].level); out[i].level = order[Math.min(2, k + 1)]; });
  return out;
}
