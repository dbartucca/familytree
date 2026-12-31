export function buildStoryGenerations(root, peopleById) {
  const seen = new Set([root.id]);
  const generations = [];
  let current = [root];
  while (current.length) {
    generations.push(current);
    const next = [];
    for (const person of current) {
      for (const id of [person.father_id, person.mother_id]) {
        const parent = peopleById.get(id);
        if (parent && !seen.has(parent.id)) {
          seen.add(parent.id);
          next.push(parent);
        }

      }
    }
    current = next;
  }
  return generations;
}

export function storyRelationship(depth, gender) {
  if (depth === 0) return "Focused person";
  const normalizedGender = (gender || "").trim().toUpperCase();
  const parent = normalizedGender === "M" ? "Father" : normalizedGender === "F" ? "Mother" : "Parent";
  if (depth === 1) return parent;
  const grandparent = `Grand${parent.toLowerCase()}`;
  if (depth === 2) return grandparent;
  if (depth === 3) return `Great-${grandparent}`;
  return `${depth - 2}x Great-${grandparent}`;
}
