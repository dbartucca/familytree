export const HISTORICAL_EVENTS = [
  { year: 1066, title: "Norman Conquest of England", url: "https://en.wikipedia.org/wiki/Norman_Conquest" },
  { year: 1215, title: "Magna Carta sealed", url: "https://en.wikipedia.org/wiki/Magna_Carta" },
  { year: 1347, title: "Black Death reaches Europe", url: "https://en.wikipedia.org/wiki/Black_Death" },
  { year: 1492, title: "Columbus reaches the Americas", url: "https://en.wikipedia.org/wiki/Voyages_of_Christopher_Columbus" },
  { year: 1776, title: "United States Declaration of Independence", url: "https://en.wikipedia.org/wiki/United_States_Declaration_of_Independence" },
  { year: 1861, title: "American Civil War begins", url: "https://en.wikipedia.org/wiki/American_Civil_War" },
  { year: 1914, title: "First World War begins", url: "https://en.wikipedia.org/wiki/World_War_I" },
  { year: 1939, title: "Second World War begins", url: "https://en.wikipedia.org/wiki/World_War_II" },
  { year: 1969, title: "Apollo 11 Moon landing", url: "https://en.wikipedia.org/wiki/Apollo_11" },
];

export function peopleDuringYear(people, year) {
  return people.filter((person) => {
    const birth = Number(person.birth_year);
    const death = Number(person.death_year);
    return Number.isInteger(birth) && birth > 0 && Number.isInteger(death)
      && death >= birth && birth <= year && death >= year;
  });
}

export function namePatterns(people, field) {
  const groups = new Map();
  for (const person of people) {
    const name = (person[field] || "").trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (!groups.has(key)) groups.set(key, { name, people: [] });
    groups.get(key).people.push(person);
  }
  return [...groups.values()].sort((a, b) => b.people.length - a.people.length || a.name.localeCompare(b.name));
}

export function anniversaryEvents(people, peopleById, marriages, month, day) {
  const matches = (m, d) => Number(m) === month && Number(d) === day;
  const ids = new Set(people.map((person) => person.id));
  const birthdays = people.filter((person) => matches(person.birth_month, person.birth_day));
  const weddings = marriages.flatMap((marriage, index) => {
    const idsForMarriage = [...new Set([marriage.husband, marriage.wife].filter(Boolean))];
    if (!matches(marriage.month, marriage.day) || !idsForMarriage.some((id) => ids.has(id))) return [];
    return [{ index, marriage, partners: idsForMarriage.map((id) => peopleById.get(id)).filter(Boolean) }];
  });
  return { birthdays, weddings };
}
