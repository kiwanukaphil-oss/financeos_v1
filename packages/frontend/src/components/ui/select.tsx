import * as React from "react"
import { cn } from "@/lib/utils"

// Context to manage Select state
interface SelectContextValue {
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
}

const SelectContext = React.createContext<SelectContextValue>({})

const Select: React.FC<{
  value?: string
  onValueChange?: (value: string) => void
  children: React.ReactNode
  disabled?: boolean
  className?: string
}> = ({ value, onValueChange, children, disabled, className }) => {
  const [placeholder, setPlaceholder] = React.useState<string>("")

  // Extract placeholder, options, and className from children
  let placeholderText = ""
  let selectOptions: React.ReactNode[] = []
  let triggerClassName = ""

  React.Children.forEach(children, (child) => {
    if (React.isValidElement(child)) {
      // Handle SelectTrigger - extract its children and className
      if (child.type === SelectTrigger) {
        triggerClassName = child.props.className || ""
        React.Children.forEach(child.props.children, (triggerChild) => {
          if (React.isValidElement(triggerChild)) {
            // Extract placeholder from SelectValue
            if ((triggerChild.type as any)?.displayName === 'SelectValue') {
              placeholderText = (triggerChild.props as any).placeholder || "Select..."
            }
          }
        })
      }
      // Handle SelectContent - extract the options
      else if ((child.type as any)?.displayName === 'SelectContent' || child.type === SelectContent) {
        selectOptions = React.Children.toArray(child.props.children)
      }
    }
  })

  const contextValue = React.useMemo(
    () => ({ value, onValueChange, placeholder: placeholderText }),
    [value, onValueChange, placeholderText]
  )

  return (
    <SelectContext.Provider value={contextValue}>
      <select
        className={cn(
          "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          !value && "text-muted-foreground",
          triggerClassName,
          className
        )}
        value={value || ""}
        onChange={(e) => onValueChange?.(e.target.value)}
        disabled={disabled}
      >
        {!value && (
          <option value="" disabled>
            {placeholderText}
          </option>
        )}
        {selectOptions}
      </select>
    </SelectContext.Provider>
  )
}

// These are now just for API compatibility - they don't render anything
const SelectTrigger = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ children }, ref) => {
  return null
})
SelectTrigger.displayName = "SelectTrigger"

const SelectValue = ({ placeholder }: { placeholder?: string }) => {
  return null
}
SelectValue.displayName = "SelectValue"

const SelectContent: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => null
SelectContent.displayName = "SelectContent"

const SelectItem = React.forwardRef<
  HTMLOptionElement,
  React.OptionHTMLAttributes<HTMLOptionElement>
>(({ className, ...props }, ref) => (
  <option ref={ref} className={cn(className)} {...props} />
))
SelectItem.displayName = "SelectItem"

export { Select, SelectTrigger, SelectValue, SelectContent, SelectItem }
