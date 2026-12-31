// Blood relatives are the descendants of any ancestor, plus the focus person's
// descendants. Never traverse upward from a cousin into their unrelated parent.
export function collectBloodRelatives(root, peopleById) {
  const children = new Map();
  for (const person of peopleById.values()) {
    for (const id of new Set([person.father_id, person.mother_id].filter(Boolean))) {
      if (!children.has(id)) children.set(id, []);
      children.get(id).push(person.id);
    }
  }
  const ancestors = new Set([root.id]);
  const queue = [root.id];
  for (let i = 0; i < queue.length; i += 1) {
    const person = peopleById.get(queue[i]);
    for (const id of [person.father_id, person.mother_id]) {
      if (peopleById.has(id) && !ancestors.has(id)) {
        ancestors.add(id);
        queue.push(id);
      }
    }
  }
  const related = new Set(ancestors);
  const descendants = [...ancestors];
  for (let i = 0; i < descendants.length; i += 1) {
    for (const id of children.get(descendants[i]) || []) {
      if (!related.has(id)) {
        related.add(id);
        descendants.push(id);
      }
    }
  }
  return [...related].map((id) => peopleById.get(id));
}

export function collectWikipediaRelatives(root, peopleById) {
  return collectBloodRelatives(root, peopleById)
    .filter((person) => person.wikipedia?.trim());
}
