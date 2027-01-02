import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Baby, ChevronDown, Cross, Menu, Minus, Pause, Play, Plus, RotateCcw, Search, Sparkles, X } from "lucide-react";
import PdfPreview from "./pdf-preview.jsx";
import "./ancestor-web.css";
import { fetchWikipediaArtifacts, fetchWikipediaFullArticle, fetchWikipediaPhoto, fetchWikipediaSummary, getWikipediaPage } from "./wikipedia.js";
import { censusYear, collageFilesByPerson, collectBloodRelatives, collectWikipediaRelatives, indexPhotoFiles, isPortrait } from "./mosaic.js";
import { buildStoryParts, filterStoryGenerations, groupArticleSections, storyRelationship } from "./storybook.js";
import { buildSurnameRiver } from "./surname-river.js";
import { HISTORICAL_EVENTS, anniversaryEvents, namePatterns, peopleDuringYear } from "./family-discoveries.js";
import { GENERATION_OPTIONS, readTreeSettings, writeTreeSettings } from "./tree-url.js";
import photoFiles from "virtual:family-photos";

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;
const PHOTOS_BASE = `${import.meta.env.BASE_URL}photos/`;
const DATA_VERSION = import.meta.env.VITE_DATA_VERSION || Date.now().toString(36);
const NODE_WIDTH = 154;
const NODE_HEIGHT = 84;
const COLUMN_GAP = 174;
const ROW_GAP = 174;
const FAN_CENTER_RADIUS = 64;
const FAN_RING_WIDTH = 34;
const FAN_RING_GAP = 3;
const MIN_ZOOM = 0.06;
const MAX_ZOOM = 100;
const TIMELINE_YEAR_WIDTH = 18;
const TIMELINE_EVENT_CARD_HEIGHT = 58;
const TIMELINE_LANE_GAP = 82;
const TIMELINE_INITIAL_SCALE = 1.3;
const PHONE_WEB_SCALE = 0.7;
// Values accepted by the ?view= link parameter.
const VIEW_MODES = ["web", "fan", "mosaic", "famous", "surname-river", "historical-context", "name-origins", "anniversaries", "storybook", "timeline", "map"];
// Keep in step with the phone media query in ancestor-web.css.
const PHONE_QUERY = "(max-width: 700px), (max-height: 500px) and (pointer: coarse)";
const MAP_WIDTH = 1200;
const MAP_LATITUDE_LIMIT = 70;
function mercatorLatitudeFraction(latitude) {
  const radians = (latitude * Math.PI) / 180;
  return (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2;
}
const MAP_MERCATOR_TOP = mercatorLatitudeFraction(MAP_LATITUDE_LIMIT);
const MAP_MERCATOR_BOTTOM = mercatorLatitudeFraction(-MAP_LATITUDE_LIMIT);
const MAP_HEIGHT = MAP_WIDTH * (MAP_MERCATOR_BOTTOM - MAP_MERCATOR_TOP);
const MAP_LAYOUT = { width: MAP_WIDTH, height: MAP_HEIGHT };
const STYLE_PRESETS = [
  { id: "heritage", label: "Heritage" },
  { id: "midnight", label: "Midnight" },
  { id: "woodland", label: "Woodland" },
  { id: "ocean", label: "Ocean" },
  { id: "rose", label: "Rose" },
  { id: "slate", label: "Slate" },
  { id: "sepia", label: "Sepia" },
  { id: "emerald", label: "Emerald" },
  { id: "lavender", label: "Lavender" },
  { id: "sunset", label: "Sunset" },
];

function fetchCsv(url) {
  const versionedUrl = new URL(url, window.location.href);
  versionedUrl.searchParams.set("v", DATA_VERSION);
  return new Promise((resolve, reject) => {
    Papa.parse(versionedUrl.toString(), {
      download: true,
      header: true,
      newline: "\n",
      skipEmptyLines: true,
      transformHeader: (header) => header.replace(/^\uFEFF/, "").trim(),
      complete: (result) => resolve(result.data),
      error: (error) => reject(error),
    });
  });
}

function cleanName(value) {
  return (value || "")
    .split(/([\s'-]+)/)
    .map((part) => (/^[\s'-]+$/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()))
    .join("");
}

function formatSuffix(value) {
  return (value || "").toUpperCase();
}

function chartNameParts(person) {
  const first = cleanName(person.first_name);
  const middle = cleanName(person.middle_name);
  const last = cleanName(person.last_name || person.married_name);
  const middleInitial = middle ? `${middle.charAt(0)}.` : "";
  const suffix = formatSuffix(person.suffix);
  return {
    firstInitial: first ? `${first.charAt(0)}.` : "",
    fullGiven: [first, middleInitial].filter(Boolean).join(" "),
    surnameLine: [last, suffix].filter(Boolean).join(" "),
  };
}

function fullName(person) {
  if (!person) return "Unknown";
  return [
    ...[person.first_name, person.middle_name, person.last_name].filter(Boolean).map(cleanName),
    formatSuffix(person.suffix),
  ]
    .filter(Boolean)
    .join(" ");
}

function timelineName(person) {
  const first = cleanName(person.first_name);
  const middle = cleanName(person.middle_name);
  const last = cleanName(person.last_name || person.married_name);
  const suffix = formatSuffix(person.suffix);
  return [first, middle ? `${middle.charAt(0)}.` : "", last, suffix].filter(Boolean).join(" ");
}

function getTimelineDate(yearValue, monthValue, dayValue) {
  const year = Number(yearValue);
  if (!Number.isInteger(year) || year <= 0) return null;
  const monthNumber = Number(monthValue);
  const dayNumber = Number(dayValue);
  const month = Number.isInteger(monthNumber) && monthNumber >= 1 && monthNumber <= 12 ? monthNumber : null;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const day = month && Number.isInteger(dayNumber) && dayNumber >= 1 && dayNumber <= daysInMonth[month - 1]
    ? dayNumber
    : null;
  return { year, month, day };
}

function timelineDatePosition(date) {
  if (!date.month) return date.year + 0.5;
  const monthStarts = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const leapYear = date.year % 4 === 0 && (date.year % 100 !== 0 || date.year % 400 === 0);
  const monthDays = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const monthCenterDay = Math.ceil((monthDays[date.month - 1] + 1) / 2);
  const dayOfYear = monthStarts[date.month - 1] + (date.day || monthCenterDay) - 1 + (leapYear && date.month > 2 ? 1 : 0);
  return date.year + dayOfYear / (leapYear ? 366 : 365);
}

function formatTimelineDate(date) {
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  if (date.month && date.day) return `${monthNames[date.month - 1]} ${date.day}, ${date.year}`;
  if (date.month) return `${monthNames[date.month - 1]} ${date.year}`;
  return String(date.year);
}

function formatLocation(location) {
  const parts = [
    location.details,
    location.village,
    location.town,
    location.county,
    location.state,
    location.country,
  ].map((part) => (part || "").trim()).filter(Boolean);
  return [...new Set(parts)].join(", ") || (location.alternative || "").trim();
}

function projectMapPoint(latitude, longitude) {
  const longitudeDegrees = Math.max(-180, Math.min(180, Number(longitude)));
  const latitudeDegrees = Math.max(-MAP_LATITUDE_LIMIT, Math.min(MAP_LATITUDE_LIMIT, Number(latitude)));
  return {
    x: ((longitudeDegrees + 180) / 360) * MAP_WIDTH,
    y: (mercatorLatitudeFraction(latitudeDegrees) - MAP_MERCATOR_TOP) * MAP_WIDTH,
  };
}

function visibleMapTiles(view, viewportWidth, viewportHeight) {
  const zoom = Math.max(0, Math.min(19, 2 + Math.floor(Math.log2(Math.max(view.scale, MIN_ZOOM)))));
  const tileCount = 2 ** zoom;
  const tileSize = MAP_WIDTH / tileCount;
  const topOffset = MAP_MERCATOR_TOP * MAP_WIDTH;
  const left = Math.max(0, -view.x / view.scale);
  const right = Math.min(MAP_WIDTH, (viewportWidth - view.x) / view.scale);
  const top = Math.max(0, -view.y / view.scale);
  const bottom = Math.min(MAP_HEIGHT, (viewportHeight - view.y) / view.scale);
  if (right <= left || bottom <= top) return [];

  const firstColumn = Math.max(0, Math.floor(left / tileSize));
  const lastColumn = Math.min(tileCount - 1, Math.floor((right - 1e-6) / tileSize));
  const firstRow = Math.max(0, Math.floor((top + topOffset) / tileSize));
  const lastRow = Math.min(tileCount - 1, Math.floor((bottom + topOffset - 1e-6) / tileSize));
  const tiles = [];
  for (let x = firstColumn; x <= lastColumn; x += 1) {
    for (let y = firstRow; y <= lastRow; y += 1) {
      tiles.push({
        key: `${zoom}-${x}-${y}`,
        x: x * tileSize,
        y: y * tileSize - topOffset,
        size: tileSize,
        url: `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`,
      });
    }
  }
  return tiles;
}

function birthOrder(a, b) {
  const yearA = Number(a.birth_year);
  const yearB = Number(b.birth_year);
  const hasBirthA = Number.isFinite(yearA) && yearA > 0;
  const hasBirthB = Number.isFinite(yearB) && yearB > 0;
  if (hasBirthA !== hasBirthB) return hasBirthA ? -1 : 1;
  if (hasBirthA && yearA !== yearB) return yearA - yearB;
  if (hasBirthA && hasBirthB) {
    const monthDifference = (Number(a.birth_month) || 0) - (Number(b.birth_month) || 0);
    if (monthDifference) return monthDifference;
    const dayDifference = (Number(a.birth_day) || 0) - (Number(b.birth_day) || 0);
    if (dayDifference) return dayDifference;
  }
  return fullName(a).localeCompare(fullName(b)) || a.id.localeCompare(b.id);
}

function lifeDates(person) {
  if (!person.birth_year && !person.death_year) return "Dates unknown";
  if (!person.death_year) return `Born ${person.birth_year || "unknown"}`;
  return `${person.birth_year || "?"} – ${person.death_year}`;
}

function compactLifeDates(person) {
  if (person.birth_year && person.death_year) return `${person.birth_year} – ${person.death_year}`;
  if (person.birth_year) return `Born ${person.birth_year}`;
  if (person.death_year) return `Died ${person.death_year}`;
  return "Dates unknown";
}

function formatPersonDate(person, prefix) {
  const year = person[`${prefix}_year`];
  const month = Number(person[`${prefix}_month`]);
  const day = Number(person[`${prefix}_day`]);
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dateParts = [];
  if (month >= 1 && month <= 12) dateParts.push(monthNames[month - 1]);
  if (day) dateParts.push(day);
  if (year) dateParts.push(year);
  return dateParts.length ? dateParts.join(" ") : "Unknown";
}

// Generations actually on record in one direction, capped at the requested number.
function availableGenerations(root, limit, getRelatives) {
  let generation = [root];
  let depth = 0;
  const seen = new Set([root.id]);
  while (depth < limit) {
    generation = generation.flatMap(getRelatives).filter((person) => person && !seen.has(person.id));
    if (!generation.length) break;
    generation.forEach((person) => seen.add(person.id));
    depth += 1;
  }
  return depth;
}

export function buildWeb(root, peopleById, marriages, selectedAbove, selectedBelow, showSiblings, showSpouses) {
  const links = [];
  const families = [];
  const spouseLinks = [];
  const childrenByParent = new Map();
  for (const person of peopleById.values()) {
    const parentIds = new Set([person.father_id, person.mother_id].filter(Boolean));
    for (const parentId of parentIds) {
      if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
      childrenByParent.get(parentId).push(person);
    }
  }
  childrenByParent.forEach((children) => children.sort(birthOrder));
  const spousesByPerson = new Map();
  function addSpouses(first, second) {
    if (!first || !second || first === second || !peopleById.has(first) || !peopleById.has(second)) return;
    if (!spousesByPerson.has(first)) spousesByPerson.set(first, new Set());
    spousesByPerson.get(first).add(second);
  }
  marriages.forEach(({ husband, wife }) => {
    addSpouses(husband, wife);
    addSpouses(wife, husband);
  });
  for (const person of peopleById.values()) {
    addSpouses(person.father_id, person.mother_id);
    addSpouses(person.mother_id, person.father_id);
  }
  // Ignore selected generations that have nobody in them, so the view doesn't zoom out to empty space.
  const aboveGenerations = availableGenerations(root, selectedAbove, (person) => (
    [peopleById.get(person.father_id), peopleById.get(person.mother_id)]
  ));
  const belowGenerations = availableGenerations(root, selectedBelow, (person) => childrenByParent.get(person.id) || []);
  const rows = Array.from({ length: aboveGenerations + belowGenerations + 1 }, () => []);
  let maxOffset = 0;

  function hasRecordedParent(person) {
    return [person.father_id, person.mother_id].some((id) =>
      id && id !== person.id && peopleById.has(id));
  }

  function addAncestor(person, depth, slot, path, pathIds, childNode = null, side = null) {
    const offset = slot - (2 ** depth - 1) / 2;
    const node = {
      key: path,
      person,
      depth,
      slot,
      kind: depth === 0 ? "root" : "ancestor",
      path,
      side,
      hasMoreAncestors: depth > 0 && depth === aboveGenerations
        && [person.father_id, person.mother_id].some((parentId) => (
          parentId && !pathIds.has(parentId) && peopleById.has(parentId)
        )),
      x: offset * COLUMN_GAP,
      y: 76 + (aboveGenerations - depth) * ROW_GAP,
    };
    rows[aboveGenerations - depth].push(node);
    maxOffset = Math.max(maxOffset, Math.abs(offset));
    if (childNode) links.push({ key: `${path}-${childNode.key}`, from: node, to: childNode });
    if (depth === aboveGenerations) return node;

    for (const [index, [parentId, parentSide]] of [
      [person.father_id, "father"],
      [person.mother_id, "mother"],
    ].entries()) {
      const parent = parentId && !pathIds.has(parentId) ? peopleById.get(parentId) : null;
      if (!parent) continue;
      const nextPath = `${path}.${index}`;
      const nextPathIds = new Set(pathIds);
      nextPathIds.add(parent.id);
      addAncestor(parent, depth + 1, slot * 2 + index, nextPath, nextPathIds, node, parentSide);
    }
    return node;
  }

  function getParentBranches(person, depth, pathIds) {
    if (depth >= aboveGenerations) return [];
    return [
      [person.father_id, "father"],
      [person.mother_id, "mother"],
    ].flatMap(([parentId, side], index) => {
      const parent = parentId && !pathIds.has(parentId) ? peopleById.get(parentId) : null;
      if (!parent) return [];
      const nextPathIds = new Set(pathIds);
      nextPathIds.add(parent.id);
      return [{
        parent,
        side,
        index,
        pathIds: nextPathIds,
        width: getAncestorSubtreeWidth(parent, depth + 1, nextPathIds),
      }];
    });
  }

  function getAncestorSubtreeWidth(person, depth, pathIds) {
    const parents = getParentBranches(person, depth, pathIds);
    if (!parents.length) return 1;
    return parents.reduce((sum, parent) => sum + parent.width, 0) + parents.length - 1;
  }

  function addCompactAncestor(person, depth, offset, path, pathIds, childNode = null, side = null) {
    const node = {
      key: path,
      person,
      depth,
      slot: offset,
      kind: depth === 0 ? "root" : "ancestor",
      path,
      side,
      hasMoreAncestors: depth > 0 && depth === aboveGenerations
        && [person.father_id, person.mother_id].some((parentId) => (
          parentId && !pathIds.has(parentId) && peopleById.has(parentId)
        )),
      x: offset * COLUMN_GAP,
      y: 76 + (aboveGenerations - depth) * ROW_GAP,
    };
    rows[aboveGenerations - depth].push(node);
    maxOffset = Math.max(maxOffset, Math.abs(offset));
    if (childNode) links.push({ key: `${path}-${childNode.key}`, from: node, to: childNode });

    const parents = getParentBranches(person, depth, pathIds);
    const totalWidth = parents.reduce((sum, parent) => sum + parent.width, 0)
      + Math.max(0, parents.length - 1);
    let cursor = offset - totalWidth / 2;
    parents.forEach((parent) => {
      const parentOffset = cursor + parent.width / 2;
      addCompactAncestor(
        parent.parent,
        depth + 1,
        parentOffset,
        `${path}.${parent.index}`,
        parent.pathIds,
        node,
        parent.side,
      );
      cursor += parent.width + 1;
    });
    return node;
  }

  const rootPathIds = new Set([root.id]);
  const rootNode = aboveGenerations > 5
    ? addCompactAncestor(root, 0, 0, String(root.id), rootPathIds)
    : addAncestor(root, 0, 0, String(root.id), rootPathIds);

  function getChildFamilies(person) {
    const families = new Map();
    for (const child of childrenByParent.get(person.id) || []) {
      const partnerId = child.father_id === person.id ? child.mother_id : child.father_id;
      const key = partnerId || "";
      if (!families.has(key)) families.set(key, { partnerId, children: [] });
      families.get(key).children.push(child);
    }
    return [...families.values()]
      .map((family) => ({ ...family, children: family.children.sort(birthOrder) }))
      .sort((a, b) => birthOrder(a.children[0], b.children[0]));
  }

  function getChildOffsets(children) {
    if (!children.length) return [];
    const offsets = Array(children.length);
    const middle = Math.floor(children.length / 2);
    const childGap = 1;

    if (children.length % 2) {
      offsets[middle] = 0;
    } else {
      const left = middle - 1;
      const right = middle;
      const middleDistance = children[left].width / 2 + childGap + children[right].width / 2;
      offsets[left] = -middleDistance / 2;
      offsets[right] = middleDistance / 2;
    }

    const leftStart = middle - (children.length % 2 ? 0 : 1);
    for (let index = leftStart; index > 0; index -= 1) {
      offsets[index - 1] = offsets[index]
        - children[index].width / 2
        - childGap
        - children[index - 1].width / 2;
    }
    for (let index = middle; index < children.length - 1; index += 1) {
      offsets[index + 1] = offsets[index]
        + children[index].width / 2
        + childGap
        + children[index + 1].width / 2;
    }

    return offsets;
  }

  function getFamilyLayouts(person, depth, pathIds) {
    if (depth >= belowGenerations) return [];
    return getChildFamilies(person)
      .map((family) => {
        const children = family.children
          .filter((child) => !pathIds.has(child.id))
          .map((child) => {
            const childPathIds = new Set(pathIds);
            childPathIds.add(child.id);
            return {
              person: child,
              width: getSubtreeWidth(child, depth + 1, childPathIds),
            };
          });
        const offsets = getChildOffsets(children);
        const leftExtent = Math.max(
          0,
          ...children.map((child, index) => child.width / 2 - offsets[index]),
        );
        const rightExtent = Math.max(
          0,
          ...children.map((child, index) => child.width / 2 + offsets[index]),
        );
        return {
          ...family,
          children: children.map((child, index) => ({ ...child, offset: offsets[index] })),
          leftExtent,
          rightExtent,
          width: leftExtent + rightExtent,
        };
      })
      .filter((family) => family.children.length > 0);
  }

  function getSubtreeWidth(person, depth, pathIds) {
    const childFamilies = getFamilyLayouts(person, depth, pathIds);
    const spouseExtent = showSpouses ? (spousesByPerson.get(person.id)?.size || 0) : 0;
    if (!childFamilies.length) return 1 + spouseExtent * 2;
    const totalWidth = childFamilies.reduce((sum, family) => sum + family.width, 0)
      + Math.max(0, childFamilies.length - 1) * 2;
    let cursor = -totalWidth / 2;
    let extent = 0.5 + spouseExtent;
    for (const family of childFamilies) {
      const center = childFamilies.length === 1
        ? (family.partnerId ? 0.5 : 0)
        : cursor + family.leftExtent;
      cursor += family.width + 2;
      extent = Math.max(extent, family.leftExtent - center, family.rightExtent + center);
      if (family.partnerId && peopleById.has(family.partnerId)) {
        extent = Math.max(extent, Math.abs(2 * center) + 0.5);
      }
    }
    return extent * 2;
  }

  function addDescendants(person, depth, offset, path, pathIds, family) {
    const node = {
      key: path,
      person,
      depth: -depth,
      slot: offset,
      kind: "descendant",
      path,
      side: null,
      hasMoreDescendants: depth === belowGenerations
        && (childrenByParent.get(person.id) || []).some((child) => !pathIds.has(child.id)),
      x: offset * COLUMN_GAP,
      y: 76 + (aboveGenerations + depth) * ROW_GAP,
    };
    rows[aboveGenerations + depth].push(node);
    maxOffset = Math.max(maxOffset, Math.abs(offset));
    family.children.push(node);
    addChildren(person, depth, offset, path, pathIds, node);
  }

  function addChildren(person, depth, offset, path, pathIds, parentNode) {
    const childFamilies = getFamilyLayouts(person, depth, pathIds);
    if (!childFamilies.length) return;

    const familyGap = 2;
    const familyWidths = childFamilies.map((family) => family.width);
    const totalWidth = familyWidths.reduce((sum, width) => sum + width, 0)
      + familyGap * (childFamilies.length - 1);
    let cursor = offset - totalWidth / 2;

    childFamilies.forEach((family, familyIndex) => {
      const familyCenter = childFamilies.length === 1
        ? offset + (family.partnerId ? 0.5 : 0)
        : cursor + family.leftExtent;
      cursor += familyWidths[familyIndex] + familyGap;

      const partner = family.partnerId ? peopleById.get(family.partnerId) : null;
      let partnerNode = null;
      if (partner) {
        const partnerOffset = 2 * familyCenter - offset;
        partnerNode = {
          key: `${path}.partner.${partner.id}`,
          person: partner,
          depth: -depth,
          slot: partnerOffset,
          kind: "co-parent",
          path: `${path}.partner.${partner.id}`,
          side: parentNode.person.id === root.id ? partnerLabel(partner, root.id, "co-parent") : null,
          hasMoreAncestors: hasRecordedParent(partner),
          x: partnerOffset * COLUMN_GAP,
          y: parentNode.y,
        };
        rows[aboveGenerations + depth].push(partnerNode);
        maxOffset = Math.max(maxOffset, Math.abs(partnerOffset));
      }

      const familyNodes = {
        key: `${path}.family.${family.partnerId || "unknown"}`,
        parent: parentNode,
        partner: partnerNode,
        children: [],
      };
      families.push(familyNodes);

      family.children.forEach(({ person: child, offset: childOffset }) => {
        const nextPathIds = new Set(pathIds);
        nextPathIds.add(child.id);
        addDescendants(
          child,
          depth + 1,
          familyCenter + childOffset,
          `${path}.${child.id}`,
          nextPathIds,
          familyNodes,
        );
      });
    });
  }

  // Label the focused person's partner as husband or wife when a marriage is recorded.
  function partnerLabel(partner, personId, fallback) {
    const married = marriages.some(({ husband, wife }) =>
      (husband === partner.id && wife === personId) || (wife === partner.id && husband === personId));
    if (!married) return fallback;
    return partner.gender === "M" ? "husband" : partner.gender === "F" ? "wife" : "spouse";
  }

  if (belowGenerations > 0) {
    addChildren(root, 0, 0, String(root.id), new Set([root.id]), rootNode);
  }

  let siblingNodes = [];
  if (showSiblings) {
    const siblingIds = new Set(
      [root.father_id, root.mother_id]
        .filter(Boolean)
        .flatMap((parentId) => (childrenByParent.get(parentId) || []).map((sibling) => sibling.id))
        .filter((id) => id !== root.id),
    );
    const siblings = [...siblingIds]
      .map((id) => peopleById.get(id))
      .filter(Boolean)
      .sort(birthOrder);
    const rootRow = rows[aboveGenerations];
    let left = Math.min(...rootRow.map((node) => node.x / COLUMN_GAP));
    let right = Math.max(...rootRow.map((node) => node.x / COLUMN_GAP));
    const older = siblings.filter((person) => birthOrder(person, root) < 0);
    const younger = siblings.filter((person) => birthOrder(person, root) >= 0);
    const siblingOffsets = new Map();
    [...older].reverse().forEach((person) => siblingOffsets.set(person.id, --left));
    younger.forEach((person) => siblingOffsets.set(person.id, ++right));
    siblingNodes = siblings.map((person) => {
      const offset = siblingOffsets.get(person.id);
      const node = {
        key: `sibling.${person.id}`,
        person,
        depth: 0,
        slot: offset,
        kind: "sibling",
        path: `sibling.${person.id}`,
        side: "sibling",
        hasMoreDescendants: (childrenByParent.get(person.id) || []).some((child) => child.id !== person.id),
        x: offset * COLUMN_GAP,
        y: rootNode.y,
      };
      rootRow.push(node);
      maxOffset = Math.max(maxOffset, Math.abs(offset));
      return node;
    });
  }

  if (showSpouses) {
    const originalX = new Map(rows.flat().map((node) => [node, node.x]));
    for (const row of rows) {
      const visibleIds = new Set(row.map((node) => node.person.id));
      const ordered = [...row].sort((a, b) => a.x - b.x);
      let rightmost = -Infinity;
      for (const node of ordered) {
        node.x = Math.max(node.x, rightmost + COLUMN_GAP);
        let spouseCount = 0;
        for (const spouseId of spousesByPerson.get(node.person.id) || []) {
          if (visibleIds.has(spouseId)) continue;
          visibleIds.add(spouseId);
          spouseCount += 1;
          const spouse = {
            key: `${node.key}.spouse.${spouseId}`,
            person: peopleById.get(spouseId),
            depth: node.depth,
            kind: "co-parent",
            path: `${node.path}.spouse.${spouseId}`,
            side: node.person.id === root.id ? partnerLabel(peopleById.get(spouseId), root.id, "co-parent") : null,
            hasMoreAncestors: hasRecordedParent(peopleById.get(spouseId)),
            x: node.x + spouseCount * COLUMN_GAP,
            y: node.y,
          };
          row.push(spouse);
          spouseLinks.push({ key: spouse.key, from: node, to: spouse });
        }
        rightmost = node.x + spouseCount * COLUMN_GAP;
      }
      for (const family of families) {
        if (!row.includes(family.parent)) continue;
        const oldCenter = family.partner
          ? (originalX.get(family.parent) + originalX.get(family.partner)) / 2
          : originalX.get(family.parent);
        const newCenter = family.partner
          ? (family.parent.x + family.partner.x) / 2
          : family.parent.x;
        family.children.forEach((child) => { child.x += newCenter - oldCenter; });
      }
    }
    maxOffset = Math.max(maxOffset, ...rows.flat().map((node) => Math.abs(node.x / COLUMN_GAP)));
  }

  if (showSiblings && siblingNodes.length) {
    // Keep the focus anchored after inserting spouses to the left of it.
    const rootShift = rootNode.x;
    rows[aboveGenerations].forEach((node) => { node.x -= rootShift; });
    rows.slice(aboveGenerations + 1).flat().forEach((node) => { node.x -= rootShift; });
    const parentLinks = links.filter((link) => link.to === rootNode);
    const parents = parentLinks.map((link) => link.from);
    if (parents.length) {
      const parentCenter = parents.reduce((sum, parent) => sum + parent.x, 0) / parents.length;
      rows[aboveGenerations - 1].forEach((node) => { node.x -= parentCenter; });
      links.splice(0, links.length, ...links.filter((link) => link.to !== rootNode));
      const fullSiblings = siblingNodes.filter((node) => parents.every((parent) =>
        node.person.father_id === parent.person.id || node.person.mother_id === parent.person.id));
      families.push({
        key: `${rootNode.key}.parents`,
        parent: parents[0],
        partner: parents[1] || null,
        children: [rootNode, ...fullSiblings],
      });
      siblingNodes.filter((node) => !fullSiblings.includes(node)).forEach((node) => {
        const sharedParent = parents.find((parent) =>
          node.person.father_id === parent.person.id || node.person.mother_id === parent.person.id);
        if (sharedParent) families.push({
          key: `${node.key}.parent`,
          parent: sharedParent,
          partner: null,
          children: [node],
        });
      });
    }
    maxOffset = Math.max(maxOffset, ...rows.flat().map((node) => Math.abs(node.x / COLUMN_GAP)));
  }

  const width = Math.max(1080, maxOffset * 2 * COLUMN_GAP + NODE_WIDTH + 120);
  const height = 152 + (aboveGenerations + belowGenerations) * ROW_GAP;
  rows.flat().forEach((node) => { node.x += width / 2; });

  return {
    rows,
    links,
    families,
    spouseLinks,
    spousesByPerson,
    width,
    height,
    aboveGenerations,
    belowGenerations,
  };
}

function buildFan(root, peopleById) {
  const rows = [[]];
  const nodes = [];
  const ancestorIds = new Set();

  function add(person, depth, path, pathIds, side, startAngle, endAngle) {
    const node = { key: path, person, depth, side, x: 0, y: 0 };
    if (!rows[depth]) rows[depth] = [];
    rows[depth].push(node);
    nodes.push(node);
    if (depth > 0) ancestorIds.add(person.id);
    if (depth > 0) {
      node.startAngle = startAngle;
      node.endAngle = endAngle;
      node.innerRadius = FAN_CENTER_RADIUS + (depth - 1) * (FAN_RING_WIDTH + FAN_RING_GAP);
      node.outerRadius = node.innerRadius + FAN_RING_WIDTH;
      node.midAngle = (startAngle + endAngle) / 2;
      node.midRadius = (node.innerRadius + node.outerRadius) / 2;
      node.arcLength = (endAngle - startAngle) * node.midRadius;
      node.x = node.midRadius * Math.cos(node.midAngle);
      node.y = node.midRadius * Math.sin(node.midAngle);
    }

    const parents = [
      [person.father_id, "father"],
      [person.mother_id, "mother"],
    ].filter(([parentId]) => parentId && !pathIds.has(parentId))
      .map(([parentId, parentSide]) => ({ person: peopleById.get(parentId), side: parentSide }))
      .filter(({ person: parent }) => parent);
    if (!parents.length) return;
    const parentSpan = (endAngle - startAngle) / parents.length;

    parents.forEach(({ person: parent, side: parentSide }, index) => {
      const nextPathIds = new Set(pathIds);
      nextPathIds.add(parent.id);
      const parentStart = startAngle + index * parentSpan;
      add(
        parent,
        depth + 1,
        `${path}.${parentSide}`,
        nextPathIds,
        parentSide,
        parentStart,
        parentStart + parentSpan,
      );
    });
  }

  add(root, 0, String(root.id), new Set([root.id]), null, -Math.PI / 2, (3 * Math.PI) / 2);
  const maxDepth = rows.length - 1;
  const outerRadius = maxDepth
    ? FAN_CENTER_RADIUS + maxDepth * (FAN_RING_WIDTH + FAN_RING_GAP)
    : FAN_CENTER_RADIUS;
  const padding = NODE_WIDTH / 2 + 20;
  const size = (outerRadius + padding) * 2;
  const center = size / 2;
  nodes[0].x = center;
  nodes[0].y = center;
  nodes.slice(1).forEach((node) => {
    node.x += center;
    node.y += center;
  });

  return { nodes, maxDepth, knownAncestors: ancestorIds.size, width: size, height: size };
}

function collectRelativePeople(root, peopleById) {
  const childrenByParent = new Map();
  for (const person of peopleById.values()) {
    for (const parentId of new Set([person.father_id, person.mother_id].filter((id) => peopleById.has(id)))) {
      if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
      childrenByParent.get(parentId).push(person.id);
    }
  }

  function collectRelatives(getNextIds, direction) {
    const generations = new Map([[root.id, 0]]);
    const queue = [root.id];
    for (let index = 0; index < queue.length; index += 1) {
      const personId = queue[index];
      const person = peopleById.get(personId);
      for (const nextId of getNextIds(person)) {
        if (!peopleById.has(nextId) || generations.has(nextId)) continue;
        generations.set(nextId, generations.get(personId) + direction);
        queue.push(nextId);
      }
    }
    return generations;
  }

  const peopleByGeneration = new Map([[root.id, { person: root, generation: 0 }]]);
  const ancestors = collectRelatives((person) => [person.father_id, person.mother_id].filter(Boolean), -1);
  const descendants = collectRelatives((person) => childrenByParent.get(person.id) || [], 1);
  ancestors.forEach((generation, id) => {
    if (id !== root.id) peopleByGeneration.set(id, { person: peopleById.get(id), generation });
  });
  descendants.forEach((generation, id) => {
    if (id !== root.id && !peopleByGeneration.has(id)) {
      peopleByGeneration.set(id, { person: peopleById.get(id), generation });
    }
  });
  return peopleByGeneration;
}

function buildTimeline(root, peopleById, marriages) {
  const peopleByGeneration = collectRelativePeople(root, peopleById);
  const includedPeople = new Set(peopleByGeneration.keys());
  const events = [];
  function addPersonalEvent(person, type, date) {
    if (!date) return;
    const name = timelineName(person);
    events.push({
      key: `${type}-${person.id}`,
      type,
      date,
      position: timelineDatePosition(date),
      title: type === "birth" ? `${name} was born` : `${name} died`,
      person,
      participants: [person],
      locationId: person[`${type}_location_id`],
      people: [person.id],
      focusEvent: person.id === root.id,
    });
  }

  peopleByGeneration.forEach(({ person }) => {
    addPersonalEvent(person, "birth", getTimelineDate(person.birth_year, person.birth_month, person.birth_day));
    addPersonalEvent(person, "death", getTimelineDate(person.death_year, person.death_month, person.death_day));
  });

  marriages.forEach((marriage, index) => {
    const date = getTimelineDate(marriage.year, marriage.month, marriage.day);
    const partnerIds = [...new Set([marriage.wife, marriage.husband].filter(Boolean))];
    const relativeIds = partnerIds.filter((id) => includedPeople.has(id));
    if (!date || !relativeIds.length) return;
    const names = partnerIds.map((id) => peopleById.get(id)).filter(Boolean).map(timelineName);
    const couple = names.length > 1 ? names.join(" and ") : `${names[0] || "A relative"} and their partner`;
    events.push({
      key: `marriage-${index}-${partnerIds.join("-")}`,
      type: "marriage",
      date,
      position: timelineDatePosition(date),
      title: `${couple} got married`,
      person: peopleById.get(relativeIds[0]),
      participants: partnerIds.map((id) => peopleById.get(id)).filter(Boolean),
      locationId: marriage.location_id,
      people: relativeIds,
      focusEvent: relativeIds.includes(root.id),
    });
  });

  const rootBirth = getTimelineDate(root.birth_year, root.birth_month, root.birth_day);
  const rootDeath = getTimelineDate(root.death_year, root.death_month, root.death_day);
  const rootEvents = events.filter((event) => event.people.includes(root.id));
  const focusPosition = rootBirth && rootDeath
    ? (timelineDatePosition(rootBirth) + timelineDatePosition(rootDeath)) / 2
    : rootBirth
      ? timelineDatePosition(rootBirth)
      : rootDeath
        ? timelineDatePosition(rootDeath)
        : rootEvents[0]?.position || new Date().getFullYear() + 0.5;
  const focusYear = Math.floor(focusPosition);
  const eventYears = events.map((event) => event.date.year);
  const presentYear = new Date().getFullYear();
  const minYear = eventYears.length ? Math.min(...eventYears, focusYear) : focusYear - 50;
  const maxYear = Math.max(presentYear, ...eventYears, focusYear);

  events.sort((a, b) => a.position - b.position || a.title.localeCompare(b.title));
  const laneEnds = [];
  events.forEach((event) => {
    event.cardWidth = Math.min(440, Math.max(190, event.title.length * 5.8 + 72));
    const left = event.position * TIMELINE_YEAR_WIDTH - event.cardWidth / 2 - 14;
    let lane = laneEnds.findIndex((end) => left >= end);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = event.position * TIMELINE_YEAR_WIDTH + event.cardWidth / 2 + 14;
    event.lane = lane;
  });

  const upperLaneCount = Math.ceil(laneEnds.length / 2);
  const lowerLaneCount = Math.floor(laneEnds.length / 2);
  const axisY = 58 + upperLaneCount * TIMELINE_LANE_GAP + TIMELINE_EVENT_CARD_HEIGHT / 2 + 20;
  const height = axisY + lowerLaneCount * TIMELINE_LANE_GAP + TIMELINE_EVENT_CARD_HEIGHT / 2 + 28;
  events.forEach((event) => {
    const laneDistance = Math.floor(event.lane / 2) + 1;
    event.side = event.lane % 2 === 0 ? "above" : "below";
    event.x = event.position * TIMELINE_YEAR_WIDTH;
    event.y = axisY + (event.side === "above" ? -1 : 1) * laneDistance * TIMELINE_LANE_GAP;
  });

  return {
    events,
    axisY,
    width: (maxYear - minYear + 30) * TIMELINE_YEAR_WIDTH,
    height,
    minYear,
    maxYear,
    focusYear,
    focusX: focusPosition * TIMELINE_YEAR_WIDTH,
    focusY: axisY,
    peopleCount: peopleByGeneration.size,
  };
}

function buildMapEvents(root, peopleById, marriages) {
  const peopleByGeneration = collectRelativePeople(root, peopleById);
  const includedPeople = new Set(peopleByGeneration.keys());
  const events = [];

  function addPersonalEvent(person, type) {
    const date = getTimelineDate(person[`${type}_year`], person[`${type}_month`], person[`${type}_day`]);
    const locationId = String(person[`${type}_location_id`] || "").trim();
    if (!date && !locationId) return;
    const name = timelineName(person);
    events.push({
      key: `${type}-${person.id}`,
      type,
      date,
      title: type === "birth" ? `${name} was born` : `${name} died`,
      person,
      participants: [person],
      locationId,
    });
  }

  peopleByGeneration.forEach(({ person }) => {
    addPersonalEvent(person, "birth");
    addPersonalEvent(person, "death");
  });

  marriages.forEach((marriage, index) => {
    const partnerIds = [...new Set([marriage.wife, marriage.husband].filter(Boolean))];
    const relativeIds = partnerIds.filter((id) => includedPeople.has(id));
    const locationId = String(marriage.location_id || "").trim();
    const date = getTimelineDate(marriage.year, marriage.month, marriage.day);
    if ((!date && !locationId) || !relativeIds.length) return;
    const participants = partnerIds.map((id) => peopleById.get(id)).filter(Boolean);
    const names = participants.map(timelineName);
    const couple = names.length > 1 ? names.join(" and ") : `${names[0] || "A relative"} and their partner`;
    events.push({
      key: `marriage-${index}-${partnerIds.join("-")}`,
      type: "marriage",
      date,
      title: `${couple} got married`,
      person: peopleById.get(relativeIds[0]),
      participants,
      locationId,
    });
  });

  return events.sort((a, b) => (a.date?.year || Infinity) - (b.date?.year || Infinity) || a.title.localeCompare(b.title));
}

function migrationBranchColor(side, generation, maxDepth) {
  if (!side) return "#8b8178";
  const neutral = [139, 129, 120];
  const branch = side === "father" ? [220, 57, 67] : [63, 123, 212];
  const strength = 0.58 + 0.42 * Math.min(1, Math.abs(generation) / maxDepth);
  return `#${neutral.map((value, index) => (
    Math.round(value + (branch[index] - value) * strength).toString(16).padStart(2, "0")
  )).join("")}`;
}

function buildMapMigration(events, locationsById, focusId, peopleById) {
  const branches = { father: new Map(), mother: new Map() };
  ["father", "mother"].forEach((side) => {
    const startId = peopleById.get(focusId)?.[`${side}_id`];
    if (!startId) return;
    const queue = [{ id: startId, generation: -1 }];
    for (let index = 0; index < queue.length; index += 1) {
      const { id, generation } = queue[index];
      if (!peopleById.has(id) || branches[side].has(id)) continue;
      branches[side].set(id, generation);
      const person = peopleById.get(id);
      [person.father_id, person.mother_id].filter(Boolean).forEach((parentId) => {
        queue.push({ id: parentId, generation: generation - 1 });
      });
    }
  });
  const maxDepth = Math.max(1, ...Object.values(branches).flatMap((branch) => [...branch.values()].map(Math.abs)));
  const isAncestor = (id) => id === focusId || branches.father.has(id) || branches.mother.has(id);
  const branchFor = (id) => branches.father.has(id) ? "father" : branches.mother.has(id) ? "mother" : null;
  const generationFor = (id, side = branchFor(id)) => id === focusId ? 0 : branches[side]?.get(id) ?? 0;
  const migrationEvents = events.flatMap((event) => {
    const location = locationsById.get(event.locationId);
    const latitudeValue = String(location?.latitude || "").trim();
    const longitudeValue = String(location?.longitude || "").trim();
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    const year = event.date?.year;
    if (!latitudeValue || !longitudeValue || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(year)) return [];
    const participants = event.participants.filter((person) => isAncestor(person.id));
    if (!participants.length) return [];
    const personIds = [...new Set(participants.map((person) => person.id))];
    const branchSides = [...new Set(personIds.map(branchFor).filter(Boolean))];
    const side = branchSides.length === 1 ? branchSides[0] : null;
    const generation = side ? generationFor(personIds.find((id) => branchFor(id) === side), side) : 0;
    return [{
      ...event,
      participants,
      ...projectMapPoint(latitude, longitude),
      location,
      year,
      personIds,
      branchSides,
      color: migrationBranchColor(side, generation, maxDepth),
    }];
  }).sort((a, b) => b.year - a.year || Number(b.personIds.includes(focusId)) - Number(a.personIds.includes(focusId)) || a.title.localeCompare(b.title));
  const focusEvent = migrationEvents.find((event) => event.personIds.includes(focusId));
  const years = migrationEvents.map((event) => event.year);
  const eventsByPerson = new Map();
  const birthByPerson = new Map();
  migrationEvents.forEach((event) => {
    event.participants.forEach((person) => {
      if (!eventsByPerson.has(person.id)) eventsByPerson.set(person.id, []);
      eventsByPerson.get(person.id).push(event);
      if (event.type === "birth" && !birthByPerson.has(person.id)) birthByPerson.set(person.id, event);
    });
  });

  const edges = [];
  function addEdge(from, to, side, fromGeneration, toGeneration) {
    if (!from || !to || from.key === to.key || (from.x === to.x && from.y === to.y)) return;
    edges.push({
      key: `migration-edge-${edges.length}`,
      from,
      to,
      side,
      fromColor: migrationBranchColor(side, fromGeneration, maxDepth),
      toColor: migrationBranchColor(side, toGeneration, maxDepth),
    });
  }

  eventsByPerson.forEach((personEvents, personId) => {
    const side = branchFor(personId);
    const generation = generationFor(personId, side);
    const chronological = [...personEvents].sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
    for (let index = 1; index < chronological.length; index += 1) {
      addEdge(chronological[index - 1], chronological[index], side, generation, generation);
    }
  });

  function connectParentToChild(parentId, childId, side) {
    const childBirth = birthByPerson.get(childId);
    if (!childBirth) return;
    const parentEvents = (eventsByPerson.get(parentId) || []).filter((event) => event.year <= childBirth.year);
    const earlierEvents = parentEvents.filter((event) => event.type !== "death");
    const anchor = [...(earlierEvents.length ? earlierEvents : parentEvents)]
      .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title))[0];
    addEdge(
      anchor,
      childBirth,
      side,
      generationFor(parentId, side),
      generationFor(childId, side),
    );
  }

  ["father", "mother"].forEach((side) => {
    const branch = branches[side];
    branch.forEach((generation, childId) => {
      const child = peopleById.get(childId);
      [child.father_id, child.mother_id].filter((parentId) => branch.has(parentId)).forEach((parentId) => {
        connectParentToChild(parentId, childId, side);
      });
      if (generation === -1) connectParentToChild(childId, focusId, side);
    });
  });

  return {
    events: migrationEvents,
    edges,
    focusEventKey: focusEvent?.key || null,
    minYear: years.length ? Math.min(...years) : null,
    maxYear: years.length ? Math.max(...years) : null,
  };
}

function buildMapClusters(events, locationsById, scale) {
  const placesById = new Map();
  let unmappedEventCount = 0;
  events.forEach((event) => {
    const location = locationsById.get(event.locationId);
    const latitudeValue = String(location?.latitude || "").trim();
    const longitudeValue = String(location?.longitude || "").trim();
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    if (!latitudeValue || !longitudeValue || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      unmappedEventCount += 1;
      return;
    }
    if (!placesById.has(event.locationId)) {
      placesById.set(event.locationId, {
        location,
        ...projectMapPoint(latitude, longitude),
        events: [],
      });
    }
    placesById.get(event.locationId).events.push(event);
  });

  const places = [...placesById.values()].sort((a, b) => a.x - b.x || a.y - b.y);
  const clusters = places.map((place) => ({
    x: place.x,
    y: place.y,
    places: [place],
    events: [...place.events],
  }));
  const clusterDistance = 48 / Math.max(scale, MIN_ZOOM);
  let merged = true;
  while (merged) {
    merged = false;
    for (let first = 0; first < clusters.length && !merged; first += 1) {
      for (let second = first + 1; second < clusters.length; second += 1) {
        const left = clusters[first];
        const right = clusters[second];
        if (Math.hypot(left.x - right.x, left.y - right.y) >= clusterDistance) continue;
        const placeCount = left.places.length + right.places.length;
        left.x = (left.x * left.places.length + right.x * right.places.length) / placeCount;
        left.y = (left.y * left.places.length + right.y * right.places.length) / placeCount;
        left.places.push(...right.places);
        left.events.push(...right.events);
        clusters.splice(second, 1);
        merged = true;
        break;
      }
    }
  }
  clusters.forEach((cluster, index) => {
    cluster.key = `map-cluster-${index}`;
    cluster.events.sort((a, b) => (a.date?.year || Infinity) - (b.date?.year || Infinity) || a.title.localeCompare(b.title));
  });
  return { clusters, mappedPlaceCount: places.length, mappedEventCount: events.length - unmappedEventCount, unmappedEventCount };
}

function fanSectorPath(cx, cy, innerRadius, outerRadius, startAngle, endAngle) {
  const point = (radius, angle) => ({
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
  });
  const startOuter = point(outerRadius, startAngle);
  const endOuter = point(outerRadius, endAngle);
  const endInner = point(innerRadius, endAngle);
  const startInner = point(innerRadius, startAngle);
  if (endAngle - startAngle >= 2 * Math.PI - 1e-6) {
    const middleAngle = (startAngle + endAngle) / 2;
    const middleOuter = point(outerRadius, middleAngle);
    const middleInner = point(innerRadius, middleAngle);
    return [
      `M ${startOuter.x} ${startOuter.y}`,
      `A ${outerRadius} ${outerRadius} 0 0 1 ${middleOuter.x} ${middleOuter.y}`,
      `A ${outerRadius} ${outerRadius} 0 0 1 ${endOuter.x} ${endOuter.y}`,
      `L ${endInner.x} ${endInner.y}`,
      `A ${innerRadius} ${innerRadius} 0 0 0 ${middleInner.x} ${middleInner.y}`,
      `A ${innerRadius} ${innerRadius} 0 0 0 ${startInner.x} ${startInner.y}`,
      "Z",
    ].join(" ");
  }
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

  return [
    `M ${startOuter.x} ${startOuter.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${endOuter.x} ${endOuter.y}`,
    `L ${endInner.x} ${endInner.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${startInner.x} ${startInner.y}`,
    "Z",
  ].join(" ");
}

// Local photos (jpg, png, jpeg, then webp) win; otherwise Wikipedia supplies one.
function usePersonPhoto(person) {
  const link = String(person.wikipedia || "").trim();
  const initial = { personId: person.id, source: "jpg", wikipedia: null };
  const [state, setState] = useState(initial);
  const current = state.personId === person.id ? state : initial;

  useEffect(() => {
    if (current.source !== "wikipedia" || current.wikipedia) return undefined;
    let active = true;
    const finish = (image) => {
      if (active) setState({ personId: person.id, source: image ? "wikipedia" : "none", wikipedia: image });
    };
    Promise.resolve()
      .then(() => fetchWikipediaPhoto(link))
      .then(finish, () => finish(null));
    return () => { active = false; };
  }, [person.id, link, current.source, current.wikipedia]);

  const localUrl = `${PHOTOS_BASE}${encodeURIComponent(String(person.id))}.${current.source}`;
  const url = current.source === "jpg" || current.source === "png" || current.source === "jpeg" || current.source === "webp"
    ? localUrl
    : current.wikipedia?.src || "";

  function onError() {
    const next = current.source === "jpg" ? "png" : current.source === "png" ? "jpeg" : current.source === "jpeg" ? "webp" : current.source === "webp" && link ? "wikipedia" : "none";
    setState({ personId: person.id, source: next, wikipedia: null });
  }

  return { url, pageUrl: current.wikipedia?.pageUrl || "", onError };
}

const mosaicFilesByPerson = indexPhotoFiles(photoFiles);

function ArtifactViewer({ artifact, onClose }) {
  const dialogRef = useRef(null);
  const [imageError, setImageError] = useState(false);
  useLayoutEffect(() => {
    dialogRef.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialogRef}
      className="artifact-viewer"
      aria-label="Artifact viewer"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <header className="artifact-viewer__header">
        <span>{artifact.caption}</span>
        <button type="button" aria-label="Close artifact viewer" onClick={() => dialogRef.current.close()}><X size={20} /></button>
      </header>
      {artifact.isPdf ? (
        <iframe src={artifact.src} title={artifact.caption} />
      ) : imageError ? (
        <p role="status">The image could not be loaded. Open the source to view it.</p>
      ) : (
        <img src={artifact.src} alt={artifact.caption} onError={() => setImageError(true)} />
      )}
      <a href={artifact.pageUrl} target="_blank" rel="noreferrer">Open original source</a>
    </dialog>
  );
}

function MosaicPerson({ person, onOpen, onOpenArtifact, isFocus, focusRef, hideName = false, collage = false, collageFiles }) {
  const [artifacts, setArtifacts] = useState([]);
  const [loading, setLoading] = useState(Boolean(person.wikipedia));
  const [nearby, setNearby] = useState(false);
  const sectionRef = useRef(null);
  useEffect(() => {
    if (!person.wikipedia || !sectionRef.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNearby(true);
        observer.disconnect();
      }
    }, { rootMargin: "400px" });
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [person.wikipedia, collage]);
  useEffect(() => {
    let active = true;
    if (person.wikipedia && nearby) {
      Promise.allSettled([
        Promise.resolve().then(() => fetchWikipediaSummary(person.wikipedia)),
        Promise.resolve().then(() => fetchWikipediaArtifacts(person.wikipedia)),
      ]).then(([summary, media]) => {
        if (!active) return;
        if (media.status === "fulfilled") setArtifacts(media.value);
        // Failures are skipped silently so the gallery carries on with what did load.
        else if (summary.status === "fulfilled" && summary.value.image) setArtifacts([summary.value.image]);
        setLoading(false);
      });
    }
    return () => { active = false; };
  }, [person.wikipedia, nearby]);
  const files = collage ? collageFiles : mosaicFilesByPerson.get(person.id) || [];
  if (!isFocus && !loading && !files.length && !artifacts.length) return null;
  if (collage) {
    return (
      <section className="mosaic-collage__person" aria-label={`${fullName(person)} artifacts`}>
        {isFocus && <span className="mosaic-collage__anchor" ref={focusRef} />}
        {files.map((path, index) => {
          const url = `${import.meta.env.BASE_URL}${path.split("/").map(encodeURIComponent).join("/")}`;
          const isPdf = /\.pdf$/i.test(path);
          const caption = censusYear(path) ? `${censusYear(path)} census · ${fullName(person)}` : `Family collection · ${fullName(person)}`;
          return <button type="button" className="mosaic-collage__item" key={path} ref={index === 0 ? sectionRef : undefined} aria-label={`Open ${isPdf ? "document" : "photo"} of ${fullName(person)}`} onClick={() => onOpenArtifact({ src: url, pageUrl: url, caption, isPdf })}>
            {isPdf ? <PdfPreview url={url} className="mosaic-collage__document" /> : <img src={url} alt="" loading="lazy" />}
          </button>;
        })}
        {artifacts.map((item, index) => (
          <button type="button" className="mosaic-collage__item" key={item.fileName} ref={!files.length && index === 0 ? sectionRef : undefined} aria-label={`Open ${item.caption || item.fileName} · ${fullName(person)}`} onClick={() => onOpenArtifact({
            src: item.largeSrc || item.src, pageUrl: item.pageUrl, caption: item.caption || item.fileName,
          })}>
            <img src={item.src} alt="" loading="lazy" />
          </button>
        ))}
        {loading && <div className="mosaic-collage__loading" ref={!files.length && !artifacts.length ? sectionRef : undefined} role="status" aria-label={`Loading artifacts for ${fullName(person)}`} />}
      </section>
    );
  }
  // In Storybook a lone photo is already the chapter portrait. The empty section
  // stays so Wikipedia artifacts still load when it scrolls into view.
  if (hideName && (loading || (files.length + artifacts.length <= 1 && files.every((path) => isPortrait(path, person.id))))) {
    return <section className="mosaic-person" ref={sectionRef} />;
  }
  return (
    <section className="mosaic-person" ref={(element) => {
      sectionRef.current = element;
      if (isFocus) focusRef.current = element;
    }}>
      {hideName && <h4>Photos &amp; documents</h4>}
      {!hideName && <button type="button" className="mosaic-person__name" onClick={() => onOpen(person)}>
        {fullName(person) || "Unknown"} <span>{lifeDates(person)}</span>
      </button>}
      <div className="mosaic-person__items">
        {files.map((path) => {
          const url = `${import.meta.env.BASE_URL}${path.split("/").map(encodeURIComponent).join("/")}`;
          const label = censusYear(path) ? `${censusYear(path)} census` : "Family collection";
          return <button type="button" key={path} className="mosaic-item" onClick={() => onOpenArtifact({
            src: url, pageUrl: url, caption: `${label} · ${fullName(person)}`, isPdf: /\.pdf$/i.test(path),
          })}>
            {/\.pdf$/i.test(path) ? <PdfPreview url={url} className="mosaic-item__document" /> : <img src={url} alt={`Photo of ${fullName(person)}`} loading="lazy" />}
            <span>{label}</span>
          </button>;
        })}
        {artifacts.map((item) => (
          <button type="button" key={item.fileName} className="mosaic-item" onClick={() => onOpenArtifact({
            src: item.largeSrc || item.src, pageUrl: item.pageUrl, caption: item.caption || item.fileName,
          })}>
            <img src={item.src} alt={item.caption || item.fileName} loading="lazy" />
            <span>{item.caption || item.fileName} · Wikipedia</span>
          </button>
        ))}
      </div>
      {loading && <p>Loading Wikipedia artifacts…</p>}
      {isFocus && !loading && !files.length && !artifacts.length && <p>No artifacts are recorded for this person.</p>}
    </section>
  );
}

function MosaicGallery({ people, onOpen, onOpenArtifact, focusId }) {
  const [limit, setLimit] = useState(12);
  const [jumpPending, setJumpPending] = useState(false);
  const [collage, setCollage] = useState(false);
  const sentinel = useRef(null);
  const focusRef = useRef(null);
  const focusIndex = people.findIndex((person) => person.id === focusId);
  const focusName = cleanName(people[focusIndex]?.first_name?.trim()) || "person";
  const collageFiles = useMemo(() => collageFilesByPerson(people, mosaicFilesByPerson), [people]);
  useLayoutEffect(() => {
    if (!jumpPending || !focusRef.current) return;
    focusRef.current.scrollIntoView({ block: "start" });
    setJumpPending(false);
  }, [jumpPending, limit]);
  useEffect(() => {
    if (!sentinel.current || limit >= people.length) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLimit((value) => Math.min(value + 12, people.length));
    }, { rootMargin: "400px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [limit, people.length]);
  return (
    <div className="mosaic-gallery">
      {people.length ? <div className={collage ? "mosaic-collage" : undefined}>{people.slice(0, limit).map((person) => (
        <MosaicPerson key={person.id} person={person} onOpen={onOpen} onOpenArtifact={onOpenArtifact} isFocus={person.id === focusId} focusRef={focusRef} collage={collage} collageFiles={collageFiles.get(person.id)} />
      ))}</div> : <p>No photos or documents are recorded for these relatives.</p>}
      {limit < people.length && <div ref={sentinel} className="mosaic-gallery__more">Loading more relatives…</div>}
      <div className="mosaic-gallery__toolbar">
        <div className="mosaic-gallery__modes" role="group" aria-label="Mosaic layout">
          <button type="button" aria-pressed={!collage} onClick={() => setCollage(false)}>Gallery</button>
          <button type="button" aria-pressed={collage} onClick={() => setCollage(true)}>Collage</button>
        </div>
        <button type="button" onClick={() => {
          setLimit((value) => Math.max(value, focusIndex + 1));
          setJumpPending(true);
        }}>{`Jump to ${focusName}`}</button>
      </div>
    </div>
  );
}

function FamousRelativeCard({ person, onOpen, isFocus }) {
  const photo = usePersonPhoto(person);
  const summary = useWikipediaRequest(fetchWikipediaSummary, person.wikipedia, true);
  return (
    <article className="famous-card">
      {photo.url && <img className="famous-card__photo" src={photo.url} alt={`Portrait of ${fullName(person)}`} onError={photo.onError} loading="lazy" />}
      <div className="famous-card__body">
        {isFocus && <p className="famous-card__focus">Focused person</p>}
        <h3><button type="button" onClick={() => onOpen(person)}>{fullName(person)}</button></h3>
        <p className="famous-card__dates">{lifeDates(person)}</p>
        {summary.loading ? <p className="famous-card__note">Loading Wikipedia summary…</p>
          : summary.error ? <p className="famous-card__note" role="status">Wikipedia summary could not be loaded.</p>
            : summary.data?.extract && <p className="famous-card__summary">{summary.data.extract}</p>}
        <a href={person.wikipedia} target="_blank" rel="noreferrer">Wikipedia contributors · CC BY-SA</a>
      </div>
    </article>
  );
}

function FamousRelatives({ people, focusId, onOpen }) {
  const [limit, setLimit] = useState(12);
  const sentinel = useRef(null);
  useEffect(() => {
    if (!sentinel.current || limit >= people.length) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLimit((value) => Math.min(value + 12, people.length));
    }, { rootMargin: "400px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [limit, people.length]);
  return (
    <div className="famous-relatives" tabIndex={0} aria-label="Famous relatives">
      <header>
        <h2>Famous relatives</h2>
        <p>Recorded blood relatives with Wikipedia pages, ordered oldest to newest.</p>
      </header>
      {people.length ? <div className="famous-relatives__grid">
        {people.slice(0, limit).map((person) => <FamousRelativeCard key={person.id} person={person} onOpen={onOpen} isFocus={person.id === focusId} />)}
      </div> : <p>No recorded blood relatives have Wikipedia pages.</p>}
      {limit < people.length && <p ref={sentinel} className="famous-card__note">Loading more relatives…</p>}
    </div>
  );
}

function SurnameRiver({ river, onOpen }) {
  const [selected, setSelected] = useState(null);
  const columnWidth = 210;
  const nodeWidth = 146;
  const rowHeight = 58;
  const top = 50;
  const height = top + Math.max(...river.groups.map((groups) => groups.length)) * rowHeight + 20;
  const width = Math.max(columnWidth, river.groups.length * columnWidth);
  const colors = ["#b16e59", "#49857c", "#aa7f36", "#6684ae", "#a46a91", "#748d57", "#b77445"];
  const colorFor = (key) => {
    let hash = 0;
    for (const char of key) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
    return colors[hash % colors.length];
  };
  const position = (depth, key) => {
    const index = river.groups[depth].findIndex((group) => group.key === key);
    return { x: depth * columnWidth + 16, y: top + index * rowHeight };
  };
  return (
    <div className="surname-river" tabIndex={0} aria-label="Surname river">
      <header className="surname-river__header">
        <h2>Surname River</h2>
        <p>Birth surnames flow from the focus toward earlier generations. Select a surname to see the people in that generation.</p>
        <p>Each person appears in their closest generation; ribbons show recorded parent links between adjacent generations. Unknown surnames are grouped together.</p>
      </header>
      {selected && <section className="surname-river__selection" aria-label="Selected surname">
        <div>
          <strong>{cleanName(selected.group.name)} · {selected.depth === 0 ? "Focus" : `Generation ${selected.depth}`}</strong>
          <button type="button" onClick={() => setSelected(null)} aria-label="Close selected surname"><X size={16} /></button>
        </div>
        <div className="surname-river__people">
          {selected.group.people.map((person) => <button key={person.id} type="button" onClick={() => onOpen(person)}>{fullName(person)} <span>{lifeDates(person)}</span></button>)}
        </div>
      </section>}
      <div className="surname-river__chart" style={{ width, height }}>
        <svg width={width} height={height} aria-hidden="true">
          {river.links.map((link) => {
            const from = position(link.depth, link.from);
            const to = position(link.depth + 1, link.to);
            const startX = from.x + nodeWidth;
            const endX = to.x;
            const middle = (startX + endX) / 2;
            return <path key={JSON.stringify([link.depth, link.from, link.to])}
              d={`M ${startX} ${from.y + 21} C ${middle} ${from.y + 21}, ${middle} ${to.y + 21}, ${endX} ${to.y + 21}`}
              stroke={colorFor(link.to)} strokeWidth={Math.min(18, 2 + link.count * 2)} />;
          })}
        </svg>
        {river.groups.map((groups, depth) => (
          <div key={depth}>
            <div className="surname-river__generation" style={{ left: depth * columnWidth + 16 }}>
              {depth === 0 ? "FOCUS" : depth === 1 ? "PARENTS" : `${depth} GENERATIONS BACK`}
            </div>
            {groups.map((group) => {
              const { x, y } = position(depth, group.key);
              return <button key={group.key} type="button" className="surname-river__node"
                style={{ left: x, top: y, borderLeftColor: colorFor(group.key) }}
                aria-pressed={selected?.depth === depth && selected.group.key === group.key}
                onClick={() => setSelected({ depth, group })}>
                <strong>{cleanName(group.name)}</strong><span>{group.people.length} {group.people.length === 1 ? "person" : "people"}</span>
              </button>;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function DiscoveryPeople({ people, onOpen }) {
  return <div className="discovery__people">{people.map((person) => (
    <button type="button" key={person.id} onClick={() => onOpen(person)}>{fullName(person)} <span>{lifeDates(person)}</span></button>
  ))}</div>;
}

function HistoricalContext({ people, onOpen }) {
  const events = HISTORICAL_EVENTS.map((event) => ({ ...event, people: peopleDuringYear(people, event.year) }))
    .filter((event) => event.people.length);
  return <div className="discovery" tabIndex={0} aria-label="Historical context">
    <h2>Historical context</h2>
    <p>Selected historical events alongside recorded blood relatives whose birth and death years span the event year. Dates may be approximate; appearing here does not imply they witnessed an event.</p>
    {events.length ? events.map((event) => <details className="discovery__card" key={event.year}>
      <summary><strong>{event.year} · {event.title}</strong><span>{event.people.length} {event.people.length === 1 ? "person" : "people"}</span></summary>
      <p><a href={event.url} target="_blank" rel="noreferrer">Read about this event on Wikipedia</a></p>
      <DiscoveryPeople people={event.people.sort(birthOrder)} onOpen={onOpen} />
    </details>) : <p>No events match relatives with recorded birth and death years.</p>}
  </div>;
}

function NameOrigins({ people, onOpen }) {
  const [field, setField] = useState("first_name");
  const groups = useMemo(() => namePatterns(people, field), [people, field]);
  return <div className="discovery" tabIndex={0} aria-label="Name origins">
    <h2>Name origins &amp; patterns</h2>
    <p>Explore names in your recorded blood relatives. Names are grouped without regard to capitalization; surnames use birth names. These patterns do not establish linguistic origins.</p>
    <div className="discovery__controls" role="group" aria-label="Name type">
      <button type="button" aria-pressed={field === "first_name"} onClick={() => setField("first_name")}>First names</button>
      <button type="button" aria-pressed={field === "last_name"} onClick={() => setField("last_name")}>Surnames</button>
    </div>
    {groups.length ? groups.map((group) => <details className="discovery__card" key={group.name.toLocaleLowerCase()}>
      <summary><strong>{cleanName(group.name)}</strong><span>{group.people.length} {group.people.length === 1 ? "person" : "people"}</span></summary>
      <DiscoveryPeople people={[...group.people].sort(birthOrder)} onOpen={onOpen} />
    </details>) : <p>No names are recorded.</p>}
  </div>;
}

function AnniversarySpotlight({ people, peopleById, marriages, onOpen }) {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [day, setDay] = useState(today.getDate());
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const { birthdays, weddings } = anniversaryEvents(people, peopleById, marriages, month, day);
  return <div className="discovery" tabIndex={0} aria-label="Anniversary spotlight">
    <h2>Anniversary spotlight</h2>
    <p>Birthdays and wedding anniversaries of recorded blood relatives. Dates require a recorded month and day.</p>
    <div className="discovery__controls">
      <label>Month <select value={month} onChange={(event) => {
        const next = Number(event.target.value);
        setMonth(next);
        setDay((value) => Math.min(value, [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][next - 1]));
      }}>{monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select></label>
      <label>Day <select value={day} onChange={(event) => setDay(Number(event.target.value))}>
        {Array.from({ length: maxDay }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
      </select></label>
    </div>
    <section className="discovery__card"><h3>Birthdays</h3>
      {birthdays.length ? <DiscoveryPeople people={[...birthdays].sort(birthOrder)} onOpen={onOpen} /> : <p>No birthdays recorded for this date.</p>}
    </section>
    <section className="discovery__card"><h3>Wedding anniversaries</h3>
      {weddings.length ? weddings.map(({ index, marriage, partners }) => <div key={index} className="discovery__wedding">
        <DiscoveryPeople people={partners} onOpen={onOpen} />
        {!partners.length && <span>Names not recorded</span>}
        <span>{marriage.year ? `Married ${marriage.year}` : "Marriage year not recorded"}</span>
      </div>) : <p>No wedding anniversaries recorded for this date.</p>}
    </section>
  </div>;
}

function WikipediaArticleText({ html, isFocus, biography = false }) {
  const sections = useMemo(() => {
    const document = new DOMParser().parseFromString(html, "text/html");
    document.querySelectorAll("script, style, .mw-editsection, .infobox, #toc, .toc, .mw-table-of-contents").forEach((element) => element.remove());
    const result = [];
    function visit(element) {
      const tag = element.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag) || ["p", "li", "dt", "dd", "table", "blockquote", "pre"].includes(tag)) {
        const text = element.textContent.replace(/\s+/g, " ").trim();
        if (text) result.push({ tag, text });
        return;
      }
      Array.from(element.children).forEach(visit);
    }
    Array.from(document.body.children).forEach(visit);
    return groupArticleSections(result, {
      collapseAll: !isFocus && !biography,
      skipLead: !isFocus || biography,
      excludeInitiallyClosed: biography,
    });
  }, [html, isFocus, biography]);
  function renderSections(items) {
    return items.map((item, index) => (
      item.type === "section"
        ? <details key={index} open={item.defaultOpen} className={`storybook-chapter__section storybook-chapter__heading--h${item.level}`}>
          <summary>{item.title}</summary>
          {renderSections(item.children)}
        </details>
        : <p key={index}>{item.text}</p>
    ));
  }
  return (
    <div className="storybook-chapter__article">
      {sections.length ? renderSections(sections) : <p>No article sections are available.</p>}
    </div>
  );
}

function StoryChapterBody({ person, relationship, isFocus, peopleById, locationsById, marriages, onOpen, onOpenArtifact }) {
  const photo = usePersonPhoto(person);
  const summary = useWikipediaRequest(fetchWikipediaSummary, person.wikipedia, Boolean(person.wikipedia));
  const article = useWikipediaRequest(fetchWikipediaFullArticle, person.wikipedia, Boolean(person.wikipedia));
  const events = [];
  const locationName = (id) => {
    const location = locationsById.get(id);
    return location ? formatLocation(location) : "";
  };
  for (const [prefix, label] of [["birth", "Born"], ["death", "Died"]]) {
    const date = formatPersonDate(person, prefix);
    const location = locationName(person[`${prefix}_location_id`]);
    if (date !== "Unknown" || location) events.push({ key: prefix, label, date, location });
  }
  const weddings = marriages.filter((marriage) => marriage.husband === person.id || marriage.wife === person.id);
  return (
    <>
      <div className="storybook-chapter__intro">
        {photo.url && <img className="storybook-chapter__photo" src={photo.url} alt={`Portrait of ${fullName(person)}`} onError={photo.onError} loading="lazy" />}
        <div>
          <p className="storybook-chapter__relation">{relationship}</p>
          <h3><button type="button" onClick={() => onOpen(person)}>{fullName(person) || "Unknown"}</button></h3>
          <p className="storybook-chapter__dates">{lifeDates(person)}</p>
          {person.description && <p>{person.description}</p>}
        </div>
      </div>
      {(events.length > 0 || weddings.length > 0) && (
        <ul className="storybook-events">
          {events.filter((event) => event.key === "birth").map((event) => (
            <li key={event.key}><strong>{event.label}</strong>{event.date !== "Unknown" && ` · ${event.date}`}{event.location && ` · ${event.location}`}</li>
          ))}
          {weddings.map((wedding, index) => {
            const spouse = peopleById.get(wedding.husband === person.id ? wedding.wife : wedding.husband);
            const date = formatPersonDate({ marriage_year: wedding.year, marriage_month: wedding.month, marriage_day: wedding.day }, "marriage");
            const location = locationName(wedding.location_id);
            return <li key={index}><strong>Marriage</strong>{spouse && <> · <button type="button" onClick={() => onOpen(spouse)}>{fullName(spouse)}</button></>}{date !== "Unknown" && ` · ${date}`}{location && ` · ${location}`}</li>;
          })}
          {events.filter((event) => event.key === "death").map((event) => (
            <li key={event.key}><strong>{event.label}</strong>{event.date !== "Unknown" && ` · ${event.date}`}{event.location && ` · ${event.location}`}</li>
          ))}
        </ul>
      )}
      {[person.father_id, person.mother_id].some((id) => peopleById.has(id)) && (
        <p className="storybook-chapter__parents">
          Parents: {[...new Set([person.father_id, person.mother_id])]
            .map((id) => peopleById.get(id)).filter(Boolean).map((parent, index) => (
              <span key={parent.id}>{index > 0 && " · "}<button type="button" onClick={() => onOpen(parent)}>{fullName(parent)}</button></span>
            ))}
        </p>
      )}
      {person.wikipedia && (summary.loading
        ? <p className="storybook-chapter__note">Loading Wikipedia summary…</p>
        : summary.error
          ? <p className="storybook-chapter__note" role="status">Wikipedia summary could not be loaded.</p>
          : summary.data?.extract && <div className="storybook-chapter__summary">
            <p>{summary.data.extract}</p>
            <a href={person.wikipedia} target="_blank" rel="noreferrer">Wikipedia contributors · CC BY-SA</a>
          </div>)}
      {person.wikipedia && (
        <section className="storybook-chapter__full-article">
          <h4>Wikipedia article</h4>
          {article.loading ? <p role="status">Loading full Wikipedia article…</p>
            : article.error ? <p role="status">The full Wikipedia article could not be loaded. <a href={person.wikipedia} target="_blank" rel="noreferrer">Read it on Wikipedia</a>.</p>
              : <WikipediaArticleText html={article.data} isFocus={isFocus} />}
          {!article.loading && !article.error && <p className="storybook-chapter__article-source">
            <a href={person.wikipedia} target="_blank" rel="noreferrer">Wikipedia contributors · CC BY-SA</a>
          </p>}
        </section>
      )}
      {(person.wikipedia || mosaicFilesByPerson.has(person.id)) && (
        <div className="storybook-chapter__artifacts">
          <MosaicPerson person={person} onOpen={onOpen} onOpenArtifact={onOpenArtifact} hideName />
        </div>
      )}
      {!events.length && !weddings.length && !person.description && !person.wikipedia && !photo.url && (
        <p className="storybook-chapter__note">No life events or photos are recorded yet.</p>
      )}
    </>
  );
}

function StoryChapter({ person, ...props }) {
  const [visible, setVisible] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "400px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <article className="storybook-chapter" ref={ref}>
      {visible ? <StoryChapterBody person={person} {...props} /> : <p className="storybook-chapter__note">{fullName(person)}</p>}
    </article>
  );
}

function Storybook({ story, peopleById, locationsById, marriages, onOpen, onOpenArtifact }) {
  const [storyAvailable, setStoryAvailable] = useState(false);
  const ancestors = storyAvailable ? filterStoryGenerations(story.ancestors) : story.ancestors;
  const descendants = storyAvailable ? filterStoryGenerations(story.descendants) : story.descendants;
  const chapterProps = { peopleById, locationsById, marriages, onOpen, onOpenArtifact };
  const renderGenerations = (generations, direction) => generations.map(({ depth, people }) => (
    <div key={depth}>
      <h3>{direction === "ancestor" ? `${depth} generations back` : `${depth} generations down`}</h3>
      {people.map((person) => <StoryChapter key={person.id} person={person}
        relationship={storyRelationship(direction === "ancestor" ? depth : -depth, person.gender)} {...chapterProps} />)}
    </div>
  ));
  const scrollerRef = useRef(null);
  const stopHolding = useRef(null);
  useEffect(() => () => stopHolding.current?.(), []);
  // Chapters load as they near the screen, so hold the chosen part in place until the reader moves.
  const jumpToPart = (index) => {
    stopHolding.current?.();
    const scroller = scrollerRef.current;
    const part = scroller.querySelectorAll(".storybook-generation")[index];
    const align = () => part.scrollIntoView({ block: "start" });
    const observer = new ResizeObserver(align);
    const events = ["wheel", "touchstart", "pointerdown", "keydown"];
    const stop = () => {
      observer.disconnect();
      clearTimeout(timer);
      events.forEach((name) => scroller.removeEventListener(name, stop));
    };
    const timer = setTimeout(stop, 4000);
    events.forEach((name) => scroller.addEventListener(name, stop, { passive: true }));
    stopHolding.current = stop;
    align();
    observer.observe(scroller.firstElementChild);
  };
  return (
    <div className="storybook" ref={scrollerRef} tabIndex={0} aria-label="Family storybook">
      <div className="storybook__inner">
        <header className="storybook__cover">
          <p>THE FAMILY REGISTER</p>
          <h2>A Family Story</h2>
          <p>The family of {fullName(story.focus)}</p>
        </header>
        <section className="storybook-generation">
          <h2>Part I: {fullName(story.focus)}</h2>
          <StoryChapter person={story.focus} relationship="Focused person" isFocus {...chapterProps} />
        </section>
        <section className="storybook-generation">
          <h2>Part II: Immediate Family</h2>
          {story.immediate.length ? story.immediate.map(({ person, relationships }) => (
            <StoryChapter key={person.id} person={person} relationship={relationships.join(" · ")} {...chapterProps} />
          )) : <p className="storybook-chapter__note">No immediate family is recorded.</p>}
        </section>
        <section className="storybook-generation">
          <h2>Part III: Ancestors</h2>
          {ancestors.length ? renderGenerations(ancestors, "ancestor") : <p className="storybook-chapter__note">{storyAvailable ? "No other ancestors with stories are recorded." : "No other ancestors are recorded."}</p>}
        </section>
        <section className="storybook-generation">
          <h2>Part IV: Descendants</h2>
          {descendants.length ? renderGenerations(descendants, "descendant") : <p className="storybook-chapter__note">{storyAvailable ? "No other descendants with stories are recorded." : "No other descendants are recorded."}</p>}
        </section>
        <p className="storybook__end">End of the recorded story</p>
      </div>
      <div className="storybook-toolbar">
        <div className="storybook-toolbar__group" role="group" aria-label="Storybook filter">
          <button type="button" aria-pressed={!storyAvailable} onClick={() => setStoryAvailable(false)}>All</button>
          <button type="button" aria-pressed={storyAvailable} onClick={() => setStoryAvailable(true)}>Story Available</button>
        </div>
        <div className="storybook-toolbar__group" role="group" aria-label="Jump to part">
          {["I", "II", "III", "IV"].map((numeral, index) => (
            <button type="button" key={numeral} onClick={() => jumpToPart(index)}>Part {numeral}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function cardRelationship(node) {
  const { gender } = node.person;
  if (node.kind === "ancestor" || node.kind === "descendant") return storyRelationship(node.depth, gender);
  if (node.kind === "sibling") return gender === "M" ? "Brother" : gender === "F" ? "Sister" : "Sibling";
  // Only the focused person's partner is labelled; in-laws and other non-blood relatives are not.
  return node.side || "";
}

function PersonCard({ node, isRoot, onOpen }) {
  const person = node.person;
  const label = fullName(person);
  const nameParts = chartNameParts(person);
  const photo = usePersonPhoto(person);
  const hasPhoto = Boolean(photo.url);
  const photoId = `ancestor-photo-${String(node.key).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const nameX = hasPhoto ? 62 : 14;
  const nameWidth = NODE_WIDTH - nameX - 8;
  const givenLine = nameParts.fullGiven || nameParts.surnameLine || "Unknown";
  const surnameLine = nameParts.fullGiven ? nameParts.surnameLine : "";
  const givenWidth = Math.min(nameWidth, givenLine.length * 7.2);
  const surnameWidth = Math.min(nameWidth, surnameLine.length * 7.2);

  return (
    <g
      className={`ancestor-node${isRoot ? " ancestor-node--root" : ""}`}
      transform={`translate(${node.x - NODE_WIDTH / 2}, ${node.y - NODE_HEIGHT / 2})`}
      role="button"
      tabIndex={0}
      aria-label={`View details for ${label}`}
      onClick={() => onOpen(person)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(person);
        }
      }}
    >
      <rect className="ancestor-node__card" width={NODE_WIDTH} height={NODE_HEIGHT} rx="9" />
      {hasPhoto && (
        <>
          <defs>
            <clipPath id={photoId}>
              <rect x="8" y="16" width="46" height="52" rx="6" />
            </clipPath>
          </defs>
          <image
            className="ancestor-node__photo"
            href={photo.url}
            x="8"
            y="16"
            width="46"
            height="52"
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${photoId})`}
            onError={photo.onError}
          />
          <rect className="ancestor-node__photo-frame" x="8" y="16" width="46" height="52" rx="6" />
        </>
      )}
      <text className="ancestor-node__name" x={nameX} y={surnameLine ? 38 : 46} textLength={givenWidth} lengthAdjust="spacingAndGlyphs">
        {givenLine}
      </text>
      {surnameLine && (
        <text className="ancestor-node__name" x={nameX} y="54" textLength={surnameWidth} lengthAdjust="spacingAndGlyphs">
          {surnameLine}
        </text>
      )}
      <text className="ancestor-node__dates" x={nameX} y="68">
        {hasPhoto ? compactLifeDates(person) : lifeDates(person)}
      </text>
      <text className="ancestor-node__detail" x={NODE_WIDTH - 14} y="13" textAnchor="end">
        {isRoot ? "FOCUS" : cardRelationship(node).toUpperCase().replace(/(\d)X /, "$1x ")}
      </text>
    </g>
  );
}

const WIKIPEDIA_TABS = [["summary", "Summary"], ["biography", "Biography"], ["artifacts", "Artifacts"]];

function useWikipediaRequest(load, link, enabled) {
  const [state, setState] = useState({ link: "", data: null, error: "" });

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    setState({ link: "", data: null, error: "" });
    Promise.resolve()
      .then(() => load(link))
      .then(
        (data) => { if (active) setState({ link, data, error: "" }); },
        (error) => { if (active) setState({ link, data: null, error: error.message || "Wikipedia content could not be loaded." }); },
      );
    return () => { active = false; };
  }, [load, link, enabled]);

  return { ...state, loading: state.link !== link };
}

function WikipediaPersonSection({ person, localFiles, onOpenArtifact }) {
  const [tab, setTab] = useState("summary");
  const hasWikipedia = Boolean(String(person.wikipedia || "").trim());
  const tabs = hasWikipedia ? WIKIPEDIA_TABS : WIKIPEDIA_TABS.filter(([id]) => id !== "biography");
  const summary = useWikipediaRequest(fetchWikipediaSummary, person.wikipedia, hasWikipedia);
  const article = useWikipediaRequest(fetchWikipediaFullArticle, person.wikipedia, hasWikipedia && tab === "biography");
  const artifacts = useWikipediaRequest(fetchWikipediaArtifacts, person.wikipedia, hasWikipedia && tab === "artifacts");
  const request = tab === "summary" ? summary : tab === "biography" ? article : artifacts;

  function onTabKeyDown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = tabs.findIndex(([id]) => id === tab);
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length][0];
    setTab(next);
    document.getElementById(`wikipedia-tab-${next}`)?.focus();
  }

  let page;
  try {
    page = getWikipediaPage(person.wikipedia);
  } catch {
    page = null;
  }

  return (
    <section className="ancestor-person-panel__section ancestor-wikipedia" aria-label={hasWikipedia ? "Wikipedia and artifacts" : "Family records"}>
      <h3>{hasWikipedia ? "Wikipedia" : "Family records"}</h3>
      <div className="ancestor-wikipedia__tabs" role="tablist" aria-label={hasWikipedia ? "Wikipedia and artifacts" : "Family records"}>
        {tabs.map(([id, label]) => (
          <button
            type="button"
            key={id}
            id={`wikipedia-tab-${id}`}
            role="tab"
            aria-selected={tab === id}
            aria-controls="wikipedia-tabpanel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={onTabKeyDown}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        id="wikipedia-tabpanel"
        className="ancestor-wikipedia__content"
        role="tabpanel"
        aria-labelledby={`wikipedia-tab-${tab}`}
        aria-live="polite"
        tabIndex={0}
      >
        {tab === "artifacts" && localFiles.length > 0 && (
          <ul className="ancestor-wikipedia__artifacts">
            {localFiles.map((path) => {
              const url = `${import.meta.env.BASE_URL}${path.split("/").map(encodeURIComponent).join("/")}`;
              const isPdf = /\.pdf$/i.test(path);
              const name = path.split("/").pop().replace(/\.[^.]+$/, "");
              const caption = censusYear(path) ? `${censusYear(path)} census · ${fullName(person)}` : /-obituary$/i.test(name) ? `Obituary · ${fullName(person)}` : `Family collection · ${name}`;
              return (
                <li key={path}>
                  <button type="button" onClick={() => onOpenArtifact({ src: url, pageUrl: url, caption, isPdf })}>
                    {isPdf ? <PdfPreview url={url} className="ancestor-wikipedia__document" /> : <img src={url} alt="" loading="lazy" />}
                    <span>{caption}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!hasWikipedia ? (
          tab === "summary" ? <p>{person.description || "No family biography is recorded."}</p> : null
        ) : request.loading ? (
          <p>Loading Wikipedia information…</p>
        ) : request.error ? (
          <p role="status">{request.error}</p>
        ) : tab === "summary" ? (
          summary.data.extract ? (
            <>
              {summary.data.description && <p className="ancestor-wikipedia__description">{summary.data.description}</p>}
              <p>{summary.data.extract}</p>
            </>
          ) : (
            <p>No summary is available for this article.</p>
          )
        ) : tab === "biography" ? (
          <WikipediaArticleText html={article.data} biography />
        ) : artifacts.data.length ? (
          <ul className="ancestor-wikipedia__artifacts">
            {artifacts.data.map((item) => (
              <li key={item.fileName}>
                <button type="button" onClick={() => onOpenArtifact({
                  src: item.largeSrc || item.src, pageUrl: item.pageUrl, caption: item.caption || item.fileName,
                })}>
                  <img src={item.src} alt={item.caption || item.fileName} loading="lazy" />
                  <span>{item.caption || item.fileName.replace(/\.[^.]+$/, "")}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : localFiles.length ? null : (
          <p>No photos or documents are available for this article.</p>
        )}
      </div>
      {page && (
        <p className="ancestor-wikipedia__attribution">
          <a href={page.articleUrl} target="_blank" rel="noreferrer">Wikipedia contributors</a>
          {" · "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA</a>
        </p>
      )}
    </section>
  );
}

export function descendantArrowX(node, web) {
  const spouseIds = web.spousesByPerson.get(node.person.id);
  const partners = [
    ...web.spouseLinks.flatMap(({ from, to }) => (
      from === node ? [to] : to === node ? [from] : []
    )),
    ...web.families.flatMap(({ parent, partner }) => (
      !partner ? [] : parent === node ? [partner] : partner === node ? [parent] : []
    )),
    ...(web.rows.find((row) => row.includes(node)) || []).filter((candidate) =>
      candidate !== node && spouseIds?.has(candidate.person.id)),
  ];
  const closest = partners.reduce((best, partner) => (
    !best || Math.abs(partner.x - node.x) < Math.abs(best.x - node.x) ? partner : best
  ), null);
  return closest ? (node.x + closest.x) / 2 : node.x;
}

function BoundaryArrow({ node, direction, onCenter, x = node.x }) {
  const isUp = direction === "up";
  const personName = fullName(node.person);
  const y = node.y + (isUp ? -1 : 1) * (NODE_HEIGHT / 2 + 18);

  return (
    <g
      className="ancestor-boundary-arrow"
      transform={`translate(${x} ${y})`}
      role="button"
      tabIndex={0}
      aria-label={`Center chart on ${personName} to see ${isUp ? "earlier ancestors" : "more descendants"}`}
      onClick={(event) => {
        event.stopPropagation();
        onCenter(node.person.id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          onCenter(node.person.id);
        }
      }}
    >
      <circle className="ancestor-boundary-arrow__background" r="11" />
      <path
        className="ancestor-boundary-arrow__icon"
        d={isUp ? "M 0 5 V -5 M -4 -1 L 0 -5 L 4 -1" : "M 0 -5 V 5 M -4 1 L 0 5 L 4 1"}
      />
    </g>
  );
}

function WeddingRingsIcon({ className, x, y }) {
  return (
    <svg className={className} x={x} y={y} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="13" r="6" />
      <circle cx="15" cy="13" r="6" />
    </svg>
  );
}

function TimelineChart({ chart, selectedYear, onOpenEvent }) {
  const firstGridYear = Math.ceil(chart.minYear / 10) * 10;
  const yearLines = [];
  for (let year = firstGridYear; year <= chart.maxYear; year += 10) {
    yearLines.push(year);
  }
  const startX = (chart.minYear - 10) * TIMELINE_YEAR_WIDTH;
  const endX = (chart.maxYear + 10) * TIMELINE_YEAR_WIDTH;

  return (
    <>
      {yearLines.map((year) => (
        <line
          key={`timeline-grid-${year}`}
          className={`ancestor-timeline-grid${year % 50 === 0 ? " ancestor-timeline-grid--major" : ""}`}
          x1={year * TIMELINE_YEAR_WIDTH}
          x2={year * TIMELINE_YEAR_WIDTH}
          y1="0"
          y2={chart.height}
        />
      ))}
      <line
        className="ancestor-timeline-cursor"
        x1={(selectedYear + 0.5) * TIMELINE_YEAR_WIDTH}
        x2={(selectedYear + 0.5) * TIMELINE_YEAR_WIDTH}
        y1="0"
        y2={chart.height}
      />
      <line className="ancestor-timeline-axis-line" x1={startX} x2={endX} y1={chart.axisY} y2={chart.axisY} />
      {chart.events.map((event) => (
        <g key={`timeline-connector-${event.key}`}>
          <line
            className="ancestor-timeline-event-connector"
            x1={event.x}
            x2={event.x}
            y1={chart.axisY}
            y2={event.y + (event.side === "above" ? 1 : -1) * (TIMELINE_EVENT_CARD_HEIGHT / 2)}
          />
          <circle
            className={`ancestor-timeline-axis-marker ancestor-timeline-axis-marker--${event.type}`}
            cx={event.x}
            cy={chart.axisY}
            r="5"
          />
        </g>
      ))}
      {chart.events.map((event) => {
        const iconX = -event.cardWidth / 2 + 25;
        const textX = -event.cardWidth / 2 + 48;
        const titleLength = Math.min(event.title.length * 5.2, event.cardWidth - 58);
        const eventDate = formatTimelineDate(event.date);
        return (
          <g
            key={event.key}
            className={`ancestor-timeline-event ancestor-timeline-event--${event.type}${event.focusEvent ? " ancestor-timeline-event--focus" : ""}`}
            transform={`translate(${event.x} ${event.y})`}
            role="button"
            tabIndex={0}
            aria-label={`${eventDate}: ${event.title}`}
            onClick={() => onOpenEvent(event)}
            onKeyDown={(keyboardEvent) => {
              if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
                keyboardEvent.preventDefault();
                onOpenEvent(event);
              }
            }}
          >
            <rect
              className="ancestor-timeline-event__card"
              x={-event.cardWidth / 2}
              y={-TIMELINE_EVENT_CARD_HEIGHT / 2}
              width={event.cardWidth}
              height={TIMELINE_EVENT_CARD_HEIGHT}
              rx="8"
            />
            {event.type === "birth" && <Baby className="ancestor-timeline-event__icon" x={iconX - 10} y="-10" size={20} aria-hidden="true" />}
            {event.type === "death" && <Cross className="ancestor-timeline-event__icon" x={iconX - 10} y="-10" size={20} aria-hidden="true" />}
            {event.type === "marriage" && (
              <WeddingRingsIcon
                className="ancestor-timeline-event__icon ancestor-timeline-event__icon--rings"
                x={iconX - 12}
                y="-12"
              />
            )}
            <text
              className="ancestor-timeline-event__title"
              x={textX}
              y="-3"
              textLength={titleLength}
              lengthAdjust="spacingAndGlyphs"
            >
              {event.title}
            </text>
            <text className="ancestor-timeline-event__date" x={textX} y="14">{eventDate}</text>
            <title>{`${eventDate} · ${event.title}`}</title>
          </g>
        );
      })}
    </>
  );
}

function migrationCurve(from, to, side) {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (!distance) return null;
  const direction = side === "mother" ? -1 : 1;
  const curve = Math.min(90, Math.max(12, distance * 0.16)) * direction;
  const controlX = (from.x + to.x) / 2 - (deltaY / distance) * curve;
  const controlY = (from.y + to.y) / 2 + (deltaX / distance) * curve;
  return `M ${from.x} ${from.y} Q ${controlX} ${controlY} ${to.x} ${to.y}`;
}

function MapMigrationLayer({ events, edges, year, focusEventKey, focusId, scale }) {
  const visibleEvents = events.filter((event) => event.year >= year || event.key === focusEventKey);
  const visibleEventKeys = new Set(visibleEvents.map((event) => event.key));
  const visibleEdges = edges.filter((edge) => visibleEventKeys.has(edge.from.key) && visibleEventKeys.has(edge.to.key));

  return (
    <g className="ancestor-map-migration">
      <defs>
        {visibleEdges.map((edge) => (
          <linearGradient
            key={edge.key}
            id={edge.key}
            gradientUnits="userSpaceOnUse"
            x1={edge.from.x}
            y1={edge.from.y}
            x2={edge.to.x}
            y2={edge.to.y}
          >
            <stop offset="0%" stopColor={edge.fromColor} />
            <stop offset="100%" stopColor={edge.toColor} />
          </linearGradient>
        ))}
      </defs>
      <g className="ancestor-map-migration__paths">
        {visibleEdges.map((edge) => {
          const path = migrationCurve(edge.from, edge.to, edge.side);
          if (!path) return null;
          return (
            <path
              key={edge.key}
              className={`ancestor-map-migration__path ancestor-map-migration__path--${edge.side || "focus"}`}
              d={path}
              stroke={`url(#${edge.key})`}
            />
          );
        })}
      </g>
      {visibleEvents.map((event) => {
        const isFocus = event.personIds.includes(focusId);
        const radius = (isFocus ? 7 : 5) / Math.max(scale, MIN_ZOOM);
        return (
          <g
            key={`migration-event-${event.key}`}
            className={`ancestor-map-migration__event${isFocus ? " ancestor-map-migration__event--focus" : ""}`}
            transform={`translate(${event.x} ${event.y})`}
            style={{ color: event.color }}
          >
            <circle r={radius} fill={event.color} />
            <title>{`${event.year}: ${event.title} · ${formatLocation(event.location)}`}</title>
          </g>
        );
      })}
    </g>
  );
}

function MapMigrationControls({ available, playing, year, minYear, maxYear, onToggle, onReset }) {
  const finished = year !== null && year <= minYear;
  const label = playing ? "Pause migration" : finished ? "Replay migration" : year === null ? "Animate migration" : "Resume migration";
  const Icon = playing ? Pause : finished ? RotateCcw : Play;

  return (
    <div className="ancestor-map-migration-controls">
      <button type="button" onClick={onToggle} disabled={!available} aria-label={label}>
        <Icon size={15} /> {label}
      </button>
      {year !== null && (
        <>
          <span aria-live="polite">Rewinding through {year}</span>
          <button type="button" onClick={onReset} aria-label="Reset map animation"><X size={14} /></button>
        </>
      )}
      {!available && <span>{maxYear === null ? "No dated locations to animate" : "Events span only one year"}</span>}
    </div>
  );
}

function MapChart({ clusters, migration, migrationYear, focusId, scale, view, viewportWidth, viewportHeight, onSelectCluster }) {
  const [failedTileUrls, setFailedTileUrls] = useState(() => new Set());
  const tiles = visibleMapTiles(view, viewportWidth, viewportHeight);
  const failedVisibleTiles = tiles.some((tile) => failedTileUrls.has(tile.url));
  const mapScale = Math.max(scale, MIN_ZOOM);

  return (
    <>
      <rect className="ancestor-map-background" width={MAP_WIDTH} height={MAP_HEIGHT} />
      <defs>
        <clipPath id="ancestor-map-tile-clip">
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} />
        </clipPath>
      </defs>
      <g className="ancestor-map-tiles" clipPath="url(#ancestor-map-tile-clip)">
        {tiles.map((tile) => (
          <image
            key={tile.key}
            href={tile.url}
            x={tile.x}
            y={tile.y}
            width={tile.size}
            height={tile.size}
            preserveAspectRatio="none"
            onError={() => setFailedTileUrls((current) => new Set(current).add(tile.url))}
            onLoad={() => setFailedTileUrls((current) => {
              if (!current.has(tile.url)) return current;
              const next = new Set(current);
              next.delete(tile.url);
              return next;
            })}
          />
        ))}
      </g>
      {failedVisibleTiles && (
        <g className="ancestor-map-tile-error" role="status" aria-live="polite">
          <rect
            x={MAP_WIDTH / 2 - 210 / mapScale}
            y={MAP_HEIGHT / 2 - 34 / mapScale}
            width={420 / mapScale}
            height={68 / mapScale}
            rx="8"
          />
          <text x={MAP_WIDTH / 2} y={MAP_HEIGHT / 2 - 3 / mapScale} style={{ fontSize: 13 / mapScale }}>
            OpenStreetMap tiles could not load
          </text>
          <text x={MAP_WIDTH / 2} y={MAP_HEIGHT / 2 + 17 / mapScale} style={{ fontSize: 11 / mapScale }}>
            Check your internet connection
          </text>
        </g>
      )}
      {migrationYear !== null ? (
        <MapMigrationLayer
          events={migration.events}
          edges={migration.edges}
          year={migrationYear}
          focusEventKey={migration.focusEventKey}
          focusId={focusId}
          scale={scale}
        />
      ) : clusters.map((cluster) => {
        const count = cluster.events.length;
        const mapScale = Math.max(scale, MIN_ZOOM);
        const zoomFactor = Math.sqrt(mapScale);
        const radius = Math.max(4, Math.min(16, 8 + Math.log2(count) * 1.5) / zoomFactor) / mapScale;
        const haloPadding = Math.max(1.25, 4 / zoomFactor) / mapScale;
        const fontSize = Math.max(4.5, 10 / zoomFactor) / mapScale;
        const locationLabel = cluster.places.length === 1
          ? formatLocation(cluster.places[0].location)
          : `${cluster.places.length} nearby places`;
        return (
          <g
            key={cluster.key}
            className="ancestor-map-cluster"
            transform={`translate(${cluster.x} ${cluster.y})`}
            role="button"
            tabIndex={0}
            aria-label={`${count} ${count === 1 ? "event" : "events"} at ${locationLabel}`}
            onClick={() => onSelectCluster(cluster)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectCluster(cluster);
              }
            }}
          >
            <circle className="ancestor-map-cluster__halo" r={radius + haloPadding} />
            <circle className="ancestor-map-cluster__marker" r={radius} />
            <text className="ancestor-map-cluster__count" y={fontSize * 0.35} fontSize={fontSize}>{count}</text>
            <title>{`${count} ${count === 1 ? "event" : "events"} · ${locationLabel}`}</title>
          </g>
        );
      })}
    </>
  );
}

function MapClusterPanel({ cluster, onClose, onOpenEvent, locationsById }) {
  const locationNames = [...new Set(cluster.places.map(({ location }) => formatLocation(location)).filter(Boolean))];
  const heading = locationNames.length === 1 ? locationNames[0] : `${cluster.places.length} nearby places`;

  return (
    <aside className="ancestor-person-panel ancestor-map-panel" aria-label={`Map events: ${heading}`}>
      <div className="ancestor-person-panel__header">
        <span>MAP CLUSTER</span>
        <button type="button" aria-label="Close map cluster details" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="ancestor-person-panel__identity">
        <div>
          <h2>{heading || "Unspecified location"}</h2>
          <p>{cluster.events.length} recorded events</p>
        </div>
      </div>
      {locationNames.length > 1 && (
        <section className="ancestor-person-panel__section">
          <h3>Nearby places</h3>
          <p>{locationNames.slice(0, 5).join(" · ")}{locationNames.length > 5 ? ` · +${locationNames.length - 5} more` : ""}</p>
        </section>
      )}
      <section className="ancestor-person-panel__section ancestor-map-panel__events">
        <h3>Events</h3>
        <div className="ancestor-person-panel__parents">
          {cluster.events.map((event) => {
            const date = event.date ? formatTimelineDate(event.date) : "Date not recorded";
            const location = event.locationId ? locationsById.get(event.locationId) : null;
            return (
              <button type="button" key={event.key} onClick={() => onOpenEvent(event)}>
                <strong>{event.title}</strong>
                <span>{date}{location ? ` · ${formatLocation(location)}` : ""}</span>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}

function TimelineYearAxis({ view, width }) {
  if (!width || !view.scale) return null;
  const minVisibleYear = (-view.x / view.scale) / TIMELINE_YEAR_WIDTH;
  const maxVisibleYear = ((width - view.x) / view.scale) / TIMELINE_YEAR_WIDTH;
  const desiredStep = 100 / (TIMELINE_YEAR_WIDTH * view.scale);
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, desiredStep)));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude)
    .find((candidate) => candidate >= desiredStep) || 10 * magnitude;
  const ticks = [];
  for (let year = Math.ceil(minVisibleYear / step) * step; year <= maxVisibleYear; year += step) {
    ticks.push(year);
  }

  return (
    <div className="ancestor-timeline-axis" aria-hidden="true">
      {ticks.map((year) => (
        <span
          key={year}
          className={year % 50 === 0 ? "ancestor-timeline-axis__tick ancestor-timeline-axis__tick--major" : "ancestor-timeline-axis__tick"}
          style={{ left: year * TIMELINE_YEAR_WIDTH * view.scale + view.x }}
        >
          {year}
        </span>
      ))}
    </div>
  );
}

function FamilyConnector({ family }) {
  if (!family.children.length) return null;
  const { parent, partner, children } = family;
  const orderedChildren = [...children].sort((a, b) => a.x - b.x);
  const junctionX = partner ? (parent.x + partner.x) / 2 : parent.x;
  const junctionY = parent.y + NODE_HEIGHT / 2 + 12;
  const branchY = orderedChildren[0].y - NODE_HEIGHT / 2 - 18;
  const childStart = orderedChildren[0].x;
  const childEnd = orderedChildren[orderedChildren.length - 1].x;
  const segments = [];

  if (partner) {
    segments.push(`M ${parent.x} ${parent.y + NODE_HEIGHT / 2} V ${junctionY}`);
    segments.push(`M ${partner.x} ${partner.y + NODE_HEIGHT / 2} V ${junctionY}`);
    segments.push(`M ${parent.x} ${junctionY} H ${partner.x}`);
  } else {
    segments.push(`M ${parent.x} ${parent.y + NODE_HEIGHT / 2} V ${junctionY}`);
  }

  segments.push(`M ${junctionX} ${junctionY} V ${branchY}`);
  segments.push(`M ${Math.min(junctionX, childStart)} ${branchY} H ${Math.max(junctionX, childEnd)}`);
  orderedChildren.forEach((child) => {
    segments.push(`M ${child.x} ${branchY} V ${child.y - NODE_HEIGHT / 2}`);
  });

  return (
    <g className="ancestor-family-connector" pointerEvents="none">
      <path className="ancestor-family-link" d={segments.join(" ")} />
    </g>
  );
}

function FanChart({ chart, scale, onOpen }) {
  const center = chart.width / 2;

  return chart.nodes.slice(1).map((node) => {
    const personName = fullName(node.person);
    const nameParts = chartNameParts(node.person);
    const tangent = (node.midAngle * 180) / Math.PI + 90;
    const textAngle = tangent > 90 && tangent < 270 ? tangent + 180 : tangent;
    const screenArcLength = node.arcLength * scale;
    const availableTextWidth = screenArcLength - 12;
    const radialRoom = FAN_RING_WIDTH * scale - 4;
    const labelLines = [];
    if (nameParts.surnameLine && nameParts.surnameLine.length * 6.2 <= availableTextWidth) {
      labelLines.push(nameParts.surnameLine);
      if (radialRoom >= 22 && nameParts.firstInitial && nameParts.firstInitial.length * 6.2 <= availableTextWidth) {
        labelLines.unshift(nameParts.firstInitial);
      }
      if (radialRoom >= 22 && nameParts.fullGiven && nameParts.fullGiven.length * 6.2 <= availableTextWidth) {
        labelLines[0] = nameParts.fullGiven;
      }
    } else if (!nameParts.surnameLine && nameParts.fullGiven.length * 6.2 <= availableTextWidth) {
      labelLines.push(nameParts.fullGiven);
    }
    const showLabel = labelLines.length > 0;
    const showDates = showLabel
      && Boolean(node.person.birth_year || node.person.death_year)
      && screenArcLength >= 110
      && radialRoom >= 32;
    const path = fanSectorPath(
      center,
      center,
      node.innerRadius,
      node.outerRadius,
      node.startAngle,
      node.endAngle,
    );

    return (
      <g
        key={node.key}
        className="ancestor-fan-sector"
        role="button"
        tabIndex={0}
        aria-label={`View details for ${personName}, ${node.depth} generations back`}
        onClick={() => onOpen(node.person)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen(node.person);
          }
        }}
      >
        <title>{`${personName} · ${node.depth} generations back`}</title>
        <path
          className={node.person.gender === "F" ? "ancestor-fan-sector__shape ancestor-fan-sector__shape--female" : "ancestor-fan-sector__shape"}
          d={path}
        />
        {showLabel && (
          <g
            className="ancestor-fan-sector__label"
            transform={`translate(${node.x} ${node.y}) rotate(${textAngle})`}
            textAnchor="middle"
            pointerEvents="none"
          >
            {labelLines.map((line, index) => (
              <text key={line} x="0" y={(labelLines.length === 1 ? (showDates ? -3 : 4) : index === 0 ? -5 : 7) / scale} fontSize={11 / scale}>
                {line}
              </text>
            ))}
            {showDates && (
              <text className="ancestor-fan-sector__dates" x="0" y={(labelLines.length === 1 ? 9 : 17) / scale} fontSize={8 / scale}>
                {lifeDates(node.person)}
              </text>
            )}
          </g>
        )}
      </g>
    );
  });
}

function PersonDetailsPanel({ person, peopleById, marriages, onClose, onCenter, onOpen, onOpenArtifact }) {
  const photo = usePersonPhoto(person);
  const localFiles = mosaicFilesByPerson.get(person.id) || [];
  const hasWikipedia = Boolean(String(person.wikipedia || "").trim());
  const hasArtifactSection = hasWikipedia || localFiles.length > 1 || localFiles.some((path) => !isPortrait(path, person.id));
  const centerName = cleanName(person.first_name?.trim())
    || cleanName(person.last_name?.trim())
    || cleanName(person.married_name?.trim())
    || "Person";
  const parents = [
    ["Father", person.father_id],
    ["Mother", person.mother_id],
  ].map(([label, id]) => ({ label, person: id ? peopleById.get(id) : null }))
    .filter(({ person: parent }) => parent);
  const people = [...peopleById.values()];
  const children = people
    .filter((child) => child.father_id === person.id || child.mother_id === person.id)
    .sort(birthOrder);
  const siblings = people
    .filter((candidate) => candidate.id !== person.id && (
      (person.father_id && candidate.father_id === person.father_id)
      || (person.mother_id && candidate.mother_id === person.mother_id)
    ))
    .sort(birthOrder);
  const spouseById = new Map();
  marriages.forEach((marriage) => {
    const spouseId = marriage.husband === person.id
      ? marriage.wife
      : marriage.wife === person.id
        ? marriage.husband
        : "";
    if (!spouseId || spouseId === person.id || !peopleById.has(spouseId)) return;
    if (!spouseById.has(spouseId)) spouseById.set(spouseId, []);
    const date = formatPersonDate(marriage, "marriage");
    if (date !== "Unknown" && !spouseById.get(spouseId).includes(date)) spouseById.get(spouseId).push(date);
  });
  const spouses = [...spouseById.entries()]
    .map(([id, dates]) => ({ person: peopleById.get(id), dates }))
    .sort((a, b) => birthOrder(a.person, b.person));

  return (
    <aside className="ancestor-person-panel" aria-label={`Details for ${fullName(person)}`}>
      <div className="ancestor-person-panel__header">
        <span>PERSON DETAILS</span>
        <button type="button" aria-label="Close person details" onClick={onClose}><X size={18} /></button>
      </div>
      <button className="ancestor-person-panel__center" type="button" onClick={() => onCenter(person.id)}>
        {`Center Chart on ${centerName}`}
      </button>
      <div className="ancestor-person-panel__identity">
        {photo.url && (() => {
          const image = (
            <img
              className="ancestor-person-panel__photo"
              src={photo.url}
              alt={`Portrait of ${fullName(person)}`}
              onError={photo.onError}
            />
          );
          return photo.pageUrl
            ? <a href={photo.pageUrl} target="_blank" rel="noreferrer" title="Photo source on Wikipedia">{image}</a>
            : image;
        })()}
        <div>
          <h2>{fullName(person)}</h2>
          <p>{person.gender === "F" ? "Female" : person.gender === "M" ? "Male" : "Person"}</p>
        </div>
      </div>
      <dl className="ancestor-person-panel__facts">
        <div><dt>Born</dt><dd>{formatPersonDate(person, "birth")}</dd></div>
        {(person.death_year || person.death_month || person.death_day) && (
          <div><dt>Died</dt><dd>{formatPersonDate(person, "death")}</dd></div>
        )}
        {person.married_name && <div><dt>Married name</dt><dd>{person.married_name}</dd></div>}
        {person.military && <div><dt>Military</dt><dd>{person.military}</dd></div>}
      </dl>
      {person.description && (hasWikipedia || !hasArtifactSection) && (
        <section className="ancestor-person-panel__section">
          <h3>About</h3>
          <p>{person.description}</p>
        </section>
      )}
      {hasArtifactSection && <WikipediaPersonSection person={person} localFiles={localFiles} onOpenArtifact={onOpenArtifact} />}
      {spouses.length > 0 && (
        <section className="ancestor-person-panel__section">
          <h3>Spouse{spouses.length === 1 ? "" : "s"}</h3>
          <div className="ancestor-person-panel__parents">
            {spouses.map(({ person: spouse, dates }) => (
              <button type="button" key={spouse.id} onClick={() => onOpen(spouse)}>
                <strong>{fullName(spouse)}</strong>
                <span>{dates.length ? dates.join(" · ") : lifeDates(spouse)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {parents.length > 0 && (
        <section className="ancestor-person-panel__section">
          <h3>Parents</h3>
          <div className="ancestor-person-panel__parents">
            {parents.map(({ label, person: parent }) => (
              <button type="button" key={label} onClick={() => onOpen(parent)}>
                <span>{label}</span>
                <strong>{fullName(parent)}</strong>
              </button>
            ))}
          </div>
        </section>
      )}
      {siblings.length > 0 && (
        <section className="ancestor-person-panel__section">
          <h3>Siblings</h3>
          <div className="ancestor-person-panel__parents">
            {siblings.map((sibling) => (
              <button type="button" key={sibling.id} onClick={() => onOpen(sibling)}>
                <strong>{fullName(sibling)}</strong>
                <span>{lifeDates(sibling)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {children.length > 0 && (
        <section className="ancestor-person-panel__section">
          <h3>Children</h3>
          <div className="ancestor-person-panel__parents">
            {children.map((child) => (
              <button type="button" key={child.id} onClick={() => onOpen(child)}>
                <strong>{fullName(child)}</strong>
                <span>{lifeDates(child)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}

function TimelineEventPanel({ event, locationsById, onClose, onOpenPerson }) {
  const location = event.locationId ? locationsById.get(event.locationId) : null;
  const eventType = event.type === "marriage" ? "Wedding" : event.type === "birth" ? "Birth" : "Death";
  const locationName = location ? formatLocation(location) : "";

  return (
    <aside className="ancestor-person-panel ancestor-event-panel" aria-label={`${eventType} event details`}>
      <div className="ancestor-person-panel__header">
        <span>EVENT DETAILS</span>
        <button type="button" aria-label="Close event details" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="ancestor-person-panel__identity">
        <div>
          <h2>{eventType}</h2>
          <p>{event.date ? formatTimelineDate(event.date) : "Date not recorded"}</p>
        </div>
      </div>
      <dl className="ancestor-person-panel__facts">
        <div><dt>Location</dt><dd>{locationName || "Not recorded"}</dd></div>
      </dl>
      <section className="ancestor-person-panel__section">
        <h3>Participants</h3>
        <div className="ancestor-person-panel__parents">
          {event.participants.map((person) => (
            <button type="button" key={person.id} onClick={() => onOpenPerson(person)}>
              <strong>{fullName(person)}</strong>
              <span>{lifeDates(person)}</span>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
}

export default function AncestorWeb() {
  const [people, setPeople] = useState([]);
  const [marriages, setMarriages] = useState([]);
  const [locations, setLocations] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [initialTreeSettings] = useState(() => readTreeSettings(window.location.search));
  const [aboveGenerations, setAboveGenerations] = useState(initialTreeSettings.aboveGenerations);
  const [belowGenerations, setBelowGenerations] = useState(initialTreeSettings.belowGenerations);
  const [showSiblings, setShowSiblings] = useState(initialTreeSettings.showSiblings);
  const [showSpouses, setShowSpouses] = useState(initialTreeSettings.showSpouses);
  const [viewMode, setViewMode] = useState(() => {
    const linkedView = new URLSearchParams(window.location.search).get("view")?.toLowerCase();
    // "tree" falls through to the default, whose internal id is still "web".
    return VIEW_MODES.includes(linkedView) ? linkedView : "web";
  });
  const [timelineYear, setTimelineYear] = useState("");
  const [timelineCursorYear, setTimelineCursorYear] = useState(new Date().getFullYear());
  const [migrationPlaying, setMigrationPlaying] = useState(false);
  const [migrationYear, setMigrationYear] = useState(null);
  const [stylePreset, setStylePreset] = useState("midnight");
  const [detailsId, setDetailsId] = useState("");
  const [selectedArtifact, setSelectedArtifact] = useState(null);
  const [selectedTimelineEvent, setSelectedTimelineEvent] = useState(null);
  const [selectedMapCluster, setSelectedMapCluster] = useState(null);
  const [focusHistory, setFocusHistory] = useState([]);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef(null);
  const searchRef = useRef(null);
  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    let active = true;
    async function loadPeople() {
      try {
        const [rows, marriageRows, locationRows] = await Promise.all([
          fetchCsv(`${DATA_BASE}people.csv`),
          fetchCsv(`${DATA_BASE}marriages.csv`),
          fetchCsv(`${DATA_BASE}location.csv`),
        ]);
        if (!active) return;
        const cleanPeople = rows
          .filter((person) => person.id)
          .map((person) => ({
            ...person,
            id: String(person.id).trim(),
            father_id: String(person.father_id || "").trim(),
            mother_id: String(person.mother_id || "").trim(),
            wikipedia: String(person.wikipedia || "").trim(),
          }));
        if (!cleanPeople.length) throw new Error("The people register contains no records.");
        const cleanMarriages = marriageRows.map((marriage) => ({
          ...marriage,
          husband: String(marriage.husband || "").trim(),
          wife: String(marriage.wife || "").trim(),
          location_id: String(marriage.location_id || "").trim(),
        }));
        const cleanLocations = locationRows
          .filter((location) => location.location_id)
          .map((location) => ({
            ...location,
            location_id: String(location.location_id).trim(),
          }));
        setPeople(cleanPeople);
        setMarriages(cleanMarriages);
        setLocations(cleanLocations);
        const linkedId = new URLSearchParams(window.location.search).get("id");
        setSelectedId(cleanPeople.some((person) => person.id === linkedId) ? linkedId : cleanPeople[0].id);
      } catch (error) {
        if (active) setLoadError(`The family register could not be loaded. ${error.message}`);
      }
    }
    loadPeople();
    return () => { active = false; };
  }, []);

  // Keep the address bar shareable. replaceState leaves the browser's Back button alone.
  useEffect(() => {
    if (!selectedId) return;
    const url = new URL(window.location.href);
    url.searchParams.set("view", viewMode === "web" ? "tree" : viewMode);
    url.searchParams.set("id", selectedId);
    writeTreeSettings(url.searchParams, { aboveGenerations, belowGenerations, showSiblings, showSpouses });
    window.history.replaceState(window.history.state, "", url);
  }, [selectedId, viewMode, aboveGenerations, belowGenerations, showSiblings, showSpouses]);

  useEffect(() => {
    function closeSearch(event) {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
    }
    document.addEventListener("pointerdown", closeSearch);
    return () => document.removeEventListener("pointerdown", closeSearch);
  }, []);

  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  const locationsById = useMemo(() => new Map(locations.map((location) => [location.location_id, location])), [locations]);
  const selectedPerson = peopleById.get(selectedId);
  const detailsPerson = peopleById.get(detailsId);
  const web = useMemo(
    () => selectedPerson
      ? buildWeb(selectedPerson, peopleById, marriages, aboveGenerations, belowGenerations, showSiblings, showSpouses)
      : null,
    [selectedPerson, peopleById, marriages, aboveGenerations, belowGenerations, showSiblings, showSpouses],
  );
  const fan = useMemo(
    () => selectedPerson ? buildFan(selectedPerson, peopleById) : null,
    [selectedPerson, peopleById],
  );
  const mosaic = useMemo(
    () => selectedPerson && viewMode === "mosaic"
      ? collectBloodRelatives(selectedPerson, peopleById)
        .filter((person) => person.id === selectedId || person.wikipedia || mosaicFilesByPerson.has(person.id))
        .sort(birthOrder)
      : null,
    [selectedPerson, selectedId, peopleById, viewMode],
  );
  const famous = useMemo(
    () => selectedPerson && viewMode === "famous"
      ? collectWikipediaRelatives(selectedPerson, peopleById).sort(birthOrder)
      : null,
    [selectedPerson, peopleById, viewMode],
  );
  const storybook = useMemo(
    () => selectedPerson && viewMode === "storybook" ? buildStoryParts(selectedPerson, peopleById, marriages) : null,
    [selectedPerson, peopleById, marriages, viewMode],
  );
  const surnameRiver = useMemo(
    () => selectedPerson && viewMode === "surname-river" ? buildSurnameRiver(selectedPerson, peopleById) : null,
    [selectedPerson, peopleById, viewMode],
  );
  const discoveryView = ["historical-context", "name-origins", "anniversaries"].includes(viewMode);
  const discoveryPeople = useMemo(
    () => selectedPerson && discoveryView ? collectBloodRelatives(selectedPerson, peopleById) : null,
    [selectedPerson, peopleById, discoveryView],
  );
  const scrollView = discoveryView || viewMode === "mosaic" || viewMode === "storybook" || viewMode === "famous" || viewMode === "surname-river";
  const timeline = useMemo(
    () => selectedPerson ? buildTimeline(selectedPerson, peopleById, marriages) : null,
    [selectedPerson, peopleById, marriages],
  );
  const mapEvents = useMemo(
    () => selectedPerson ? buildMapEvents(selectedPerson, peopleById, marriages) : [],
    [selectedPerson, peopleById, marriages],
  );
  const migration = useMemo(
    () => buildMapMigration(mapEvents, locationsById, selectedId, peopleById),
    [mapEvents, locationsById, selectedId, peopleById],
  );
  const map = useMemo(
    () => viewMode === "map" ? buildMapClusters(mapEvents, locationsById, view.scale) : null,
    [mapEvents, locationsById, view.scale, viewMode],
  );
  const activeLayout = viewMode === "storybook"
    ? storybook
    : discoveryView
    ? discoveryPeople
    : viewMode === "surname-river"
    ? surnameRiver
    : viewMode === "famous"
    ? famous
    : viewMode === "mosaic"
    ? mosaic
    : viewMode === "fan"
    ? fan
    : viewMode === "timeline"
      ? timeline
      : viewMode === "map"
        ? MAP_LAYOUT
        : web;
  const knownPeople = viewMode === "storybook"
    ? storybook ? storybook.immediate.length + [...storybook.ancestors, ...storybook.descendants]
      .reduce((count, generation) => count + generation.people.length, 0) : 0
    : discoveryView
    ? Math.max(0, (discoveryPeople?.length || 0) - 1)
    : viewMode === "surname-river"
    ? (surnameRiver?.peopleCount || 1) - 1
    : viewMode === "famous"
    ? famous?.length || 0
    : viewMode === "mosaic"
    ? mosaic?.filter((person) => person.wikipedia || mosaicFilesByPerson.has(person.id)).length || 0
    : viewMode === "fan"
    ? fan?.knownAncestors || 0
    : viewMode === "timeline"
      ? Math.max(0, (timeline?.peopleCount || 0) - 1)
      : web
        ? new Set(web.rows.flat().filter((node) => node.person.id !== selectedId).map((node) => node.person.id)).size
        : 0;
  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return [];
    return people
      .filter((person) => fullName(person).toLowerCase().includes(search))
      .sort((a, b) => fullName(a).localeCompare(fullName(b)))
      .slice(0, 8);
  }, [people, query]);

  useEffect(() => {
    if (!detailsPerson && !selectedTimelineEvent && !selectedMapCluster) return undefined;
    function closeDetails(event) {
      if (event.key === "Escape" && !selectedArtifact) {
        setDetailsId("");
        setSelectedTimelineEvent(null);
        setSelectedMapCluster(null);
      }
    }
    document.addEventListener("keydown", closeDetails);
    return () => document.removeEventListener("keydown", closeDetails);
  }, [detailsPerson, selectedTimelineEvent, selectedMapCluster, selectedArtifact]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function closeMenu(event) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("keydown", closeMenu);
    return () => document.removeEventListener("keydown", closeMenu);
  }, [menuOpen]);

  useEffect(() => {
    if (!timeline) return;
    setTimelineYear(String(timeline.focusYear));
    setTimelineCursorYear(timeline.focusYear);
  }, [timeline]);

  useEffect(() => {
    setMigrationPlaying(false);
    setMigrationYear(null);
  }, [selectedId]);

  useEffect(() => {
    if (viewMode !== "map") setMigrationPlaying(false);
  }, [viewMode]);

  useEffect(() => {
    if (!migrationPlaying || viewMode !== "map" || migrationYear === null) return undefined;
    if (migrationYear <= migration.minYear) {
      setMigrationPlaying(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      const nextYear = migrationYear - 1;
      setMigrationYear(nextYear);
      if (nextYear <= migration.minYear) setMigrationPlaying(false);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [migrationPlaying, migrationYear, migration.minYear, viewMode]);

  const fitView = useCallback((showAll = false) => {
    const container = containerRef.current;
    if (!container || !activeLayout || scrollView) return;
    if (viewMode === "timeline") {
      setView({
        scale: TIMELINE_INITIAL_SCALE,
        x: container.clientWidth / 2 - timeline.focusX * TIMELINE_INITIAL_SCALE,
        y: container.clientHeight / 2 - timeline.focusY * TIMELINE_INITIAL_SCALE,
      });
      return;
    }
    if (viewMode === "map") {
      const scale = Math.min(
        (container.clientWidth - 64) / MAP_WIDTH,
        (container.clientHeight - 80) / MAP_HEIGHT,
        1.5,
      );
      setView({
        scale,
        x: container.clientWidth / 2 - (MAP_WIDTH / 2) * scale,
        y: container.clientHeight / 2 - (MAP_HEIGHT / 2) * scale,
      });
      return;
    }
    const fanFocusRadius = viewMode === "fan" && !showAll
      ? FAN_CENTER_RADIUS + Math.min(fan.maxDepth, 8) * (FAN_RING_WIDTH + FAN_RING_GAP) + NODE_WIDTH / 2 + 20
      : null;
    const fitWidth = fanFocusRadius ? fanFocusRadius * 2 : activeLayout.width;
    const fitHeight = fanFocusRadius ? fanFocusRadius * 2 : activeLayout.height;
    const scale = Math.min(
      (container.clientWidth - 64) / fitWidth,
      (container.clientHeight - 80) / fitHeight,
      1,
    );
    // Fitting the whole web on a phone is unreadable, so start on the focus person instead.
    const root = viewMode === "web" && !showAll && window.matchMedia(PHONE_QUERY).matches
      ? web.rows.flat().find((node) => node.kind === "root")
      : null;
    if (root && scale < PHONE_WEB_SCALE) {
      setView({
        scale: PHONE_WEB_SCALE,
        x: container.clientWidth / 2 - root.x * PHONE_WEB_SCALE,
        y: container.clientHeight * (web.belowGenerations ? 0.5 : 0.75) - root.y * PHONE_WEB_SCALE,
      });
      return;
    }
    setView({
      scale,
      x: container.clientWidth / 2 - (activeLayout.width / 2) * scale,
      y: container.clientHeight / 2 - (activeLayout.height / 2) * scale,
    });
  }, [activeLayout, fan, timeline, web, viewMode, scrollView]);

  useEffect(() => {
    fitView();
    const container = containerRef.current;
    if (!container) return undefined;
    const observer = new ResizeObserver(() => fitView());
    observer.observe(container);
    return () => observer.disconnect();
  }, [fitView]);

  function centerPerson(id) {
    if (selectedId && selectedId !== id) {
      setFocusHistory((history) => [...history, selectedId]);
    }
    setSelectedId(id);
    setDetailsId("");
    setSelectedTimelineEvent(null);
    setSelectedMapCluster(null);
    setQuery("");
    setSearchOpen(false);
    pointersRef.current.clear();
    gestureRef.current = null;
    setDragging(false);
  }

  function goBackToPreviousFocus() {
    const previousId = focusHistory[focusHistory.length - 1];
    if (!previousId) return;
    setFocusHistory((history) => history.slice(0, -1));
    setSelectedId(previousId);
    setDetailsId("");
    setSelectedTimelineEvent(null);
    setSelectedMapCluster(null);
    setQuery("");
    setSearchOpen(false);
    pointersRef.current.clear();
    gestureRef.current = null;
    setDragging(false);
  }

  function openPersonDetails(person) {
    setDetailsId(person.id);
    setSelectedTimelineEvent(null);
    setSelectedMapCluster(null);
    setQuery("");
    setSearchOpen(false);
    pointersRef.current.clear();
    gestureRef.current = null;
    setDragging(false);
  }

  function openTimelineEvent(event) {
    setDetailsId("");
    setSelectedMapCluster(null);
    setSelectedTimelineEvent(event);
  }

  function openMapCluster(cluster) {
    setDetailsId("");
    setSelectedTimelineEvent(null);
    setSelectedMapCluster(cluster);
  }

  function toggleMapMigration() {
    if (migrationPlaying) {
      setMigrationPlaying(false);
      return;
    }
    if (migration.maxYear === null || migration.minYear === null || migration.maxYear <= migration.minYear) return;
    if (migrationYear === null || migrationYear <= migration.minYear) setMigrationYear(migration.maxYear);
    setMigrationPlaying(true);
  }

  function resetMapMigration() {
    setMigrationPlaying(false);
    setMigrationYear(null);
  }

  function jumpToTimelineYear(event) {
    event.preventDefault();
    const year = Number(timelineYear);
    const container = containerRef.current;
    if (!timeline || !container || !Number.isInteger(year) || year < timeline.minYear || year > timeline.maxYear) return;
    setMenuOpen(false);
    setTimelineCursorYear(year);
    setView((current) => ({
      ...current,
      x: container.clientWidth / 2 - (year + 0.5) * TIMELINE_YEAR_WIDTH * current.scale,
    }));
  }

  function onPointerDown(event) {
    if ((event.pointerType === "mouse" && event.button !== 0) || event.target.closest(".ancestor-zoom, .ancestor-person-panel, .ancestor-map-migration-controls, .ancestor-map-attribution")) return;
    if (event.target.closest(".ancestor-boundary-arrow, .ancestor-timeline-event, .ancestor-map-cluster")) return;
    const pointers = pointersRef.current;
    if (pointers.size >= 2) return;
    const onPerson = event.target.closest(".ancestor-node, .ancestor-fan-sector");
    if (onPerson && event.pointerType === "mouse") return;

    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      if (onPerson) {
        gestureRef.current = { type: "pending" };
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      gestureRef.current = {
        type: "pan",
        startX: event.clientX,
        startY: event.clientY,
        viewX: view.x,
        viewY: view.y,
      };
      setDragging(true);
      return;
    }

    for (const pointerId of pointers.keys()) event.currentTarget.setPointerCapture(pointerId);
    const [first, second] = [...pointers.values()];
    const rect = event.currentTarget.getBoundingClientRect();
    const midpointX = (first.x + second.x) / 2 - rect.left;
    const midpointY = (first.y + second.y) / 2 - rect.top;
    gestureRef.current = {
      type: "pinch",
      startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      startScale: view.scale,
      startX: view.x,
      startY: view.y,
      midpointX,
      midpointY,
    };
    suppressClickRef.current = true;
    setDragging(true);
  }

  function onPointerMove(event) {
    const pointers = pointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size === 2 && gestureRef.current?.type === "pinch") {
      const [first, second] = [...pointers.values()];
      const rect = event.currentTarget.getBoundingClientRect();
      const midpointX = (first.x + second.x) / 2 - rect.left;
      const midpointY = (first.y + second.y) / 2 - rect.top;
      const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
      const gesture = gestureRef.current;
      const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, gesture.startScale * distance / gesture.startDistance));
      const ratio = scale / gesture.startScale;
      setView({
        scale,
        x: midpointX - (gesture.midpointX - gesture.startX) * ratio,
        y: midpointY - (gesture.midpointY - gesture.startY) * ratio,
      });
      return;
    }

    if (pointers.size === 1 && gestureRef.current?.type === "pan") {
      const gesture = gestureRef.current;
      setView((current) => ({
        ...current,
        x: gesture.viewX + event.clientX - gesture.startX,
        y: gesture.viewY + event.clientY - gesture.startY,
      }));
    }
  }

  function onPointerUp(event) {
    const pointers = pointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);

    if (pointers.size === 1) {
      const [remaining] = pointers.values();
      gestureRef.current = {
        type: "pan",
        startX: remaining.x,
        startY: remaining.y,
        viewX: view.x,
        viewY: view.y,
      };
      setDragging(true);
      return;
    }

    gestureRef.current = null;
    setDragging(false);
    if (suppressClickRef.current) {
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    }
  }

  function onCanvasClickCapture(event) {
    if (!suppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClickRef.current = false;
  }

  function zoomBy(amount, anchorX, anchorY) {
    const container = containerRef.current;
    if (!container) return;
    const x = anchorX ?? container.clientWidth / 2;
    const y = anchorY ?? container.clientHeight / 2;
    setView((current) => {
      const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.scale * amount));
      const ratio = scale / current.scale;
      return {
        scale,
        x: x - (x - current.x) * ratio,
        y: y - (y - current.y) * ratio,
      };
    });
  }

  // Trackpad pinches arrive as Ctrl+wheel (gesture events in Safari). React's wheel
  // listeners are passive, so these are attached directly to stop the page zooming.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    container.style.removeProperty("--content-zoom");
    let contentZoom = 1;
    let gestureScale = 1;

    function zoom(amount, clientX, clientY) {
      if (scrollView) {
        contentZoom = Math.max(0.6, Math.min(2.5, contentZoom * amount));
        container.style.setProperty("--content-zoom", contentZoom);
        return;
      }
      const bounds = container.getBoundingClientRect();
      zoomBy(amount, clientX - bounds.left, clientY - bounds.top);
    }

    function onWheel(event) {
      if (event.target.closest(".ancestor-person-panel, dialog")) return;
      const pinch = event.ctrlKey || event.metaKey;
      if (scrollView && !pinch) return;
      event.preventDefault();
      // Firefox can report lines rather than pixels.
      const unit = event.deltaMode === 1 ? 16 : 1;
      if (pinch) {
        // Capped so one notch of a Ctrl+mouse wheel is not a huge jump.
        const delta = Math.max(-25, Math.min(25, event.deltaY * unit));
        zoom(Math.exp(-delta * 0.01), event.clientX, event.clientY);
        return;
      }
      setView((current) => ({
        ...current,
        x: current.x - event.deltaX * unit,
        y: current.y - event.deltaY * unit,
      }));
    }

    function onGesture(event) {
      if (event.target.closest(".ancestor-person-panel, dialog")) return;
      event.preventDefault();
      if (event.type === "gesturechange") zoom(event.scale / gestureScale, event.clientX, event.clientY);
      gestureScale = event.scale;
    }

    // Touch screens pinch through pointer events instead.
    const gestures = navigator.maxTouchPoints ? [] : ["gesturestart", "gesturechange"];
    container.addEventListener("wheel", onWheel, { passive: false });
    gestures.forEach((type) => container.addEventListener(type, onGesture));
    return () => {
      container.removeEventListener("wheel", onWheel);
      gestures.forEach((type) => container.removeEventListener(type, onGesture));
    };
  }, [scrollView, viewMode]);

  return (
    <main className="ancestor-app" data-style={stylePreset}>
      <header className="ancestor-header">
        <div className="ancestor-brand">
          <div className="ancestor-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <i />
          </div>
          <div>
            <p className="ancestor-eyebrow">THE FAMILY REGISTER</p>
            <h1>Ancestor web</h1>
          </div>
        </div>
        <div className="ancestor-header-actions">
          <label className="ancestor-style-setting">
            <span>STYLE</span>
            <select value={stylePreset} onChange={(event) => setStylePreset(event.target.value)} aria-label="Visual style">
              {STYLE_PRESETS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div className="ancestor-header-note"><Sparkles size={15} /> Follow the lines back</div>
        </div>
      </header>

      <section
        className="ancestor-toolbar"
        aria-label={viewMode === "timeline" ? "Family timeline controls" : viewMode === "map" ? "Family event map controls" : "Ancestor web controls"}
      >
        <div className="ancestor-picker" ref={searchRef}>
          <label htmlFor="person-search">CENTER YOUR WEB ON</label>
          <div className="ancestor-search">
            <Search size={17} aria-hidden="true" />
            <input
              id="person-search"
              type="search"
              value={searchOpen ? query : (selectedPerson ? fullName(selectedPerson) : "")}
              placeholder="Search the family register"
              disabled={!people.length || Boolean(loadError)}
              onFocus={() => {
                setMenuOpen(false);
                setQuery("");
                setSearchOpen(true);
              }}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSearchOpen(false);
                if (event.key === "Enter" && results[0]) {
                  centerPerson(results[0].id);
                  event.currentTarget.blur();
                }
              }}
              // Phone keyboards can leave the page shifted up after closing.
              onBlur={() => window.scrollTo(0, 0)}
            />
            <ChevronDown size={16} aria-hidden="true" />
          </div>
          {searchOpen && query.trim() && (
            <div className="ancestor-search-results">
              {results.length ? results.map((person) => (
                <button key={person.id} type="button" onClick={() => centerPerson(person.id)}>
                  <span>{fullName(person)}</span>
                  <small>{lifeDates(person)}</small>
                </button>
              )) : <p>No people match “{query}”.</p>}
            </div>
          )}
        </div>

        <button
          type="button"
          className="ancestor-menu-button"
          aria-expanded={menuOpen}
          aria-controls="ancestor-menu"
          onClick={() => {
            setSearchOpen(false);
            setMenuOpen((open) => !open);
          }}
        >
          {menuOpen ? <X size={17} aria-hidden="true" /> : <Menu size={17} aria-hidden="true" />} Menu
        </button>
        {menuOpen && <div className="ancestor-menu-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />}

        <div id="ancestor-menu" className={`ancestor-toolbar-secondary${menuOpen ? " ancestor-toolbar-secondary--open" : ""}`}>
          {viewMode === "web" ? (
            <div className="ancestor-web-depth-controls">
              <div className="ancestor-generation-control">
                <label>ABOVE</label>
                <div className="ancestor-depth-options" role="group" aria-label="Generations above">
                  {GENERATION_OPTIONS.map((depth) => (
                    <button type="button" key={depth} aria-pressed={aboveGenerations === depth} onClick={() => setAboveGenerations(depth)}>
                      {depth}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ancestor-generation-control">
                <label>BELOW</label>
                <div className="ancestor-depth-options" role="group" aria-label="Generations below">
                  {GENERATION_OPTIONS.map((depth) => (
                    <button type="button" key={depth} aria-pressed={belowGenerations === depth} onClick={() => setBelowGenerations(depth)}>
                      {depth}
                    </button>
                  ))}
                </div>
              </div>
              <label className="ancestor-sibling-toggle">
                <input
                  type="checkbox"
                  checked={showSiblings}
                  onChange={(event) => setShowSiblings(event.target.checked)}
                />
                <span>Show siblings</span>
              </label>
              <label className="ancestor-sibling-toggle">
                <input
                  type="checkbox"
                  checked={showSpouses}
                  onChange={(event) => setShowSpouses(event.target.checked)}
                />
                <span>Show spouses</span>
              </label>
            </div>
          ) : viewMode === "mosaic" ? (
            <div className="ancestor-depth">
              <div><label>FAMILY MOSAIC</label><p>Photos and documents from blood relatives</p></div>
            </div>
          ) : viewMode === "famous" ? (
            <div className="ancestor-depth">
              <div><label>FAMOUS RELATIVES</label><p>Blood relatives with Wikipedia pages</p></div>
            </div>
          ) : viewMode === "surname-river" ? (
            <div className="ancestor-depth">
              <div><label>SURNAME RIVER</label><p>Birth surnames across ancestral generations</p></div>
            </div>
          ) : discoveryView ? (
            <div className="ancestor-depth">
              <div><label>FAMILY DISCOVERY</label><p>Explore recorded blood relatives</p></div>
            </div>
          ) : viewMode === "storybook" ? (
            <div className="ancestor-depth">
              <div><label>FAMILY STORYBOOK</label><p>Follow your ancestors through the generations</p></div>
            </div>
          ) : viewMode === "fan" ? (
            <div className="ancestor-depth">
              <div>
                <label>ANCESTRY DEPTH</label>
                <p>All recorded generations</p>
              </div>
            </div>
          ) : viewMode === "map" ? (
            <div className="ancestor-depth">
              <div>
                <label>EVENT MAP</label>
                <p>Births, weddings & deaths by location</p>
              </div>
            </div>
          ) : (
            <form className="ancestor-timeline-year-control" onSubmit={jumpToTimelineYear}>
              <label htmlFor="timeline-year">GO TO YEAR</label>
              <input
                id="timeline-year"
                type="number"
                min={timeline?.minYear}
                max={timeline?.maxYear}
                step="1"
                required
                value={timelineYear}
                onChange={(event) => setTimelineYear(event.target.value)}
              />
              <button type="submit"><Search size={14} /> Go</button>
            </form>
          )}
          <div className="ancestor-toolbar-actions">
            <div className="ancestor-view-control">
              <label>VIEW</label>
              <div className="ancestor-view-options" role="group" aria-label="Family history view" onClick={(event) => {
                if (event.target.closest("button")) setMenuOpen(false);
              }}>
                <button type="button" aria-pressed={viewMode === "web"} onClick={() => setViewMode("web")}>Tree</button>
                <button type="button" aria-pressed={viewMode === "mosaic"} onClick={() => setViewMode("mosaic")}>Mosaic</button>
                <button type="button" aria-pressed={viewMode === "storybook"} onClick={() => setViewMode("storybook")}>Storybook</button>
                <button type="button" aria-pressed={viewMode === "famous"} onClick={() => setViewMode("famous")}>Famous relatives</button>
                <button type="button" aria-pressed={viewMode === "timeline"} onClick={() => setViewMode("timeline")}>Timeline</button>
                <button type="button" aria-pressed={viewMode === "fan"} onClick={() => setViewMode("fan")}>Fan chart</button>
                <button type="button" aria-pressed={viewMode === "surname-river"} onClick={() => setViewMode("surname-river")}>Surname river</button>
                <button type="button" aria-pressed={viewMode === "historical-context"} onClick={() => setViewMode("historical-context")}>Historical context</button>
                <button type="button" aria-pressed={viewMode === "name-origins"} onClick={() => setViewMode("name-origins")}>Name origins</button>
                <button type="button" aria-pressed={viewMode === "anniversaries"} onClick={() => setViewMode("anniversaries")}>Anniversary spotlight</button>
                <button type="button" aria-pressed={viewMode === "map"} onClick={() => setViewMode("map")}>Map</button>
              </div>
            </div>
            <button
              className="ancestor-focus-back"
              type="button"
              disabled={!focusHistory.length}
              onClick={() => {
                setMenuOpen(false);
                goBackToPreviousFocus();
              }}
              aria-label={focusHistory.length ? `Return to ${fullName(peopleById.get(focusHistory[focusHistory.length - 1]))}` : "No previous chart focus"}
            >
              <ArrowLeft size={14} /> Back
            </button>
          </div>
        </div>
      </section>

      <section className="ancestor-summary" aria-live="polite">
        <div>
          <span className="ancestor-summary-label">YOUR FOCUS</span>
          <strong>{selectedPerson ? fullName(selectedPerson) : "Loading family records…"}</strong>
          {selectedPerson && <span className="ancestor-summary-dates">{lifeDates(selectedPerson)}</span>}
        </div>
        {activeLayout && (
          <span className="ancestor-count">
            <strong>{viewMode === "map" ? map.mappedEventCount : knownPeople}</strong> {viewMode === "map"
              ? "mapped events"
              : viewMode === "famous"
                ? "people with Wikipedia pages"
              : viewMode === "mosaic"
                ? "relatives with possible artifacts"
                : viewMode === "fan" || viewMode === "surname-river"
                ? "known ancestors"
                : "known relatives"}
            <span className="ancestor-count-divider">·</span>
            {viewMode === "map"
              ? `${map.mappedPlaceCount} locations · ${map.unmappedEventCount} not mapped`
              : viewMode === "mosaic" || viewMode === "famous"
                ? "all recorded generations"
                : viewMode === "storybook" || viewMode === "surname-river" || discoveryView
                  ? "all recorded generations"
                : viewMode === "fan"
                ? `${fan.maxDepth} generations back`
                : viewMode === "timeline"
                  ? `${timeline.minYear}–Present`
                  : `${aboveGenerations} up · ${belowGenerations} down`}
          </span>
        )}
      </section>

      <section
        className={`ancestor-canvas${dragging ? " ancestor-canvas--dragging" : ""}${detailsPerson || selectedTimelineEvent || selectedMapCluster ? " ancestor-canvas--details-open" : ""}`}
        ref={containerRef}
        aria-label={discoveryView ? "Family discovery view" : viewMode === "surname-river" ? "Surname river view" : viewMode === "famous" ? "Famous relatives view" : viewMode === "storybook" ? "Interactive family storybook" : viewMode === "mosaic" ? "Interactive ancestor mosaic" : viewMode === "fan" ? "Interactive ancestor fan chart" : viewMode === "timeline" ? "Interactive family timeline" : viewMode === "map" ? "Interactive family event map" : "Interactive ancestor graph"}
        onPointerDown={scrollView ? undefined : onPointerDown}
        onPointerMove={scrollView ? undefined : onPointerMove}
        onPointerUp={scrollView ? undefined : onPointerUp}
        onPointerCancel={scrollView ? undefined : onPointerUp}
        onClickCapture={scrollView ? undefined : onCanvasClickCapture}
      >
        {loadError ? (
          <div className="ancestor-message ancestor-message--error" role="alert">{loadError}</div>
        ) : !activeLayout ? (
          <div className="ancestor-message">Loading family records…</div>
        ) : (
          <>
            {viewMode === "storybook" ? (
              <Storybook key={selectedId} story={storybook} peopleById={peopleById} locationsById={locationsById} marriages={marriages} onOpen={openPersonDetails} onOpenArtifact={setSelectedArtifact} />
            ) : viewMode === "historical-context" ? (
              <HistoricalContext key={selectedId} people={discoveryPeople} onOpen={openPersonDetails} />
            ) : viewMode === "name-origins" ? (
              <NameOrigins key={selectedId} people={discoveryPeople} onOpen={openPersonDetails} />
            ) : viewMode === "anniversaries" ? (
              <AnniversarySpotlight key={selectedId} people={discoveryPeople} peopleById={peopleById} marriages={marriages} onOpen={openPersonDetails} />
            ) : viewMode === "surname-river" ? (
              <SurnameRiver key={selectedId} river={surnameRiver} onOpen={openPersonDetails} />
            ) : viewMode === "famous" ? (
              <FamousRelatives key={selectedId} people={famous} focusId={selectedId} onOpen={openPersonDetails} />
            ) : viewMode === "mosaic" ? (
              <MosaicGallery key={selectedId} people={mosaic} onOpen={openPersonDetails} onOpenArtifact={setSelectedArtifact} focusId={selectedId} />
            ) : <svg
              className="ancestor-svg"
              width="100%"
              height="100%"
              role="img"
              aria-label={`${viewMode === "mosaic"
                ? "Ancestor mosaic"
                : viewMode === "fan"
                ? "Ancestor fan chart"
                : viewMode === "timeline"
                  ? "Family life timeline"
                  : viewMode === "map"
                    ? "Family events map"
                    : "Ancestor graph"} for ${fullName(selectedPerson)}`}
            >
              <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
                {viewMode === "web" ? (
                  <>
                    {web.rows.map((row, depth) => {
                      const relativeDepth = depth - web.aboveGenerations;
                      if (relativeDepth === 0 || !row.length) return null;
                      const y = row[0]?.y;
                      return (
                        <text key={`generation-${depth}`} className="ancestor-generation-label" x="28" y={y + 4}>
                          {relativeDepth < 0
                            ? (relativeDepth === -1 ? "PARENTS" : `${Math.abs(relativeDepth)} GENERATIONS BACK`)
                            : (relativeDepth === 1 ? "CHILDREN" : `${relativeDepth} GENERATIONS BELOW`)}
                        </text>
                      );
                    })}
                    {web.links.map(({ key, from, to }) => (
                      <path
                        key={key}
                        className="ancestor-link"
                        d={`M ${from.x} ${from.y + NODE_HEIGHT / 2} C ${from.x} ${from.y + ROW_GAP * 0.56}, ${to.x} ${to.y - ROW_GAP * 0.56}, ${to.x} ${to.y - NODE_HEIGHT / 2}`}
                      />
                    ))}
                    {web.families.map((family) => (
                      <FamilyConnector key={family.key} family={family} />
                    ))}
                    {web.spouseLinks.map(({ key, from, to }) => (
                      <path
                        key={key}
                        className="ancestor-family-link"
                        d={`M ${from.x} ${from.y + NODE_HEIGHT / 2} V ${from.y + NODE_HEIGHT / 2 + 12} H ${to.x} V ${to.y + NODE_HEIGHT / 2}`}
                      />
                    ))}
                    {web.rows.flat().map((node) => (
                      <PersonCard
                        key={node.key}
                        node={node}
                        isRoot={node.kind === "root"}
                        onOpen={openPersonDetails}
                      />
                    ))}
                    {web.rows.flat().filter((node) => node.hasMoreAncestors).map((node) => (
                      <BoundaryArrow
                        key={`${node.key}.more-ancestors`}
                        node={node}
                        direction="up"
                        onCenter={centerPerson}
                      />
                    ))}
                    {web.rows.flat().filter((node) => node.hasMoreDescendants).map((node) => (
                      <BoundaryArrow
                        key={`${node.key}.more-descendants`}
                        node={node}
                        direction="down"
                        x={descendantArrowX(node, web)}
                        onCenter={centerPerson}
                      />
                    ))}
                  </>
                ) : viewMode === "timeline" ? (
                  <TimelineChart
                    chart={timeline}
                    selectedYear={timelineCursorYear}
                    onOpenEvent={openTimelineEvent}
                  />
                ) : viewMode === "map" ? (
                  <MapChart
                    clusters={map.clusters}
                    migration={migration}
                    migrationYear={migrationYear}
                    focusId={selectedId}
                    scale={view.scale}
                    view={view}
                    viewportWidth={containerRef.current?.clientWidth || 0}
                    viewportHeight={containerRef.current?.clientHeight || 0}
                    onSelectCluster={openMapCluster}
                  />
                ) : (
                  <>
                    <FanChart chart={fan} scale={view.scale} onOpen={openPersonDetails} />
                    <PersonCard
                      node={fan.nodes[0]}
                      isRoot
                      onOpen={openPersonDetails}
                    />
                  </>
                )}
              </g>
            </svg>}
            {viewMode === "timeline" && (
              <TimelineYearAxis
                view={view}
                width={containerRef.current?.clientWidth || 0}
              />
            )}
            {viewMode === "map" && (
              <>
                <MapMigrationControls
                  available={migration.minYear !== null && migration.maxYear > migration.minYear}
                  playing={migrationPlaying}
                  year={migrationYear}
                  minYear={migration.minYear}
                  maxYear={migration.maxYear}
                  onToggle={toggleMapMigration}
                  onReset={resetMapMigration}
                />
                <div className="ancestor-map-attribution">
                  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                    © OpenStreetMap contributors
                  </a>
                </div>
              </>
            )}
            {!scrollView && <div className="ancestor-canvas-hint">
              <ArrowUpRight size={14} />
              {viewMode === "mosaic"
                ? "Each group is a generation"
                : viewMode === "fan"
                ? "Each ring is a generation"
                : viewMode === "timeline"
                  ? "Birth, marriage & death by year"
                  : viewMode === "map"
                    ? "Select a cluster for events · drag to pan"
                    : "Parents above · children below"}
              <span>·</span> Click a person for details
            </div>}
            {!scrollView && <div className="ancestor-zoom" aria-label="Zoom controls">
              <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.2)}><Plus size={16} /></button>
              <span>{Math.round(view.scale * 100)}%</span>
              <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.2)}><Minus size={16} /></button>
              <button
                type="button"
                aria-label={viewMode === "mosaic"
                  ? "Fit ancestor mosaic to view"
                  : viewMode === "fan"
                  ? "Fit all ancestors to view"
                  : viewMode === "timeline"
                    ? "Center on focused person"
                    : viewMode === "map"
                      ? "Fit map to view"
                      : "Fit tree to view"}
                onClick={() => fitView(true)}
              >
                <ArrowDownLeft size={16} />
              </button>
            </div>}
            {detailsPerson && (
              <PersonDetailsPanel
                key={detailsPerson.id}
                person={detailsPerson}
                peopleById={peopleById}
                marriages={marriages}
                onClose={() => setDetailsId("")}
                onCenter={centerPerson}
                onOpen={openPersonDetails}
                onOpenArtifact={setSelectedArtifact}
              />
            )}
            {selectedTimelineEvent && (
              <TimelineEventPanel
                event={selectedTimelineEvent}
                locationsById={locationsById}
                onClose={() => setSelectedTimelineEvent(null)}
                onOpenPerson={openPersonDetails}
              />
            )}
            {selectedMapCluster && (
              <MapClusterPanel
                cluster={selectedMapCluster}
                locationsById={locationsById}
                onClose={() => setSelectedMapCluster(null)}
                onOpenEvent={openTimelineEvent}
              />
            )}
          </>
        )}
      </section>
      {selectedArtifact && <ArtifactViewer artifact={selectedArtifact} onClose={() => setSelectedArtifact(null)} />}
      <footer className={`ancestor-footer${viewMode === "timeline" || viewMode === "map" ? " ancestor-footer--legend" : ""}`}>
        {viewMode === "map" && migrationYear !== null ? (
          <>
            <span><i className="ancestor-legend-trace ancestor-legend-trace--father" /> Father's branch</span>
            <span><i className="ancestor-legend-trace ancestor-legend-trace--mother" /> Mother's branch</span>
            <span><i className="ancestor-legend-dot ancestor-legend-dot--migration" /> Event locations</span>
          </>
        ) : scrollView ? (
          <span>Family collection · Wikipedia artifacts</span>
        ) : viewMode === "timeline" || viewMode === "map" ? (
          <>
            <span><i className="ancestor-legend-dot ancestor-legend-dot--birth" /> Birth</span>
            <span><i className="ancestor-legend-dot ancestor-legend-dot--marriage" /> Marriage</span>
            <span><i className="ancestor-legend-dot ancestor-legend-dot--death" /> Death</span>
            {viewMode === "map" && <span><i className="ancestor-legend-dot ancestor-legend-dot--cluster" /> Event cluster</span>}
          </>
        ) : null}
        <span className="ancestor-footer-tip">{scrollView ? "Scroll to explore" : <>Drag or scroll to move <b>·</b> Pinch or Ctrl+scroll to zoom</>}</span>
      </footer>
    </main>
  );
}
