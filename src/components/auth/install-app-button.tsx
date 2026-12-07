"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>
}

export function InstallAppButton() {
  const [available, setAvailable] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null)
  const [showGuide, setShowGuide] = useState(false)

  useEffect(() => {
    const navigator = window.navigator as Navigator & { standalone?: boolean }
    const standalone = window.matchMedia("(display-mode: standalone)")
    setAvailable(window.isSecureContext && !standalone.matches && !navigator.standalone)
    setIsIOS(/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))

    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as InstallPromptEvent)
    }
    const onInstalled = () => {
      setAvailable(false)
      setPrompt(null)
    }

    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  async function install() {
    if (!prompt) {
      setShowGuide((visible) => !visible)
      return
    }

    setPrompt(null)
    setShowGuide(false)
    try {
      const { outcome } = await prompt.prompt()
      if (outcome === "accepted") setAvailable(false)
    } catch {
      setShowGuide(true)
    }
  }

  if (!available) return null

  return (
    <div className="mt-4 space-y-2 text-center">
      <Button
        type="button"
        variant="outline"
        className="w-full border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
        onClick={install}
        aria-expanded={prompt ? undefined : showGuide}
        aria-controls={prompt ? undefined : "siapos-install-guide"}
      >
        Instal Sekarang
      </Button>
      <p id="siapos-install-guide" hidden={!showGuide} className="text-xs text-muted-foreground">
        {isIOS
          ? "Di Safari, ketuk Bagikan, lalu pilih Tambahkan ke Layar Utama."
          : "Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama jika tersedia."}
      </p>
    </div>
  )
}
