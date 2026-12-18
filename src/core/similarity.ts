export interface AddressDiffPart {
  text: string;
  isDifferent: boolean;
}

/**
 * Compare two addresses character by character and return parts for highlighting differences.
 */
export function getAddressDiff(input: string, saved: string): AddressDiffPart[] {
  const result: AddressDiffPart[] = [];
  const maxLen = Math.max(input.length, saved.length);

  for (let i = 0; i < maxLen; i++) {
    const charIn = input[i] || '';
    const charSv = saved[i] || '';
    const isDifferent = charIn.toLowerCase() !== charSv.toLowerCase();

    const last = result[result.length - 1];
    if (last && last.isDifferent === isDifferent) {
      last.text += charIn || charSv; // accumulate if same type
    } else {
      result.push({
        text: charIn || charSv,
        isDifferent,
      });
    }
  }
  return result;
}

/**
 * Check if input looks like a saved address (similar, but not exact).
 */
export function isSimilarAddress(input: string, saved: string): boolean {
  if (input === saved) return false; // exact match
  if (input.toLowerCase() === saved.toLowerCase()) return true; // case difference

  const cleanIn = input.trim();
  const cleanSv = saved.trim();

  if (Math.abs(cleanIn.length - cleanSv.length) > 5) return false;

  // Levenshtein distance or matching prefix/suffix
  let diffCount = 0;
  const maxLen = Math.max(cleanIn.length, cleanSv.length);
  for (let i = 0; i < maxLen; i++) {
    if (cleanIn[i] !== cleanSv[i]) {
      diffCount++;
    }
  }

  // If differences are small (e.g. up to 20% of length or <= 6 chars)
  return diffCount <= 6 && diffCount > 0;
}
