import assert from "node:assert/strict"
import test from "node:test"
import {
  attemptNotificationDelivery,
  isNewPublication,
} from "./publication-notification"

test("publication notifications are sent only when status transitions to published", () => {
  assert.equal(isNewPublication(false, true), true)
  assert.equal(isNewPublication(true, true), false)
  assert.equal(isNewPublication(false, false), false)
  assert.equal(isNewPublication(true, false), false)
})

test("notification delivery failures return a warning without throwing", async () => {
  const originalError = console.error
  console.error = () => {}

  try {
    const warning = await attemptNotificationDelivery(
      async () => {
        throw new Error("delivery unavailable")
      },
      "notification test:",
      "Publication saved, notification delivery failed."
    )
    assert.equal(warning, "Publication saved, notification delivery failed.")
  } finally {
    console.error = originalError
  }
})
