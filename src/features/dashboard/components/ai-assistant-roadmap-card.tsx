import { Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
} from "@/components/ui/card"

export function AiAssistantRoadmapCard() {
  return (
    <Card className="rounded-3xl border border-primary/20 bg-primary/[0.03]">
      <CardContent className="flex items-start gap-4 p-5 sm:p-6">
        <div className="shrink-0 rounded-2xl bg-primary/10 p-3 text-primary">
          <Sparkles className="size-5" />
        </div>
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-foreground">AI Asisten Guru</h2>
            <Badge variant="secondary">Mendatang</Badge>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Rencana asisten untuk membantu guru menyiapkan CP, ATP, dan administrasi pembelajaran.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
