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

export function groupArticleSections(blocks) {
  const root = { children: [] };
  const stack = [{ level: 0, children: root.children }];
  const initiallyClosed = new Set(["references", "sources", "further reading", "external links", "footnotes"]);

  for (const block of blocks) {
    const heading = /^h([1-6])$/.exec(block.tag);
    if (!heading) {
      stack[stack.length - 1].children.push({ ...block, type: "text" });
      continue;
    }
    const level = Number(heading[1]);
    while (stack[stack.length - 1].level >= level) stack.pop();
    const section = {
      type: "section",
      level,
      title: block.text,
      defaultOpen: !initiallyClosed.has(block.text.trim().replace(/\s+/g, " ").toLowerCase()),
      children: [],
    };
    stack[stack.length - 1].children.push(section);
    stack.push(section);
  }
  function filterSections(children) {
    return children.flatMap((item) => {
      if (item.type !== "section") return [item];
      const title = item.title.trim().replace(/\s+/g, " ").toLowerCase();
      if (title.includes("family tree") || title === "ancestry" || title === "contents") return [];
      return [{ ...item, children: filterSections(item.children) }];
    });
  }
  return filterSections(root.children);
}
