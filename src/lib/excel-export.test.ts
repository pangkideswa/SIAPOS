import assert from "node:assert/strict"
import { test } from "node:test"
import * as XLSX from "xlsx"
import { addExcelAutoFilter } from "./excel-export"

test("adds an Excel filter to the full populated worksheet range", () => {
  const worksheet = addExcelAutoFilter(XLSX.utils.json_to_sheet([
    { Nama: "Ani", Nilai: 90 },
    { Nama: "Budi", Nilai: 75 },
  ]))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, "Data")
  const exported = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" })
  const reopened = XLSX.read(exported, { type: "buffer" })

  assert.deepEqual(reopened.Sheets.Data["!autofilter"], { ref: "A1:B3" })
})

test("does not add an invalid filter range to an empty worksheet", () => {
  const worksheet = addExcelAutoFilter(XLSX.utils.json_to_sheet([]))

  assert.equal(worksheet["!autofilter"], undefined)
})
