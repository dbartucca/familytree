const COLUMNS = 8;
const CARD_WIDTH = 126;
const CARD_HEIGHT = 164;
const GAP = 12;
const LABEL_HEIGHT = 32;
const MARGIN = 24;

export function buildMosaic(root, peopleById, maxDepth) {
  const generations = [];
  const seen = new Set([root.id]);
  let current = [root];
  let y = MARGIN;
  let widest = 1;

  for (let depth = 0; depth <= maxDepth && current.length; depth += 1) {
    const columns = Math.min(COLUMNS, current.length);
    widest = Math.max(widest, columns);
    const nodes = current.map((person, index) => ({
      person,
      x: MARGIN + (index % COLUMNS) * (CARD_WIDTH + GAP),
      y: y + LABEL_HEIGHT + Math.floor(index / COLUMNS) * (CARD_HEIGHT + GAP),
    }));
    generations.push({ depth, y, nodes });
    y += LABEL_HEIGHT + Math.ceil(current.length / COLUMNS) * (CARD_HEIGHT + GAP) + 20;

    if (depth === maxDepth) break;
    const next = [];
    for (const person of current) {
      for (const parentId of [person.father_id, person.mother_id]) {
        const parent = peopleById.get(parentId);
        if (parent && !seen.has(parent.id)) {
          seen.add(parent.id);
          next.push(parent);
        }
      }
    }
    current = next;
  }

  return {
    generations,
    knownAncestors: seen.size - 1,
    width: MARGIN * 2 + widest * CARD_WIDTH + (widest - 1) * GAP,
    height: y + MARGIN,
  };
}

export const MOSAIC_CARD_WIDTH = CARD_WIDTH;
export const MOSAIC_CARD_HEIGHT = CARD_HEIGHT;
