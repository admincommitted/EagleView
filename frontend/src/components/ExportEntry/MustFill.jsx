// A must-fill box of the export job that carries no red border of its own (a name beside its code, the boxes of the
// item form): while it is empty the screen puts a warning sign in it (ExportEntryLayoutParts/useMissingBoxMarks.js).
// "number" boxes need more than 0. The span takes no room of its own, so the form's lines stay as they are.
export default function MustFill({ on = true, number = false, children }) {
  return <span data-must-fill={on ? (number ? 'number' : 'true') : undefined} className="tw:contents">{children}</span>;
}
