# Statistics


## Top 10 lost disc models

Currently the list distinguish disc and disc plastics:
"Star Destroyer", "Destroyer, Star", "Destroyer Champion" are counted separately.

I'd like to have a checkbox under the "Top 10 kadotettua kiekkomallia" title that allows me to group by
disc name. Then all of the above would be counted under "Destroyer".

I may have cases where the disc name is:
- "Destroyer"
- "destroyer"
- "DEstroyer"

When calculating and grouping, ignore case.

Do this in a new branch.

I also want to see following stats:
- how many discs are given to the club to be:
    - sold
    - donated
- how many discs were:
  - shipped
  - picked up

  
## Updates to "Top 10 kadotettua kiekkomallia" section

Currently this section allows me to either see lost discs by name and plastics or grouped by name.
The presented values are for ALL discs durign all years there are stats for.
I'd like to see, how the total amount / disc is divided per year.

For example the disc Destroyer gives a value of 112 when grouping by disc name.
I'd like to have another checkbox "Näytä vuosien mukaan", which, if checked, shows another horizontal
bar below the current bar. The new bar would be split in part, where each part represents a year. 
Each part would have its year and the amount rendered below itself.

See the attached image:




Create a new branch.

The following titles display stats:
- Myytyjen / lahjoitettujen kiekkojen määrä
- Omistajille palautettujen kiekkojen määrä

I'd like to see the stats for:
- all time (no date range)
- each year the database holds data for

There should be a filter tha looks like "2024 | 2025 | 2026 | Kaikki". 
Clicking on "2024" would show stats for the year 2024 only and so on. Available years equal years
that have stats. Most likely there will only be sensible data for 2026 and maybe for 2025.