import { cn } from "@/lib/utils"

// labelWidth ("140px"): the label column of every Field in the section, so their boxes start on one line down the
// screen. A Field with a labelWidth of its own keeps it.
// variant="panel": the section in a bordered white box with a light title band, as the Export Invoice / Items forms
// (FormPanel / PanelBand); without it the section is a heading with a thin line, as before. The band has no line
// under it: its tint sets the title apart, and one line less in every section leaves the form less crowded.
function Section({ title, actions, labelWidth, className, bodyClassName, variant, children }) {
  const style = labelWidth ? { "--field-label-w": labelWidth } : undefined
  if (variant === "panel") {
    return (
      <section data-slot="section" className={cn("tw:flex tw:min-w-0 tw:flex-col tw:rounded-md tw:border tw:border-border tw:bg-card", className)} style={style}>
        {(title || actions) && (
          <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-x-2.5 tw:gap-y-0.5 tw:rounded-t-md tw:bg-accent/40 tw:px-2.5 tw:py-1">
            <h4 className="tw:m-0 tw:text-[11.5px] tw:font-bold tw:tracking-wide tw:uppercase tw:text-head">{title}</h4>
            {actions && <div className="tw:flex tw:items-center tw:gap-1.5">{actions}</div>}
          </div>
        )}
        <div className={cn("tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5 tw:px-2.5 tw:py-1.5", bodyClassName)}>{children}</div>
      </section>
    )
  }
  return (
    <section data-slot="section" className={cn("tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5", className)} style={style}>
      {(title || actions) && (
        <div className="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:border-b tw:border-border tw:px-0.5 tw:pb-px">
          <h4 className="tw:m-0 tw:text-entry tw:font-semibold tw:tracking-normal tw:normal-case tw:text-head">{title}</h4>
          {actions && <div className="tw:flex tw:items-center tw:gap-1.5">{actions}</div>}
        </div>
      )}
      <div className={cn("tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5", bodyClassName)}>{children}</div>
    </section>
  )
}

export { Section }
