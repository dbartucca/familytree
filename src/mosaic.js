export function photoPersonIds(name) {
  const census = name.match(/^(\d+(?:_\d+)*)-census-\d{4}\.pdf$/i);
  if (census) return [...new Set(census[1].split("_"))];
  const match = name.match(/^(\d+(?:_\d+)*)(?:-\d+)?\.(?:jpe?g|png|gif|webp)$/i);
  if (match) return [...new Set(match[1].split("_"))];
  const individual = name.match(/^(\d+)(?:[-_ ].*)?\.(?:jpe?g|png|gif|webp|pdf)$/i);
  return individual ? [individual[1]] : [];
}

export function censusYear(path) {
  return path.match(/(?:^|\/)\d+(?:_\d+)*-census-(\d{4})\.pdf$/i)?.[1] || null;
}

export function isPortrait(path, id) {
  return /^(?:photos|data\/photos)\//.test(path)
    && path.split("/").pop().replace(/\.(?:jpe?g|png|gif|webp)$/i, "") === String(id);
}

export function portraitCandidates(id, files) {
  const priority = { jpg: 0, png: 1, jpeg: 2, webp: 3, gif: 4 };
  return files.filter((path) => {
    if (isPortrait(path, id)) return true;
    const name = path.split("/").pop();
    return /^\d+(?:_\d+)+(?:-\d+)?\.(?:jpe?g|png|gif|webp)$/i.test(name)
      && photoPersonIds(name).includes(String(id));
  }).sort((a, b) => {
    const individual = Number(isPortrait(b, id)) - Number(isPortrait(a, id));
    if (individual) return individual;
    const aName = a.split("/").pop();
    const bName = b.split("/").pop();
    const aNumber = Number(aName.match(/-(\d+)\./)?.[1] || 0);
    const bNumber = Number(bName.match(/-(\d+)\./)?.[1] || 0);
    return aNumber - bNumber
      || priority[aName.split(".").pop().toLowerCase()] - priority[bName.split(".").pop().toLowerCase()]
      || a.localeCompare(b);
  });
}

export function indexPhotoFiles(files) {
  const byPerson = new Map();
  for (const { ids, path } of files) {
    for (const id of ids) {
      if (!byPerson.has(id)) byPerson.set(id, []);
      byPerson.get(id).push(path);
    }
  }
  return byPerson;
}

export function collageFilesByPerson(people, filesByPerson) {
  const seen = new Set();
  const result = new Map();
  for (const person of people) {
    const files = (filesByPerson.get(person.id) || []).filter((path) => {
      if (seen.has(path)) return false;
      seen.add(path);
      return true;
    });
    result.set(person.id, files);
  }
  return result;
}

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
