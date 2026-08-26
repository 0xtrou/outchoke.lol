import type { ComponentProps } from "react";
import type { LucideIcon } from "lucide-react";
import { iconForToken, projectIcon } from "@/lib/icons";
import type { IconToken, ProjectIconKey } from "@/lib/icons";
import type { TierKey } from "@/lib/types";

type GlyphProps = ComponentProps<LucideIcon>;

export function IconGlyph({ icon, ...props }: GlyphProps & { icon: IconToken }) {
  const Icon = iconForToken(icon);
  return <Icon {...props} />;
}

export function ProjectGlyph({ icon, ...props }: GlyphProps & { icon: ProjectIconKey }) {
  const Icon = projectIcon(icon);
  return <Icon {...props} />;
}

export function TierGlyph({ tier, ...props }: GlyphProps & { tier: TierKey }) {
  return <IconGlyph icon={tier} {...props} />;
}
