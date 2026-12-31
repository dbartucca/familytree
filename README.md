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

The Storybook view follows the focused person's recorded ancestors, grouped by
generation. Scroll through their life events, locations, portraits, Wikipedia
summaries, and available artifacts, with each person's relationship to the focus;
select a name for their person card.
Shared ancestors appear once, in their closest generation.
When the focused person has a Wikipedia link, their chapter also displays the
full article's text and section headings; other chapters retain their summaries.
Article sections can be expanded or collapsed. References, Sources, Further
Reading, External Links, and Footnotes start collapsed; other sections start expanded.
Contents, Ancestry, and sections containing “family tree” are omitted.
