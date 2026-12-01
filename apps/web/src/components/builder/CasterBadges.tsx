import { Badge } from '@/components/Badge';
import type { CasterLevel } from '@/lib/builder/types';

/** "Wizard 2" / "Priest 1" from the warscroll, for unit pickers. */
export function CasterBadges({ level }: { level?: CasterLevel }) {
  if (!level) return null;
  return (
    <>
      {level.wizard ? (
        <Badge variant="wizard" title={`WIZARD (${level.wizard}) on its warscroll`}>
          Wizard {level.wizard}
        </Badge>
      ) : null}
      {level.priest ? (
        <Badge variant="priest" title={`PRIEST (${level.priest}) on its warscroll`}>
          Priest {level.priest}
        </Badge>
      ) : null}
    </>
  );
}
