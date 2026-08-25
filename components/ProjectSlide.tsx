"use client";

import { memo } from "react";
import { ProjectStage } from "@/components/ProjectStage";
import type { RankedProject } from "@/lib/types";

interface ProjectSlideProps {
  project: RankedProject;
  active: boolean;
  onPump: (project: RankedProject) => void;
  onSpark: (project: RankedProject, x: number, y: number, doubleTap: boolean) => void;
  onEngage: (projectId: string, delta?: number, kind?: "view" | "link" | "pump") => void;
}

/** One slide = one TikTok stage. Memoized so live board folds never
 *  re-render off-screen slides. */
export const ProjectSlide = memo(function ProjectSlide(props: ProjectSlideProps) {
  return <ProjectStage {...props} />;
});
