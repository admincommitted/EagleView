import DatePicker from "react-datepicker"
import "react-datepicker/dist/react-datepicker.css"
import { CalendarDays } from "lucide-react"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"

const toDate = (ymd) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ""))
  if (!parts) return null
  const date = new Date(+parts[1], +parts[2] - 1, +parts[3])
  return isNaN(date) ? null : date
}

const twoDigits = (number) => String(number).padStart(2, "0")
const toYmd = (date) => (!date || isNaN(date) ? "" : `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`)

// What is typed in a date box, shaped as DD-MM-YYYY while typing: only figures, the "-" comes by itself, a day
// above 31 / a month above 12 cannot be typed, the year takes 4 figures. "5" becomes "05-" (no day starts with 5),
// "1/" or "1." closes the part as "01-", and a pasted 2026-05-12 turns round to 12-05-2026.
const SEPARATOR = /[-/. ]/
const PART_SIZE = [2, 2, 4]
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] // a day the month never has (31-04, 30-02) cannot be typed

function shapeTypedDate(raw, deleting) {
  const text = String(raw || "").trim()
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text)
  const source = iso ? `${iso[3].padStart(2, "0")}-${iso[2].padStart(2, "0")}-${iso[1]}` : text
  const parts = ["", "", ""]
  let at = 0
  for (const char of source) {
    if (at > 2) break
    if (SEPARATOR.test(char)) {
      if (at < 2 && parts[at].length === 1) parts[at] = `0${parts[at]}`
      if (at < 2 && parts[at].length === 2) at += 1
      continue
    }
    if (!/\d/.test(char)) continue
    const part = parts[at]
    if (at < 2 && part.length === 0 && +char > (at === 0 ? 3 : 1)) {
      parts[at] = `0${char}`
    } else {
      const next = part + char
      if (at === 0 && next.length === 2 && (+next > 31 || next === "00")) continue
      if (at === 1 && next.length === 2 && (+next > 12 || next === "00")) continue
      if (at === 1 && next.length === 2 && +parts[0] > MONTH_DAYS[+next - 1]) continue
      parts[at] = next
    }
    if (parts[at].length === PART_SIZE[at]) at += 1
  }
  let shaped = parts[0]
  if (parts[1] || (parts[0].length === 2 && (!deleting || text.length > 2))) shaped += `-${parts[1]}`
  if (parts[2] || (parts[1].length === 2 && (!deleting || text.length > 5))) shaped += `-${parts[2]}`
  return shaped
}

function CalendarBox({ className, onChange, ...props }) {
  const typed = (event) => {
    const shaped = shapeTypedDate(event.target.value, /^delete/.test(event.nativeEvent?.inputType || ""))
    if (shaped !== event.target.value) event.target.value = shaped
    onChange?.(event)
  }
  return (
    <div className="tw:relative tw:w-full">
      <Input className={cn("tw:pr-6", className)} inputMode="numeric" maxLength={10} autoComplete="off" onChange={typed} {...props} />
      <CalendarDays className="tw:pointer-events-none tw:absolute tw:top-1/2 tw:right-1.5 tw:size-3.5 tw:-translate-y-1/2 tw:text-muted-foreground" />
    </div>
  )
}

function DateInput({
  value,
  onValueChange,
  onChange,
  id,
  name,
  required,
  disabled,
  readOnly,
  placeholder = "DD-MM-YYYY",
  minDate,
  maxDate,
  className,
  wrapperClassName,
}) {
  const changeDate = (date) => {
    const ymd = toYmd(date)
    onValueChange?.(ymd)
    onChange?.({ target: { name, value: ymd } })
  }

  return (
    <div className={cn("tw:w-full tw:min-w-0 tw:[&_.react-datepicker-wrapper]:block", wrapperClassName)}>
      <DatePicker
        selected={toDate(value)}
        onChange={changeDate}
        dateFormat="dd-MM-yyyy"
        placeholderText={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        minDate={toDate(minDate) || undefined}
        maxDate={toDate(maxDate) || undefined}
        showMonthDropdown
        showYearDropdown
        dropdownMode="select"
        wrapperClassName="tw:block tw:w-full"
        popperClassName="tw:z-[10001]"
        id={id}
        customInput={<CalendarBox required={required} className={className} />}
      />
      {name && <input type="hidden" name={name} value={value || ""} />}
    </div>
  )
}

export { DateInput, toYmd, toDate }
