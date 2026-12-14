"use client";

import { useId } from "react";
import { useBranding } from "@/components/layout/branding";

/**
 * Student-specific watermark repeated diagonally across the question area. It identifies the account a
 * screenshot came from; it cannot stop screenshots, photos or AI tools from reading the screen.
 * pointer-events: none, so it never blocks clicks, selection or scrolling; low opacity keeps text readable.
 */
export function ExamWatermark({ enrollment, examCode, name }: { enrollment: string; examCode: string; name: string }) {
  const { gogLogo } = useBranding();
  const id = useId().replace(/:/g, "");
  const W = 440;
  const H = 240;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 z-20 h-full w-full select-none text-foreground opacity-[0.09] dark:opacity-[0.1]" data-testid="exam-watermark" data-enrollment={enrollment} data-name={name} data-exam={examCode}>
      <defs>
        <pattern id={`wm-${id}`} width={W} height={H} patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <g transform="translate(14 34)">
            {gogLogo && <image href={gogLogo} x={0} y={-30} height={42} width={136} preserveAspectRatio="xMinYMid meet" />}
            <image href="/branding/sgsu-logo-transparent.png" x={gogLogo ? 146 : 0} y={-24} height={32} width={178} preserveAspectRatio="xMinYMid meet" />
            <text x={0} y={40} fontSize={21} fontWeight={800} fill="currentColor" fontFamily="Poppins, sans-serif">Name: {name}</text>
            {enrollment && <text x={0} y={60} fontSize={14} fontWeight={600} fill="currentColor" fontFamily="Poppins, sans-serif">Roll / Enrollment: {enrollment}</text>}
            <text x={0} y={enrollment ? 80 : 60} fontSize={12} fill="currentColor" fontFamily="Poppins, sans-serif">Exam: {examCode}</text>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#wm-${id})`} />
    </svg>
  );
}
