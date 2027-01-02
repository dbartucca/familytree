# familytree

[![Deploy to GitHub Pages](https://github.com/dbartucca/familytree/actions/workflows/deploy.yml/badge.svg)](https://github.com/dbartucca/familytree/actions/workflows/deploy.yml)

The Tree view starts with three generations above and one below the focused
person. **Show siblings** adds the focused person's siblings; **Show spouses**
adds recorded spouses and co-parents of people already in the tree, including
at the generation boundaries. Both options are off by default. Co-parents of
visible children remain visible even when the spouse option is off.
Siblings appear in birth order around the focus and connect to their recorded
parents. A down arrow lets you center a sibling who has recorded children;
those children aren't shown until that sibling is focused. Descendant and
sibling arrows appear between the person and their nearest visible partner.
An up arrow above a visible partner indicates recorded parents outside the
current tree; select it to center the chart on that person.

Share tree settings using URL parameters, for example
`?view=tree&id=45&sibs=y&spouses=y&genup=3&gendown=3`. Use `y` or `n` for
`sibs` and `spouses`, and 0, 1, 3, 5, 7, or 10 for `genup` and `gendown`.
Missing or invalid values use the defaults above. The URL updates when the
controls change.

On a trackpad, pinch to zoom the current view. In the tree, fan chart,
timeline, and map, scroll with two fingers to pan. With a mouse, drag to pan and
use Ctrl+scroll or the zoom buttons to zoom.

The Mosaic view collects photos and documents for the focused person's recorded
blood relatives, including cousins, across all generations. Scroll to load more,
select a name for details, or open an item for a larger view and its source. Local files in
`public/photos/` or `public/data/photos/` are associated with a person by ID
(for example `300.jpg`, `300.jpeg`, `300_family.png`, or `300-record.pdf`); Wikipedia
artifacts are loaded as you browse.
For person portraits, an individual photo named `<id>.<extension>` takes
precedence. If none is available, a group photo containing the ID is used,
followed by Wikipedia. Additional individual photos use numbers, such as
`6-1.jpg` and `6-2.jpg`; additional group photos use the same convention,
such as `6_10-1.jpg`. Numbered group photos appear for each person and only
once in Collage. Obituaries are never used as portraits.
Name an obituary `<id>-obituary.pdf` to include it with a person's family
artifacts. For a photo of multiple people, use underscore-separated IDs, such
as `10_20_300.jpg`. It appears for each person in their artifacts and Gallery,
but only once in Collage. Census records use `<id>-census-<year>.pdf` for one
person or underscore-separated IDs for multiple people, for example
`50_66_101-census-1926.pdf`. These also appear for each person and only once
in Collage. Person cards show an Artifacts tab for multiple local files or any
file other than the main portrait (such as a lone obituary), and combine local
files with Wikipedia artifacts when a Wikipedia article is linked.
The gallery is ordered by birth date (unknown dates last); use **Jump to [name]**
to go directly to the focused person's artifacts or their place in the gallery.
Switch between the captioned **Gallery** and a caption-free **Collage**; items
in either layout open in the larger viewer. PDF documents, such as obituaries,
show a preview of their first page.

The Famous relatives view shows recorded blood relatives with Wikipedia links,
including the focused person when they have one. Browse oldest to newest,
select a name for their person card, or follow the Wikipedia source link.

The Surname River groups recorded birth surnames by ancestral generation and
connects them using parent links. Select a surname to see its people and open
their cards. Shared ancestors appear in their closest generation; only links
between adjacent generations are drawn. Missing birth surnames appear as
unknown rather than being replaced by married names.

**Historical context** compares selected sourced events with blood relatives
whose recorded birth and death years span the event year; matching years do
not prove that someone witnessed an event. **Name origins** explores recorded
first-name and birth-surname patterns without inferring etymology.
**Anniversary spotlight** shows birthdays and weddings for a selected month
and day (today by default), including a recorded spouse of a blood relative.
All three use the focused person's recorded blood relatives.

The Storybook view has four parts: the focused person, immediate family
(recorded spouses, children, and parents), ancestors, and descendants.
Relatives appear once, with immediate family first and other ancestors and
descendants grouped by their closest generation. Scroll through life events,
locations, portraits, Wikipedia summaries, article sections, and artifacts;
select a name for their person card. A floating bar at the bottom jumps to any
of the four parts.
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

## Links

Add `id` to open the site on a person and `view` to pick the view, for example
`?view=mosaic&id=4`. The views are `tree`, `mosaic`, `storybook`, `famous`,
`timeline`, `fan`, `surname-river`, `historical-context`, `name-origins`,
`anniversaries`, and `map`. An unknown view opens the tree. The address bar
updates as you change the centered person or view, so it can be copied and shared.
