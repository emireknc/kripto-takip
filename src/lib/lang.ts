import { createStore } from "./createStore";

export type Lang = "tr" | "en";

/** The site is in Turkish. Only the extension's panel changes this, to what the visitor chose there. */
export const language = createStore<Lang>("tr");

/**
 * The text for the current language, with both versions side by side where they are used. Call it while showing
 * something, never in a constant of a module: the language is known only later.
 */
export const say = <T>(tr: T, en: T): T => (language.get() === "en" ? en : tr);
