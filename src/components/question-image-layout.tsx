import type { ReactNode } from "react"

type QuestionImageLayoutProps = {
  text: string
  attachment: unknown
  renderText: (text: string) => ReactNode
  children: ReactNode
}

export function QuestionImageLayout({ text, attachment, renderText, children }: QuestionImageLayoutProps) {
  const lines = text.split("\n")
  const afterLines = attachment && typeof attachment === "object" && "afterLines" in attachment
    ? attachment.afterLines
    : undefined

  if (typeof afterLines !== "number" || !Number.isInteger(afterLines) ||
    afterLines < 0 || afterLines >= lines.length) {
    return <>{renderText(text)}{children}</>
  }

  return (
    <>
      {afterLines > 0 && renderText(lines.slice(0, afterLines).join("\n"))}
      {children}
      {renderText(lines.slice(afterLines).join("\n"))}
    </>
  )
}
