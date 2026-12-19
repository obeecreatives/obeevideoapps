/**
 * Multi-word & multi-phrase caption highlight matcher.
 * Supports:
 *  - Single word: "RAHASIA"
 *  - Multi-word consecutive phrase: "strategi bisnis digital"
 *  - Multiple comma/semicolon-separated words or phrases: "viral, rahasia besar, 100%"
 *  - Smart fallback for non-adjacent space-separated words: "rahasia sukses" in "rahasia untuk sukses"
 */

export function normalizeHighlightToken(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z0-9%\u00C0-\u024F]/g, '');
}

/**
 * Given the array of whitespace-split tokens from a caption and the raw `highlightWord` string,
 * returns the Set of token indices that should be highlighted.
 */
export function computeHighlightedTokenIndices(
  tokens: string[],
  highlightRaw?: string
): Set<number> {
  const highlighted = new Set<number>();
  if (!highlightRaw || !highlightRaw.trim() || tokens.length === 0) {
    return highlighted;
  }

  const normalizedTokens = tokens.map(normalizeHighlightToken);

  // Split by comma, semicolon, pipe, or newline so users can enter multiple phrases/words
  const entries = highlightRaw
    .split(/[,;|\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const entry of entries) {
    const phraseTokens = entry
      .split(/\s+/)
      .map(normalizeHighlightToken)
      .filter(Boolean);

    if (phraseTokens.length === 0) continue;

    if (phraseTokens.length === 1) {
      const target = phraseTokens[0];
      normalizedTokens.forEach((tok, idx) => {
        if (!tok) return;
        if (tok === target || (target.length >= 3 && tok.includes(target))) {
          highlighted.add(idx);
        }
      });
      continue;
    }

    // Multi-word entry: first try consecutive phrase match(es)
    let matchedConsecutive = false;
    const maxStart = normalizedTokens.length - phraseTokens.length;
    for (let i = 0; i <= maxStart; i++) {
      let allMatch = true;
      for (let j = 0; j < phraseTokens.length; j++) {
        const tok = normalizedTokens[i + j];
        const target = phraseTokens[j];
        if (!tok || (tok !== target && !(target.length >= 3 && tok.includes(target)))) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        matchedConsecutive = true;
        for (let j = 0; j < phraseTokens.length; j++) {
          highlighted.add(i + j);
        }
      }
    }

    // Smart fallback: if user typed multiple non-adjacent words separated by space (no comma),
    // highlight each matching word individually so multi-word highlighting always feels intuitive.
    if (!matchedConsecutive) {
      for (const target of phraseTokens) {
        normalizedTokens.forEach((tok, idx) => {
          if (!tok) return;
          if (tok === target || (target.length >= 3 && tok.includes(target))) {
            highlighted.add(idx);
          }
        });
      }
    }
  }

  return highlighted;
}
