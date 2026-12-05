import { Fragment } from 'react';
import { parseRichText } from '@aos/aos-data/text';
import { Term } from './Term';

/**
 * Render upstream rules text: `^^keyword^^` -> small caps (with a tooltip when the glossary
 * knows it), `**bold**` -> bold (with a tooltip for a glossary term, e.g. **rage dice**),
 * newlines and "•" bullets preserved.
 */
export function RichText({
  text,
  plainKeywords = false,
}: {
  text: string;
  plainKeywords?: boolean;
}) {
  const tokens = parseRichText(text);
  return (
    <span className="whitespace-pre-line">
      {tokens.map((t, i) => {
        if (t.type === 'text') return <Fragment key={i}>{t.text}</Fragment>;
        if (t.type === 'bold')
          return plainKeywords ? (
            <strong key={i}>{t.text}</strong>
          ) : (
            <Term key={i} term={t.text} className="font-bold">
              {t.text}
            </Term>
          );
        return plainKeywords ? (
          <span key={i} className="keyword">
            {t.text}
          </span>
        ) : (
          <Term key={i} term={t.text} className="keyword" />
        );
      })}
    </span>
  );
}
