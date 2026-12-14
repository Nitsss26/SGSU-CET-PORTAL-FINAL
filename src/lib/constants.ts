export const SUBJECTS = ["Physics", "Chemistry", "Mathematics", "Quantitative Aptitude", "Logical Reasoning", "Verbal Ability", "Coding", "Computer Science"] as const;
export type Subject = (typeof SUBJECTS)[number];
export const SUBJECT_SLUGS: Record<Subject, string> = {
  Physics: "physics",
  Chemistry: "chemistry",
  Mathematics: "mathematics",
  "Quantitative Aptitude": "quantitative-aptitude",
  "Logical Reasoning": "logical-reasoning",
  "Verbal Ability": "verbal-ability",
  Coding: "coding",
  "Computer Science": "computer-science",
};
/** Subject groups used for navigation and default exam presets. */
/** Locked by the company for entrance examinations (only PCM and Aptitude are offered). */
export const LOCKED_ENTRANCE_SUBJECTS: Subject[] = ["Coding", "Computer Science"];
export const LOCKED_MESSAGE = "This has been locked by the company.";

export const SUBJECT_GROUPS: { name: string; subjects: Subject[] }[] = [
  { name: "PCM", subjects: ["Physics", "Chemistry", "Mathematics"] },
  { name: "Aptitude", subjects: ["Quantitative Aptitude", "Logical Reasoning", "Verbal Ability"] },
  { name: "Coding & CS", subjects: ["Coding", "Computer Science"] },
];
export const SUBJECT_SHORT: Record<Subject, string> = {
  Physics: "Physics",
  Chemistry: "Chemistry",
  Mathematics: "Maths",
  "Quantitative Aptitude": "Quant",
  "Logical Reasoning": "Reasoning",
  "Verbal Ability": "Verbal",
  Coding: "Coding",
  "Computer Science": "CS",
};

export const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_VALUES = [...DIFFICULTIES, "Unclassified"] as const;
export type DifficultyValue = (typeof DIFFICULTY_VALUES)[number];

export const QUESTION_TYPES = ["single_correct", "multiple_correct", "numerical"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = { single_correct: "Single correct MCQ", multiple_correct: "Multiple correct MCQ", numerical: "Numerical" };
/** MCQ types answered by choosing options. */
export const OPTION_TYPES: readonly QuestionType[] = ["single_correct", "multiple_correct"];
export const isOptionType = (t: string) => t === "single_correct" || t === "multiple_correct";

export const SOURCE_TYPES = ["local_dataset", "csv_upload", "json_upload", "jsonl_upload", "external_api", "manual", "ai_generated", "docx_upload", "xlsx_upload"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export const SOURCE_LABELS: Record<SourceType, string> = {
  local_dataset: "Local dataset",
  csv_upload: "CSV upload",
  json_upload: "JSON upload",
  jsonl_upload: "JSONL upload",
  external_api: "External API",
  manual: "Manual",
  ai_generated: "AI draft",
  docx_upload: "Word upload",
  xlsx_upload: "Excel upload",
};

export const VERIFICATION_STATUSES = ["draft", "pending", "verified", "rejected"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const ASSET_STATUSES = ["ok", "missing", "none"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

/** Validation issues detected on a question. All of them block verification until fixed. */
export const QUESTION_ISSUES = {
  missing_question_text: "Question text is empty",
  missing_answer_key: "Correct answer is missing",
  invalid_answer_key: "Correct answer does not point to an available option",
  incomplete_options: "Not enough options are available (four, or three for three-option questions)",
  missing_numerical_answer: "Numerical answer is missing",
  invalid_numerical_answer: "Numerical answer is not a number",
  missing_image_file: "A referenced image file does not exist",
  image_reference_missing: "Question text contains an [IMAGE] placeholder without an image reference",
  ambiguous_image:
    "An image file name is shared by questions from different source papers, so the file may belong to another question — confirm the diagram visually",
  option_image_missing: "An option contains an [IMAGE] placeholder that cannot be displayed",
  unclassified_difficulty: "Difficulty is missing or not recognised",
  unknown_subject: "Subject is not one of the configured subjects",
} as const;
export type QuestionIssue = keyof typeof QUESTION_ISSUES;

export const EXAM_STATUSES = ["draft", "published", "closed", "archived"] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export const ATTEMPT_STATUSES = ["in_progress", "evaluating", "submitted", "auto_submitted", "terminated", "reset"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];
export const FINAL_ATTEMPT_STATUSES: AttemptStatus[] = ["submitted", "auto_submitted", "terminated"];

export const FINALIZATION_REASONS = ["student_submitted", "time_expired", "max_warnings", "camera_warning_limit", "exam_closed", "admin_finalized", "network_disconnected", "camera_disconnected", "microphone_disconnected", "fullscreen_not_restored"] as const;
/** Technical finalisations an administrator may undo (the student continues with the remaining time). */
export const RESTORABLE_REASONS = ["network_disconnected", "camera_disconnected", "microphone_disconnected"] as const;
export type FinalizationReason = (typeof FINALIZATION_REASONS)[number];

export const INTEGRITY_EVENT_TYPES = [
  "fullscreen_exit",
  "fullscreen_restored",
  "fullscreen_timeout",
  "fullscreen_not_restored",
  "tab_hidden",
  "fullscreen_unsupported",
  "camera_denied",
  "camera_interrupted",
  "microphone_denied",
  "microphone_interrupted",
  "sound_level",
  "bluetooth_audio",
  "network_offline",
  "network_restored",
  // Camera monitoring (face presence only: no recognition, no images stored)
  "face_absent",
  "camera_unclear",
  "face_restored",
  "camera_restored",
  "face_detection_unavailable",
  "inactivity_reminder",
  // Window focus loss (another application in front while the exam tab stays visible)
  "window_blur",
  // Head orientation: informational only, never counted as a warning
  "head_turned_left",
  "head_turned_right",
  "face_outside_frame",
  // Network policy: attempt finalised after the configured disconnection grace period
  "network_disconnected",
  // Device policies: camera / microphone stayed off longer than the grace period
  "camera_disconnected",
  "microphone_disconnected",
  // Background audio reminders (informational)
  "audio_background",
] as const;
export type IntegrityEventType = (typeof INTEGRITY_EVENT_TYPES)[number];
export const INTEGRITY_EVENT_LABELS: Record<IntegrityEventType, string> = {
  fullscreen_exit: "Exited fullscreen",
  fullscreen_restored: "Returned to fullscreen",
  fullscreen_timeout: "Did not return to fullscreen in time",
  tab_hidden: "Switched tab / window hidden",
  fullscreen_unsupported: "Fullscreen not supported by browser",
  camera_denied: "Camera permission denied",
  camera_interrupted: "Camera stream interrupted",
  microphone_denied: "Microphone permission denied",
  microphone_interrupted: "Microphone stream interrupted",
  sound_level: "Sound level above threshold",
  bluetooth_audio: "Bluetooth audio device connected",
  network_offline: "Network offline",
  network_restored: "Network restored",
  face_absent: "No Face Detected",
  camera_unclear: "Camera View Unclear",
  face_restored: "Face visible again",
  camera_restored: "Camera reconnected",
  face_detection_unavailable: "Face detection unavailable on device",
  inactivity_reminder: "No Exam Interaction Detected",
  window_blur: "Exam window lost focus",
  head_turned_left: "Head turned left (sustained)",
  head_turned_right: "Head turned right (sustained)",
  face_outside_frame: "Face partly outside camera frame",
  network_disconnected: "Finalised after prolonged disconnection",
  fullscreen_not_restored: "Not back in fullscreen in time",
  camera_disconnected: "Finalised: camera stayed off",
  microphone_disconnected: "Finalised: microphone stayed off",
  audio_background: "Background audio detected",
};

/** Event categories shown to admins and used to decide which events may count as warnings. */
export const INTEGRITY_EVENT_CATEGORIES = ["fullscreen", "tab_visibility", "focus", "camera_visibility", "head_orientation", "camera_technical", "network", "audio", "activity"] as const;
export type IntegrityEventCategory = (typeof INTEGRITY_EVENT_CATEGORIES)[number];
export const INTEGRITY_EVENT_CATEGORY: Record<IntegrityEventType, IntegrityEventCategory> = {
  fullscreen_exit: "fullscreen",
  fullscreen_restored: "fullscreen",
  fullscreen_timeout: "fullscreen",
  fullscreen_unsupported: "fullscreen",
  tab_hidden: "tab_visibility",
  camera_denied: "camera_technical",
  camera_interrupted: "camera_technical",
  camera_restored: "camera_technical",
  face_detection_unavailable: "camera_technical",
  face_absent: "camera_visibility",
  camera_unclear: "camera_visibility",
  face_restored: "camera_visibility",
  microphone_denied: "audio",
  microphone_interrupted: "audio",
  sound_level: "audio",
  bluetooth_audio: "audio",
  network_offline: "network",
  network_restored: "network",
  inactivity_reminder: "activity",
  window_blur: "focus",
  head_turned_left: "head_orientation",
  head_turned_right: "head_orientation",
  face_outside_frame: "head_orientation",
  network_disconnected: "network",
  fullscreen_not_restored: "fullscreen",
  camera_disconnected: "camera_technical",
  microphone_disconnected: "audio",
  audio_background: "audio",
};
export const INTEGRITY_CATEGORY_LABELS: Record<IntegrityEventCategory, string> = {
  fullscreen: "Fullscreen",
  tab_visibility: "Tab visibility",
  camera_visibility: "Camera visibility",
  camera_technical: "Technical camera error",
  network: "Network",
  audio: "Audio",
  activity: "Activity",
  focus: "Window focus",
  head_orientation: "Head orientation (informational)",
};
/** Camera events that can become warnings (sustained, confirmed visibility problems). */
export const CAMERA_VIOLATION_TYPES: IntegrityEventType[] = ["face_absent", "camera_unclear"];
export const EVENT_ACTIONS = ["none", "warning_issued", "auto_submitted", "limit_reached_review", "warning_dismissed", "not_counted", "screen_freeze"] as const;
export type EventAction = (typeof EVENT_ACTIONS)[number];
/** Event types that can count towards the warning limit, depending on exam settings. */
export const WARNING_EVENT_TYPES: IntegrityEventType[] = ["fullscreen_exit", "tab_hidden", "window_blur"];

export const RESULT_RELEASE_MODES = ["immediate", "after_end", "manual"] as const;
export type ResultReleaseMode = (typeof RESULT_RELEASE_MODES)[number];

export const ACADEMIC_LEVELS = ["Class 11", "Class 12", "Class 12 Passed", "Undergraduate", "Postgraduate", "Other"] as const;

export const ROLES = ["ADMIN", "STUDENT", "CONTRIBUTOR"] as const;
export type Role = (typeof ROLES)[number];

export const SESSION_COOKIE = "sgsu_session";
export const SESSION_TTL_DAYS = 14;

/** Topics of the Coding / DSA bank (src/data/coding), in display order. */
export const CODING_TOPICS = [
  "Programming Fundamentals",
  "Arrays",
  "Strings",
  "Linked Lists",
  "Stacks & Queues",
  "Sorting & Searching",
  "Trees & Binary Search Trees",
  "Graphs",
  "Recursion & Backtracking",
  "Dynamic Programming & Greedy",
  "Hashing & Heaps",
  "Complexity Analysis & Debugging",
] as const;
export const CODE_LANGUAGES = ["python", "c", "cpp", "java"] as const;
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];
export const CODE_LANGUAGE_LABELS: Record<CodeLanguage, string> = { python: "Python", c: "C", cpp: "C++", java: "Java" };
/** Ways an answer key can be machine-verified. */
export const CODE_VERIFICATION_METHODS = ["code_execution", "empirical_growth", "fix_check"] as const;
export type CodeVerificationMethod = (typeof CODE_VERIFICATION_METHODS)[number];
/** Target size of each Coding topic in the shipped bank (Easy/Medium/Hard = 30/40/30 %). */
export const CODING_TOPIC_TARGETS: Record<(typeof CODING_TOPICS)[number], number> = {
  "Programming Fundamentals": 80,
  Arrays: 100,
  Strings: 90,
  "Linked Lists": 70,
  "Stacks & Queues": 70,
  "Sorting & Searching": 100,
  "Trees & Binary Search Trees": 90,
  Graphs: 90,
  "Recursion & Backtracking": 70,
  "Dynamic Programming & Greedy": 80,
  "Hashing & Heaps": 80,
  "Complexity Analysis & Debugging": 80,
};

/** TNP Custom Question Bank: subjects offered under Technical and Non-Technical. */
export const TNP_SUBJECTS: Record<"technical" | "non_technical", readonly Subject[]> = {
  technical: ["Computer Science", "Coding", "Physics", "Chemistry", "Mathematics"],
  non_technical: ["Quantitative Aptitude", "Logical Reasoning", "Verbal Ability"],
};
export const QUESTION_BANK_LABELS = { database: "Core Question Bank", training_placement: "TNP Custom Question Bank" } as const;

/** Head turns held longer than HEAD_TURN_SECONDS: the first 3 are reminders (each says how many are left); from the 4th each counts in the shared warning limit. */
export const HEAD_TURNS_FREE = 3;
export const HEAD_TURN_SECONDS = 2;

/** Background sound above the room level for 3+ seconds: the first 3 are reminders (with a count); from the 4th each counts in the shared warning limit. */
export const SOUND_EPISODES_FREE = 3;
