import { cn } from "@/lib/utils"

// The one layout of the entry and master screens. The grid sizes itself from its own width (see .field-grid in
// styles/tailwind.css): every box at least 220px, at most 5 per line, all equal - so a full-width screen shows 5 per
// line, a form beside a list 4, a popup 2-3, a phone 1.
// columns={3} / {2} are only for a part that sits beside another part on a 5-column line (e.g. Exporter = 3 columns,
// Consignee = 2, each inside partSpan(3) / partSpan(2)): there each box keeps the width of one of the 5 columns.
const COLUMNS = { 5: "", 3: "field-grid-3", 2: "field-grid-2" }
const SPANS = { 1: "", 2: "field-span-2", 3: "field-span-3", 4: "field-span-4", 5: "field-span-full" }
const PART_SPANS = { 3: "field-part-3", 2: "field-part-2" }

/** The classes of the grid, for a Section body: <Section bodyClassName={fieldGridClass()}> */
const fieldGridClass = (columns = 5) => cn("tw:grid", "field-grid", COLUMNS[columns] ?? "")

/** How many columns a box (or a block) takes; it takes the whole line when the grid has fewer columns. 1 = normal. */
const gridSpan = (span = 1) => SPANS[span] ?? ""

/** The span of a side-by-side part (3 or 2 of the 5 columns) that holds its own fieldGridClass(3) / (2) grid. */
const partSpan = (columns) => PART_SPANS[columns] ?? ""

function FieldGrid({ columns = 5, className, children }) {
  return <div data-slot="field-grid" className={cn(fieldGridClass(columns), className)}>{children}</div>
}

export { FieldGrid, fieldGridClass, gridSpan, partSpan }
