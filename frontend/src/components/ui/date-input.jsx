import DatePicker from "react-datepicker"
import "react-datepicker/dist/react-datepicker.css"
import { CalendarDays } from "lucide-react"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { useRef } from "react"
import { dateFromText, isSensibleYear, typedDateText, withFullYear } from "@/utils/typedDate"

const toDate = (ymd) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ""))
  if (!parts) return null
  const date = new Date(+parts[1], +parts[2] - 1, +parts[3])
  return isNaN(date) ? null : date
}

const twoDigits = (number) => String(number).padStart(2, "0")
const toYmd = (date) => (!date || isNaN(date) ? "" : `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`)

// The box of the date: the calendar picks it, and it can be typed - digits alone (20122026) or with any separator.
// What is typed is put as dd-mm-yyyy before the date picker reads it.
function CalendarBox({ className, onChange, ...props }) {
  const typed = (event) => {
    const shown = typedDateText(event.target.value)
    if (shown !== event.target.value) event.target.value = shown
    onChange?.(event)
  }
  return (
    <div className="tw:relative tw:w-full">
      <Input className={cn("tw:pr-6", className)} inputMode="numeric" maxLength={10} {...props} onChange={typed} />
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
  // what was last typed into the box; a date picked in the calendar empties it
  const typedText = useRef("")

  const changeDate = (date) => {
    // a year still being typed (20-12-2, 20-12-20) is not a date yet
    if (date && !isSensibleYear(date.getFullYear())) return
    const ymd = toYmd(date)
    onValueChange?.(ymd)
    onChange?.({ target: { name, value: ymd } })
  }

  // A date left with a two-digit year (05-01-26) is taken as 20yy when the box is left.
  const leaveBox = () => {
    const full = withFullYear(typedText.current)
    const date = full !== typedText.current ? dateFromText(full) : null
    typedText.current = ""
    if (date) changeDate(date)
  }

  return (
    <div className={cn("tw:w-full tw:min-w-0 tw:[&_.react-datepicker-wrapper]:block", wrapperClassName)}>
      <DatePicker
        selected={toDate(value)}
        onChange={changeDate}
        onChangeRaw={(event) => { typedText.current = event?.target?.value ?? "" }}
        onSelect={() => { typedText.current = "" }}
        onBlur={leaveBox}
        dateFormat="dd-MM-yyyy"
        strictParsing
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
