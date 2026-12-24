import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Minus, Plus, Search, Sparkles } from "lucide-react";
import "./ancestor-web.css";

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;
const NODE_WIDTH = 154;
const NODE_HEIGHT = 84;
const COLUMN_GAP = 174;
const ROW_GAP = 174;

function fetchCsv(url) {
  return new Promise((resolve, reject) => {
    Papa.parse(url, {
      download: true,
      header: true,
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

function fullName(person) {
  if (!person) return "Unknown";
  return [person.first_name, person.middle_name, person.last_name, person.suffix]
    .filter(Boolean)
    .map(cleanName)
    .join(" ");
}

function lifeDates(person) {
  if (!person.birth_year && !person.death_year) return "Dates unknown";
  if (!person.death_year) return `Born ${person.birth_year || "unknown"}`;
  return `${person.birth_year || "?"} – ${person.death_year}`;
}

function buildWeb(root, peopleById, generations) {
  const rows = Array.from({ length: generations + 1 }, () => []);
  const links = [];

  function add(person, depth, slot, path, pathIds, parentNode = null, side = null) {
    const node = {
      key: path,
      person,
      depth,
      slot,
      path,
      side,
      x: 0,
      y: 0,
    };
    rows[depth].push(node);
    if (parentNode) links.push({ key: `${parentNode.key}-${path}`, from: node, to: parentNode });
    if (depth === generations) return;

    for (const [index, [parentId, parentSide]] of [
      [person?.father_id, "father"],
      [person?.mother_id, "mother"],
    ].entries()) {
      const parent = parentId && !pathIds.has(parentId) ? peopleById.get(parentId) || null : null;
      const nextPath = `${path}.${index}`;
      const nextPathIds = new Set(pathIds);
      if (parent) nextPathIds.add(parent.id);
      add(parent, depth + 1, slot * 2 + index, nextPath, nextPathIds, node, parentSide);
    }
  }

  add(root, 0, 0, String(root.id), new Set([root.id]));

  const width = Math.max(1080, 2 ** generations * COLUMN_GAP + 220);
  const height = 150 + generations * ROW_GAP;
  rows.forEach((row, depth) => {
    row.forEach((node) => {
      node.x = width / 2 + (node.slot - (2 ** depth - 1) / 2) * COLUMN_GAP;
      node.y = 76 + (generations - depth) * ROW_GAP;
    });
  });

  return { rows, links, width, height };
}

function PersonCard({ node, isRoot, onChoose }) {
  const person = node.person;
  const label = person ? fullName(person) : `Unknown ${node.side || "ancestor"}`;

  return (
    <g
      className={`ancestor-node${person ? "" : " ancestor-node--unknown"}${isRoot ? " ancestor-node--root" : ""}`}
      transform={`translate(${node.x - NODE_WIDTH / 2}, ${node.y - NODE_HEIGHT / 2})`}
      role={person ? "button" : undefined}
      tabIndex={person ? 0 : undefined}
      aria-label={person ? `Center the ancestor web on ${label}` : label}
      onClick={person ? () => onChoose(person.id) : undefined}
      onKeyDown={person ? (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onChoose(person.id);
        }
      } : undefined}
    >
      <rect className="ancestor-node__card" width={NODE_WIDTH} height={NODE_HEIGHT} rx="9" />
      {person ? (
        <>
          <circle className="ancestor-node__dot" cx="16" cy="18" r="4" />
          <text className="ancestor-node__name" x="14" y="41">
            {fullName(person).length > 21 ? `${fullName(person).slice(0, 20)}…` : fullName(person)}
          </text>
          <text className="ancestor-node__dates" x="14" y="62">{lifeDates(person)}</text>
          <text className="ancestor-node__detail" x={NODE_WIDTH - 14} y="19" textAnchor="end">
            {isRoot ? "FOCUS" : node.side?.toUpperCase()}
          </text>
        </>
      ) : (
        <>
          <circle className="ancestor-node__empty-dot" cx="16" cy="18" r="3" />
          <text className="ancestor-node__unknown-label" x="14" y="44">{label}</text>
          <text className="ancestor-node__dates" x="14" y="63">Not in the register</text>
        </>
      )}
    </g>
  );
}

export default function AncestorWeb() {
  const [people, setPeople] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [generations, setGenerations] = useState(3);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef(null);
  const searchRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function loadPeople() {
      try {
        const rows = await fetchCsv(`${DATA_BASE}people.csv`);
        if (!active) return;
        const cleanPeople = rows
          .filter((person) => person.id)
          .map((person) => ({
            ...person,
            id: String(person.id).trim(),
            father_id: String(person.father_id || "").trim(),
            mother_id: String(person.mother_id || "").trim(),
          }));
        if (!cleanPeople.length) throw new Error("The people register contains no records.");
        setPeople(cleanPeople);
        setSelectedId(cleanPeople[0].id);
      } catch (error) {
        if (active) setLoadError(`The family register could not be loaded. ${error.message}`);
      }
    }
    loadPeople();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    function closeSearch(event) {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
    }
    document.addEventListener("pointerdown", closeSearch);
    return () => document.removeEventListener("pointerdown", closeSearch);
  }, []);

  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  const selectedPerson = peopleById.get(selectedId);
  const web = useMemo(
    () => selectedPerson ? buildWeb(selectedPerson, peopleById, generations) : null,
    [selectedPerson, peopleById, generations],
  );
  const knownAncestors = web
    ? new Set(web.rows.flat().filter((node) => node.depth > 0 && node.person).map((node) => node.person.id)).size
    : 0;
  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return [];
    return people
      .filter((person) => fullName(person).toLowerCase().includes(search))
      .sort((a, b) => fullName(a).localeCompare(fullName(b)))
      .slice(0, 8);
  }, [people, query]);

  const fitView = useCallback(() => {
    const container = containerRef.current;
    if (!container || !web) return;
    const scale = Math.min(
      (container.clientWidth - 64) / web.width,
      (container.clientHeight - 80) / web.height,
      1,
    );
    setView({
      scale,
      x: (container.clientWidth - web.width * scale) / 2,
      y: (container.clientHeight - web.height * scale) / 2,
    });
  }, [web]);

  useEffect(() => {
    fitView();
    const container = containerRef.current;
    if (!container) return undefined;
    const observer = new ResizeObserver(fitView);
    observer.observe(container);
    return () => observer.disconnect();
  }, [fitView]);

  function choosePerson(id) {
    setSelectedId(id);
    setQuery("");
    setSearchOpen(false);
    dragRef.current = null;
    setDragging(false);
  }

  function onPointerDown(event) {
    if (event.button !== 0 || event.target.closest(".ancestor-node")) return;
    dragRef.current = { x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function onPointerMove(event) {
    if (!dragRef.current) return;
    setView((current) => ({
      ...current,
      x: dragRef.current.viewX + event.clientX - dragRef.current.x,
      y: dragRef.current.viewY + event.clientY - dragRef.current.y,
    }));
  }

  function onPointerUp() {
    dragRef.current = null;
    setDragging(false);
  }

  function onWheel(event) {
    event.preventDefault();
    setView((current) => ({
      ...current,
      scale: Math.max(0.25, Math.min(1.6, current.scale + (event.deltaY < 0 ? 0.08 : -0.08))),
    }));
  }

  return (
    <main className="ancestor-app">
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
        <div className="ancestor-header-note"><Sparkles size={15} /> Follow the lines back</div>
      </header>

      <section className="ancestor-toolbar" aria-label="Ancestor web controls">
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
                setQuery("");
                setSearchOpen(true);
              }}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSearchOpen(false);
                if (event.key === "Enter" && results[0]) choosePerson(results[0].id);
              }}
            />
            <ChevronDown size={16} aria-hidden="true" />
          </div>
          {searchOpen && query.trim() && (
            <div className="ancestor-search-results">
              {results.length ? results.map((person) => (
                <button key={person.id} type="button" onClick={() => choosePerson(person.id)}>
                  <span>{fullName(person)}</span>
                  <small>{lifeDates(person)}</small>
                </button>
              )) : <p>No people match “{query}”.</p>}
            </div>
          )}
        </div>

        <div className="ancestor-depth">
          <div>
            <label>ANCESTRY DEPTH</label>
            <p>Above your selected person</p>
          </div>
          <div className="ancestor-depth-options" role="group" aria-label="Number of ancestor generations">
            {[2, 3, 4, 5].map((depth) => (
              <button
                type="button"
                key={depth}
                aria-pressed={generations === depth}
                onClick={() => setGenerations(depth)}
              >
                {depth}
              </button>
            ))}
          </div>
          <span className="ancestor-depth-caption">generations</span>
        </div>
      </section>

      <section className="ancestor-summary" aria-live="polite">
        <div>
          <span className="ancestor-summary-label">YOUR FOCUS</span>
          <strong>{selectedPerson ? fullName(selectedPerson) : "Loading family records…"}</strong>
          {selectedPerson && <span className="ancestor-summary-dates">{lifeDates(selectedPerson)}</span>}
        </div>
        {web && (
          <span className="ancestor-count">
            <strong>{knownAncestors}</strong> known ancestors
            <span className="ancestor-count-divider">·</span>
            {generations} generations back
          </span>
        )}
      </section>

      <section
        className={`ancestor-canvas${dragging ? " ancestor-canvas--dragging" : ""}`}
        ref={containerRef}
        aria-label="Interactive ancestor graph"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        {loadError ? (
          <div className="ancestor-message ancestor-message--error" role="alert">{loadError}</div>
        ) : !web ? (
          <div className="ancestor-message">Loading family records…</div>
        ) : (
          <>
            <svg
              className="ancestor-svg"
              width="100%"
              height="100%"
              role="img"
              aria-label={`Ancestor graph for ${fullName(selectedPerson)}`}
            >
              <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
                {web.rows.map((row, depth) => {
                  if (depth === 0) return null;
                  const y = row[0]?.y;
                  return (
                    <text key={`generation-${depth}`} className="ancestor-generation-label" x="28" y={y + 4}>
                      {depth === 1 ? "PARENTS" : `${depth} GENERATIONS BACK`}
                    </text>
                  );
                })}
                {web.links.map(({ key, from, to }) => (
                  <path
                    key={key}
                    className={from.person ? "ancestor-link" : "ancestor-link ancestor-link--unknown"}
                    d={`M ${from.x} ${from.y + NODE_HEIGHT / 2} C ${from.x} ${from.y + ROW_GAP * 0.56}, ${to.x} ${to.y - ROW_GAP * 0.56}, ${to.x} ${to.y - NODE_HEIGHT / 2}`}
                  />
                ))}
                {web.rows.flat().map((node) => (
                  <PersonCard
                    key={node.key}
                    node={node}
                    isRoot={node.depth === 0}
                    onChoose={choosePerson}
                  />
                ))}
              </g>
            </svg>
            <div className="ancestor-canvas-hint"><ArrowUpRight size={14} /> Ancestors branch upward <span>·</span> Click a person to re-center</div>
            <div className="ancestor-zoom" aria-label="Zoom controls">
              <button type="button" aria-label="Zoom in" onClick={() => setView((current) => ({ ...current, scale: Math.min(1.6, current.scale + 0.15) }))}><Plus size={16} /></button>
              <span>{Math.round(view.scale * 100)}%</span>
              <button type="button" aria-label="Zoom out" onClick={() => setView((current) => ({ ...current, scale: Math.max(0.25, current.scale - 0.15) }))}><Minus size={16} /></button>
              <button type="button" aria-label="Fit ancestor web to view" onClick={fitView}><ArrowDownLeft size={16} /></button>
            </div>
          </>
        )}
      </section>
      <footer className="ancestor-footer">
        <span><i className="ancestor-legend-dot" /> Recorded ancestor</span>
        <span><i className="ancestor-legend-dot ancestor-legend-dot--empty" /> Not in the register</span>
        <span className="ancestor-footer-tip">Drag to move <b>·</b> Scroll to zoom</span>
      </footer>
    </main>
  );
}
