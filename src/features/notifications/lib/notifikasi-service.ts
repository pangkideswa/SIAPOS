"use client"

import {
  notificationService,
  type PushNotifikasiInput,
} from "@/lib/services/notification.service"
import type { Notifikasi } from "@/features/notifications/types/notifikasi"
import { toast } from "sonner"

type NotifikasiListener = () => void

const listeners = new Set<NotifikasiListener>()

export function subscribeNotifikasi(
  listener: NotifikasiListener
): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit() {
  listeners.forEach((listener) => listener())
}

let cache: Notifikasi[] = []

export async function getNotifikasi(): Promise<Notifikasi[]> {
  cache = await notificationService.getAll()
  return cache
}

export async function pushNotifikasi(input: PushNotifikasiInput): Promise<void> {
  try {
    await notificationService.create(input)
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error &&
      typeof error.message === "string"
        ? error.message
        : "Gagal mengirim notifikasi"
    toast.error(message)
    return
  }

  try {
    cache = await notificationService.getAll()
    emit()
  } catch {
    toast.warning("Notifikasi terkirim, tetapi daftar notifikasi belum dapat diperbarui")
  }
}

export async function markNotifikasiRead(id: number) {
  try {
    await notificationService.markRead(id)
    cache = cache.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    emit()
  } catch {
    // server unavailable: keep local state as-is
  }
}

export async function markAllNotifikasiRead() {
  try {
    await notificationService.markAllRead()
    cache = cache.map((n) => ({ ...n, is_read: true }))
    emit()
  } catch {
    // server unavailable: keep local state as-is
  }
}

export async function markNotifikasiListRead(ids: number[]) {
  try {
    await notificationService.markListRead(ids)
    const idSet = new Set(ids)
    cache = cache.map((n) => (idSet.has(n.id) ? { ...n, is_read: true } : n))
    emit()
  } catch {
    // server unavailable: keep local state as-is
  }
}
