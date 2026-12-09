/**
 * Light / dark / system appearance.
 *
 * The choice is kept in a cookie so the server can render the right
 * <meta name="color-scheme"> (see generateViewport in app/layout.tsx): the page arrives in
 * the right colours with no flash and no inline script. CSS maps that meta tag to the
 * color-scheme property, and every colour token uses light-dark(), so nothing else needs
 * to know the theme. "system" (the default) follows the device's setting.
 *
 * Safe to import in the browser: no server code.
 */

export const THEME_PREFERENCES = ["light", "system", "dark"] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]

export const THEME_COOKIE = "theme"

/** Anything that isn't "light" or "dark" (including no cookie) means follow the system */
export function parseTheme(value: string | undefined | null): ThemePreference {
  return value === "light" || value === "dark" ? value : "system"
}

/** The value for <meta name="color-scheme"> */
export function colorSchemeFor(preference: ThemePreference) {
  return preference === "system" ? "light dark" : preference
}

/** Fired on window when the theme changes in this tab */
export const THEME_CHANGE_EVENT = "cvision:themechange"

const CHANNEL = "cvision-theme"

/** Reads the current preference from the page's meta tag (the server set it from the cookie) */
export function currentTheme(): ThemePreference {
  const content = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content
  return parseTheme(content)
}

/** Whether the page is showing dark colours right now, after "system" is resolved */
export function isDarkNow() {
  const preference = currentTheme()
  if (preference !== "system") return preference === "dark"
  return window.matchMedia("(prefers-color-scheme: dark)").matches
}

/** Applies a preference to this page only */
export function applyTheme(preference: ThemePreference) {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  if (!meta) {
    meta = document.createElement("meta")
    meta.name = "color-scheme"
    document.head.append(meta)
  }
  meta.content = colorSchemeFor(preference)
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT))
}

/** Saves a preference, applies it here and tells the site's other open tabs */
export function saveTheme(preference: ThemePreference) {
  const secure = location.protocol === "https:" ? "; Secure" : ""
  document.cookie =
    preference === "system"
      ? // Back to the default: remove the cookie rather than store "system"
        `${THEME_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
      : `${THEME_COOKIE}=${preference}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
  applyTheme(preference)
  try {
    const channel = new BroadcastChannel(CHANNEL)
    channel.postMessage(preference)
    channel.close()
  } catch {
    // Other tabs will pick it up on their next page load
  }
}

/** Keeps this tab in step when the theme is changed in another tab. Returns a cleanup function. */
export function listenForThemeChanges() {
  if (typeof BroadcastChannel === "undefined") return () => {}
  const channel = new BroadcastChannel(CHANNEL)
  channel.onmessage = (event: MessageEvent) => applyTheme(parseTheme(String(event.data)))
  return () => channel.close()
}
