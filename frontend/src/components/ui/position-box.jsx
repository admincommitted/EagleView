import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"

/**
 * "4 of 50" under a list: the first box shows the open row's number; type another number and press Enter to open that
 * row, as a click on its Edit does (no searching the list). Esc or leaving the box puts the open row's number back.
 * onGo(index) gets the 0-based index of the row asked for.
 */
function PositionBox({ position, total, onGo, noun = "item", className }) {
  const shown = position > 0 ? String(position) : ""
  const [text, setText] = useState(shown)
  useEffect(() => { setText(shown) }, [shown])

  const go = () => {
    const number = parseInt(text, 10)
    if (!total) {
      toast.error(`There is no ${noun} yet`)
      setText(shown)
      return
    }
    if (!(number >= 1 && number <= total)) {
      toast.error(`Type a number from 1 to ${total}`)
      setText(shown)
      return
    }
    if (number !== position) onGo(number - 1)
  }

  return (
    <div className={cn("tw:flex tw:items-center tw:gap-1", className)}>
      <Input
        value={text}
        inputMode="numeric"
        autoComplete="off"
        title={`Type a number (1 to ${total || 0}) and press Enter to open that ${noun}`}
        aria-label={`Open ${noun} number`}
        className="tw:w-16 tw:text-center"
        onFocus={(event) => event.target.select()}
        onChange={(event) => setText(event.target.value.replace(/\D/g, ""))}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            event.stopPropagation()
            go()
            event.currentTarget.select()
          } else if (event.key === "Escape") {
            setText(shown)
          }
        }}
        onBlur={() => setText(shown)}
      />
      <span>of</span>
      <Input readOnly tabIndex={-1} title={`${noun}s in this list`} className="tw:w-16 tw:text-center" value={total} />
    </div>
  )
}

export { PositionBox }
