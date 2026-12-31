import { buildStoryGenerations } from "./storybook.js";

function surname(person) {
  const name = (person.last_name || "").trim().replace(/\s+/g, " ");
  return { key: name.toLocaleLowerCase(), name: name || "Unknown surname" };
}

export function buildSurnameRiver(root, peopleById) {
  const generations = buildStoryGenerations(root, peopleById);
  const depths = new Map();
  const groups = generations.map((people, depth) => {
    const byName = new Map();
    for (const person of people) {
      depths.set(person.id, depth);
      const { key, name } = surname(person);
      if (!byName.has(key)) byName.set(key, { key, name, people: [] });
      byName.get(key).people.push(person);
    }
    return [...byName.values()].sort((a, b) => b.people.length - a.people.length || a.name.localeCompare(b.name));
  });
  const links = [];
  for (let depth = 0; depth < generations.length - 1; depth += 1) {
    const counts = new Map();
    for (const child of generations[depth]) {
      for (const parentId of new Set([child.father_id, child.mother_id].filter(Boolean))) {
        if (depths.get(parentId) !== depth + 1) continue;
        const from = surname(child).key;
        const to = surname(peopleById.get(parentId)).key;
        const key = JSON.stringify([from, to]);
        const link = counts.get(key) || { depth, from, to, count: 0 };
        link.count += 1;
        counts.set(key, link);
      }
    }
    links.push(...counts.values());
  }
  return { groups, links, peopleCount: depths.size };
}
