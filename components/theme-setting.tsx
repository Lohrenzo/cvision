"use client"

import { useEffect, useState } from "react"
import { MonitorIcon, MoonIcon, SunIcon } from "@phosphor-icons/react/ssr"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { currentTheme, saveTheme, THEME_CHANGE_EVENT, type ThemePreference } from "@/lib/theme"

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof SunIcon }[] = [
    { value: "light", label: "Light", Icon: SunIcon },
    { value: "system", label: "System", Icon: MonitorIcon },
    { value: "dark", label: "Dark", Icon: MoonIcon },
]

/**
 * Light / system / dark choice for the settings page. Takes effect at once, is remembered
 * on this device (a cookie) and applies to the site's other open tabs.
 */
export default function ThemeSetting() {
    const [preference, setPreference] = useState<ThemePreference>("system")
    // What "System" means right now, shown next to it; null until known
    const [systemDark, setSystemDark] = useState<boolean | null>(null)

    useEffect(() => {
        setPreference(currentTheme())
        const onThemeChange = () => setPreference(currentTheme())

        const media = window.matchMedia("(prefers-color-scheme: dark)")
        const onSystemChange = () => setSystemDark(media.matches)
        onSystemChange()

        window.addEventListener(THEME_CHANGE_EVENT, onThemeChange)
        media.addEventListener("change", onSystemChange)
        return () => {
            window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange)
            media.removeEventListener("change", onSystemChange)
        }
    }, [])

    const choose = (value: ThemePreference) => {
        setPreference(value)
        saveTheme(value)
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-foreground">Appearance</CardTitle>
                <CardDescription className="text-muted-foreground">
                    Choose how CVision looks on this device. System follows your device&apos;s light or dark setting.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <fieldset>
                    <legend className="sr-only">Theme</legend>
                    <div className="grid grid-cols-3 gap-3 max-w-md">
                        {OPTIONS.map(({ value, label, Icon }) => (
                            <label
                                key={value}
                                className="flex flex-col items-center gap-2 rounded-lg border border-input bg-background px-3 py-4 text-sm text-foreground transition-colors hover:bg-accent has-checked:border-brand has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-card"
                            >
                                <input
                                    type="radio"
                                    name="theme"
                                    value={value}
                                    checked={preference === value}
                                    onChange={() => choose(value)}
                                    className="sr-only"
                                />
                                <Icon className="size-6" aria-hidden="true" />
                                <span className="font-medium">{label}</span>
                                {value === "system" && systemDark !== null && (
                                    <span className="text-xs text-muted-foreground">Currently {systemDark ? "dark" : "light"}</span>
                                )}
                            </label>
                        ))}
                    </div>
                </fieldset>
            </CardContent>
        </Card>
    )
}
