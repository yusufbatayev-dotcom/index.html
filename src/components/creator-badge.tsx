import { BadgeCheck } from "lucide-react";

export function CreatorBadge() {
  return <span className="creator-badge" aria-label="Подтверждённый создатель Lootix" title="Создатель Lootix"><BadgeCheck size={18} fill="#47a5ff" color="#fff" strokeWidth={1.9} /><b>DEV</b></span>;
}

