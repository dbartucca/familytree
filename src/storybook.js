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
