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

export function buildStoryParts(root, peopleById, marriages) {
  const childrenByParent = new Map();
  for (const person of peopleById.values()) {
    for (const id of new Set([person.father_id, person.mother_id].filter(Boolean))) {
      if (!childrenByParent.has(id)) childrenByParent.set(id, []);
      childrenByParent.get(id).push(person);
    }
  }

  const immediate = new Map();
  const addImmediate = (person, relationship) => {
    if (!person || person.id === root.id) return;
    if (!immediate.has(person.id)) immediate.set(person.id, { person, relationships: [] });
    const relationships = immediate.get(person.id).relationships;
    if (!relationships.includes(relationship)) relationships.push(relationship);
  };
  for (const marriage of marriages) {
    const spouseId = marriage.husband === root.id ? marriage.wife
      : marriage.wife === root.id ? marriage.husband : null;
    addImmediate(peopleById.get(spouseId), "Spouse");
  }
  for (const child of childrenByParent.get(root.id) || []) {
    addImmediate(child, storyRelationship(-1, child.gender));
  }
  for (const id of [root.father_id, root.mother_id]) {
    const parent = peopleById.get(id);
    if (parent) addImmediate(parent, storyRelationship(1, parent.gender));
  }

  const displayed = new Set([root.id, ...immediate.keys()]);
  const takeUnseen = (generations) => generations.map((people, depth) => ({
    depth,
    people: people.filter((person) => {
      if (displayed.has(person.id)) return false;
      displayed.add(person.id);
      return true;
    }),
  })).filter((generation) => generation.people.length);

  const ancestors = takeUnseen(buildStoryGenerations(root, peopleById));
  const descendants = [];
  const visited = new Set([root.id]);
  let current = [root];
  while (current.length) {
    descendants.push(current);
    const next = [];
    for (const person of current) {
      for (const child of childrenByParent.get(person.id) || []) {
        if (!visited.has(child.id)) {
          visited.add(child.id);
          next.push(child);
        }
      }
    }
    current = next;
  }

  return { focus: root, immediate: [...immediate.values()], ancestors, descendants: takeUnseen(descendants) };
}

export function filterStoryGenerations(generations) {
  return generations.map(({ depth, people }) => ({
    depth,
    people: people.filter((person) => person.description?.trim() || person.wikipedia?.trim()),
  })).filter((generation) => generation.people.length);
}

export function storyRelationship(depth, gender) {
  if (depth === 0) return "Focused person";
  const normalizedGender = (gender || "").trim().toUpperCase();
  if (depth < 0) {
    const child = normalizedGender === "M" ? "Son" : normalizedGender === "F" ? "Daughter" : "Child";
    if (depth === -1) return child;
    const grandchild = `Grand${child.toLowerCase()}`;
    if (depth === -2) return grandchild;
    if (depth === -3) return `Great-${grandchild}`;
    return `${-depth - 2}x Great-${grandchild}`;
  }
  const parent = normalizedGender === "M" ? "Father" : normalizedGender === "F" ? "Mother" : "Parent";
  if (depth === 1) return parent;
  const grandparent = `Grand${parent.toLowerCase()}`;
  if (depth === 2) return grandparent;
  if (depth === 3) return `Great-${grandparent}`;
  return `${depth - 2}x Great-${grandparent}`;
}

export function groupArticleSections(blocks, { collapseAll = false, skipLead = false, excludeInitiallyClosed = false } = {}) {
  const root = { children: [] };
  const stack = [{ level: 0, children: root.children }];
  const initiallyClosed = new Set(["references", "sources", "further reading", "external links", "footnotes"]);

  for (const block of blocks) {
    const heading = /^h([1-6])$/.exec(block.tag);
    if (!heading) {
      if (!skipLead || stack.length > 1) stack[stack.length - 1].children.push({ ...block, type: "text" });
      continue;
    }
    const level = Number(heading[1]);
    while (stack[stack.length - 1].level >= level) stack.pop();
    const section = {
      type: "section",
      level,
      title: block.text,
      defaultOpen: !collapseAll && !initiallyClosed.has(block.text.trim().replace(/\s+/g, " ").toLowerCase()),
      children: [],
    };
    stack[stack.length - 1].children.push(section);
    stack.push(section);
  }
  function filterSections(children) {
    return children.flatMap((item) => {
      if (item.type !== "section") return [item];
      const title = item.title.trim().replace(/\s+/g, " ").toLowerCase();
      if (title.includes("family tree") || title === "ancestry" || title === "contents"
        || (excludeInitiallyClosed && initiallyClosed.has(title))) return [];
      return [{ ...item, children: filterSections(item.children) }];
    });
  }
  return filterSections(root.children);
}
