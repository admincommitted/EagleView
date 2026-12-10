import { Children, cloneElement, isValidElement, useId, useLayoutEffect, useRef } from 'react';
import { cn } from "@/lib/utils"
import { Label } from "@/components/ui/label"
import { InfoTip } from "@/components/ui/info-tip"
import { Input } from "@/components/ui/input"
import { NumberInput } from "@/components/ui/number-input"
import { PasswordInput } from "@/components/ui/password-input"
import { DateInput } from "@/components/ui/date-input"
import { FlagInput } from "@/components/ui/flag-input"
import { ComboInput } from "@/components/ui/combo-input"
import { SelectBox } from "@/components/ui/select-box"
import { SearchSelect } from "@/components/ui/search-select"
import { MultiSelect } from "@/components/ui/multi-select"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import { gridSpan } from "@/components/ui/field-grid"

// false: the label sits beside its box (left), like the classic entry screens. true: the label sits inside the box and
// moves up onto its border on focus or once the box has a value.
const FLOATING_LABELS = false

const FLOATING_CONTROLS = new Set([Input, NumberInput, PasswordInput, DateInput, ComboInput, SelectBox, SearchSelect, MultiSelect, Textarea])
const TYPED_CONTROLS = new Set([Input, NumberInput, PasswordInput, ComboInput, Textarea])
// a box narrower than this cannot hold its label (Y/N flags, codes): it keeps the label beside it
const MIN_FLOATING_WIDTH_PX = 80
const TAILWIND_STEP_PX = 4
const WIDTH_CLASS = /(?:^|\s)tw:(?:sm:|md:|lg:)?w-(?:(\d+(?:\.\d+)?)|\[(\d+)px\])(?=\s|$)/g

function declaredWidthPx(className = "") {
  const widths = [...String(className).matchAll(WIDTH_CLASS)].map(([, steps, pixels]) => (pixels ? Number(pixels) : Number(steps) * TAILWIND_STEP_PX))
  return widths.length ? Math.max(...widths) : null
}

function canFloat(control, label) {
  if (!FLOATING_LABELS || label == null || !isValidElement(control)) return false
  // a Y/N box in a Field is widened to the whole cell (see withFloatingProps), so it floats its label like the others
  if (control.type === FlagInput) return true
  // a screen's own wrapper around one of these boxes opts in with `Wrapper.floatsLabel = true`
  if (!FLOATING_CONTROLS.has(control.type) && !control.type?.floatsLabel) return false
  // a short code box (maxLength 1 / 2) fills its grid cell like every other box, so only a declared narrow width stops it
  const width = declaredWidthPx(control.props.className)
  return width === null || width >= MIN_FLOATING_WIDTH_PX
}

// :placeholder-shown tells an empty box from a filled one, so a typed box always gets a (blank) placeholder
const withFloatingProps = (control, id) => cloneElement(control, {
  id: control.props.id ?? id,
  ...(TYPED_CONTROLS.has(control.type) && !control.props.placeholder && { placeholder: " " }),
  ...(control.type === FlagInput && { className: cn(control.props.className, "tw:w-full tw:px-2 tw:text-left") }),
})

// boxes inside a screen's own wrapper may have no placeholder; a blank one lets :placeholder-shown see they are empty
const TYPED_BOX = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([placeholder]), textarea:not([placeholder])'

function useBlankPlaceholders(wrapperRef) {
  useLayoutEffect(() => {
    wrapperRef.current?.querySelectorAll(TYPED_BOX).forEach((box) => box.setAttribute("placeholder", " "))
  })
}

function FloatingField({ id, label, required, hint, note, className, labelClassName, controls }) {
  const [first, ...rest] = controls
  const wrapperRef = useRef(null)
  useBlankPlaceholders(wrapperRef)
  return (
    <div data-slot="field" data-floating="" className={cn("tw:flex tw:min-w-0 tw:flex-col tw:gap-0.5 tw:pt-2", className)}>
      <div ref={wrapperRef} className="float-row tw:flex tw:min-w-0 tw:items-center tw:gap-1.5">
        {/* the label sits over the first box only, so it never runs over an OPEN / search button or a code box beside it;
            a long label in a narrow box is cut with "…" and the full text shows on hover (the label itself takes no mouse) */}
        <div title={typeof label === "string" ? label : undefined}
          className={cn("float-field tw:relative tw:flex tw:min-w-0 tw:items-center", declaredWidthPx(first.props.className) === null ? "tw:flex-1" : "tw:flex-none", first.props.leftIcon && "float-field-icon", first.type === Textarea && "float-field-area")}>
          {withFloatingProps(first, id)}
          <Label htmlFor={id} required={required} className={cn("float-label", labelClassName)}>{label}</Label>
        </div>
        {rest}
        {hint && <InfoTip>{hint}</InfoTip>}
      </div>
      {note && <p className="tw:m-0 tw:text-[11px] tw:leading-4 tw:text-muted-foreground">{note}</p>}
    </div>
  )
}

// A check box / switch Field looks like the other boxes of a line: a box of the same height (26px under the same 8px
// top space) with the tick and its label inside, so it lines up with the floating boxes beside it.
function CheckBoxField({ id, label, required, hint, note, className, labelClassName, controls }) {
  const [first, ...rest] = controls
  return (
    <div data-slot="field" data-check="" className={cn("tw:flex tw:min-w-0 tw:flex-col tw:gap-0.5 tw:pt-2", className)}>
      <div className="tw:flex tw:h-[26px] tw:min-w-0 tw:items-center tw:gap-2 tw:rounded-sm tw:border tw:border-input tw:bg-background tw:px-2">
        {cloneElement(first, { id: first.props.id ?? id })}
        <Label htmlFor={id} required={required} className={cn("tw:min-w-0 tw:flex-1 tw:truncate tw:normal-case", labelClassName)}>{label}</Label>
        {rest}
        {hint && <InfoTip>{hint}</InfoTip>}
      </div>
      {note && <p className="tw:m-0 tw:text-[11px] tw:leading-4 tw:text-muted-foreground">{note}</p>}
    </div>
  )
}

const isCheckControl = (control) => isValidElement(control) && (control.type === Checkbox || control.type === Switch)

function Field({
  label,
  htmlFor,
  required,
  hint,
  note,
  layout = "row",
  labelWidth,
  floatLabel = true,
  span,
  half,
  className: ownClassName,
  labelClassName,
  children,
}) {
  const autoId = useId()
  // span: how many columns of a FieldGrid the box takes (1 = one of the 5); half: a short box (Y/N, code, PIN) that
  // takes half a column on a compact screen (.compact-fields)
  const className = cn(span && gridSpan(span), half && "field-half", ownClassName)
  const id = htmlFor || autoId
  const kids = Children.toArray(children)
  const first = kids[0]

  if (FLOATING_LABELS && floatLabel && label != null && isCheckControl(first)) {
    return <CheckBoxField id={id} label={label} required={required} hint={hint} note={note} className={className} labelClassName={labelClassName} controls={kids} />
  }

  if (floatLabel && canFloat(first, label)) {
    return <FloatingField id={id} label={label} required={required} hint={hint} note={note} className={className} labelClassName={labelClassName} controls={kids} />
  }

  const control =
    isValidElement(first) && first.props.id === undefined
      ? [cloneElement(first, { id }), ...kids.slice(1)]
      : kids

  // label beside the box (.field-row in styles/tailwind.css): the label is a column of the same width in every box of
  // a FieldGrid, so the labels and the boxes line up down the screen; on a phone the label sits above the box
  const besideLabel = layout === "row" && label != null
  return (
    <div
      data-slot="field"
      className={cn(
        "tw:min-w-0",
        besideLabel ? "field-row" : "tw:flex tw:flex-col tw:gap-0.5",
        className
      )}
      style={besideLabel && labelWidth ? { "--field-label-w": labelWidth } : undefined}
    >
      {label != null && (
        <Label
          htmlFor={id}
          required={required}
          className={cn(besideLabel && "field-label", labelClassName)}
        >
          {label}
        </Label>
      )}
      <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-0.5">
        <div className="tw:flex tw:min-w-0 tw:items-center tw:gap-1.5">
          {control}
          {hint && <InfoTip>{hint}</InfoTip>}
        </div>
        {note && <p className="tw:m-0 tw:text-[11px] tw:leading-4 tw:text-muted-foreground">{note}</p>}
      </div>
    </div>
  )
}

export { Field }
