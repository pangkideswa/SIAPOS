import { NextResponse } from "next/server"
import { GoogleGenAI } from "@google/genai"
import { z } from "zod"
import { requireApiUser } from "@/auth/api-authorization"
import { AppError, apiError, parseWithSchema } from "@/lib/api-utils"

const generateSchema = z.object({
  prompt: z.string().trim().min(1).max(10_000),
  systemInstruction: z.string().trim().max(2_000).optional(),
}).strict()

export async function POST(request: Request) {
  try {
    await requireApiUser("super_admin", "admin", "guru")
    const { prompt, systemInstruction } = parseWithSchema(
      generateSchema,
      await request.json()
    )

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new AppError("Layanan AI belum dikonfigurasi.", 503)
    }

    const ai = new GoogleGenAI({ apiKey })
    const response = await ai.models.generateContent({
      model: "gemini-flash-lite-latest",
      contents: prompt,
      config: {
        systemInstruction: systemInstruction || "Kamu adalah asisten pintar dan ramah yang membantu tugas pendidikan di aplikasi SIAPOS.",
        temperature: 0.7,
      },
    })

    const result = response.text?.trim()
    if (!result) {
      throw new AppError("Layanan AI tidak menghasilkan konten.", 502)
    }

    return NextResponse.json({ result })
  } catch (error) {
    return apiError(error, 502)
  }
}
