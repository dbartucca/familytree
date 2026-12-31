# familytree

[![Deploy to GitHub Pages](https://github.com/dbartucca/familytree/actions/workflows/deploy.yml/badge.svg)](https://github.com/dbartucca/familytree/actions/workflows/deploy.yml)

The Mosaic view collects photos and documents for the focused person's recorded
blood relatives, including cousins, across all generations. Scroll to load more,
select a name for details, or open an item for a larger view and its source. Local files in
`public/photos/` or `public/data/photos/` are associated with a person by ID
(for example `300.jpg`, `300_family.png`, or `300-record.pdf`); Wikipedia
artifacts are loaded as you browse.
The gallery is ordered by birth date (unknown dates last); use **Jump to [name]**
to go directly to the focused person's artifacts or their place in the gallery.

The Famous relatives view shows recorded blood relatives with Wikipedia links,
including the focused person when they have one. Browse oldest to newest,
select a name for their person card, or follow the Wikipedia source link.

The Surname River groups recorded birth surnames by ancestral generation and
connects them using parent links. Select a surname to see its people and open
their cards. Shared ancestors appear in their closest generation; only links
between adjacent generations are drawn. Missing birth surnames appear as
unknown rather than being replaced by married names.

The Storybook view has four parts: the focused person, immediate family
(recorded spouses, children, and parents), ancestors, and descendants.
Relatives appear once, with immediate family first and other ancestors and
descendants grouped by their closest generation. Scroll through life events,
locations, portraits, Wikipedia summaries, article sections, and artifacts;
select a name for their person card.
Use **Story Available** to show only ancestors and descendants with a family
record biography or Wikipedia link; the focused person and immediate family
remain visible.
Wikipedia sections can be expanded or collapsed. For the focused person,
References, Sources, Further Reading, External Links, and Footnotes start collapsed;
other sections start expanded. All sections start collapsed for other people.
Contents, Ancestry, and sections containing “family tree” are omitted.

Person cards with Wikipedia links also provide a **Biography** tab between
Summary and Artifacts. It shows the article sections that start expanded in
the focused person's Storybook, without the lead summary or normally collapsed
sections.
