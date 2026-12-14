"use client";

import { createContext, useContext } from "react";

/** Which Create Examination tab is open: exams made in the Entrance tab are saved as entrance examinations. */
export const ExamTypeContext = createContext<"normal" | "entrance">("normal");
export const useExamType = () => useContext(ExamTypeContext);
