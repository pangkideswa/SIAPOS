"use client"

import React, { createContext, useContext, useEffect, useState } from "react"
import { apiFetch } from "@/lib/client-api"
import type { SekolahFormData } from "@/features/pengaturan-sekolah/types/pengaturan-sekolah"

const EMPTY_SETTINGS: SekolahFormData = {
  informasi_sekolah: {
    nama_sekolah: "",
    npsn: "",
    nss: "",
    jenjang: "",
    status_sekolah: "",
    akreditasi: "",
  },
  kontak: {
    email: "",
    no_telepon: "",
    website: "",
    alamat_lengkap: "",
  },
  logo: {
    logo_sekolah: "",
    favicon: "",
  },
  tahun_akademik: {
    tahun_ajaran_aktif: "",
    semester_aktif: "",
  },
  pengaturan_sistem: {
    nama_aplikasi: "SIAPOS",
    bahasa: "",
    zona_waktu: "",
  },
  sosial_media: {
    facebook: "",
    instagram: "",
    youtube: "",
  },
}

type SettingsContextType = {
  settings: SekolahFormData
  isLoading: boolean
  refreshSettings: () => Promise<void>
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined)

export function SettingsProvider({ children, initialSettings }: { children: React.ReactNode, initialSettings?: Partial<SekolahFormData> }) {
  const defaultSettings = { ...EMPTY_SETTINGS, ...initialSettings }
  const [settings, setSettings] = useState<SekolahFormData>(defaultSettings)
  const [isLoading, setIsLoading] = useState(true)

  const refreshSettings = async () => {
    try {
      const data = await apiFetch<Partial<SekolahFormData>>("/api/settings")
      if (data && Object.keys(data).length > 0) {
        setSettings((prev) => ({
          ...prev,
          ...data,
        }))
      }
    } catch (error) {
      console.error("Failed to fetch settings:", error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    // Only fetch if client side, initialSettings would be provided by layout if SSR
    if (!initialSettings) {
      refreshSettings()
    } else {
      setIsLoading(false)
    }
  }, [initialSettings])

  return (
    <SettingsContext.Provider value={{ settings, isLoading, refreshSettings }}>
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  const context = useContext(SettingsContext)
  if (context === undefined) {
    throw new Error("useSettings must be used within a SettingsProvider")
  }
  return context
}
