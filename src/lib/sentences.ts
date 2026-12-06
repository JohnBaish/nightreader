// Every sentence the page says (PLAN stage 2), as plain functions of a place and a night, so
// John can read and reword them in the sentence sheet before any page is built. The wording
// is draft until he agrees it.

import { elongations, fullMoonName, isSupermoon, lunarEclipses, meteorShowers, moonPhases, oppositions, solarEclipses, type Shower } from './ahead.ts'
import { clock, compassPoint, duration, longDate, ordinal } from './format.ts'
import { fists, moonLook, night, phaseName, sky, type InView, type Night, type Span } from './night.ts'
import { dayFigures, type Place } from './sun.ts'
import { describeToward } from './towns.ts'
import { addDays, offsetMinutes, ukParts } from './ukTime.ts'
import { numberWord } from './words.ts'

export type Group = { heading: string; lines: string[] }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/** A date inside a sentence, as Lightreader writes them: "December 14th"; the weekday in
 *  brackets when it's one to six days ahead; the year when it's more than 300 days away. */
export function dayIn(date: string, today: string): string {
  const d = new Date(date + 'T12:00:00Z'), away = daysBetween(today, date)
  const base = `${MONTHS[d.getUTCMonth()]} ${ordinal(d.getUTCDate())}`
  if (away >= 1 && away <= 6) return `${base} (${WEEKDAYS[d.getUTCDay()]})`
  return Math.abs(away) > 300 ? `${base} ${d.getUTCFullYear()}` : base
}
const ukDate = (at: Date) => ukParts(at).date
/** A date after a colon: "today (November 24th)" on the day itself. */
const onDay = (date: string, today: string) => (date === today ? `today (${dayIn(date, today)})` : dayIn(date, today))

/** "four fists", "one and a half fists", "half a fist". */
export function fistWords(altitude: number): string {
  const f = fists(altitude), whole = Math.floor(f), half = f - whole > 0
  if (f < 0.5) return 'less than half a fist'
  if (!whole) return 'half a fist'
  return `${numberWord(whole)}${half ? ' and a half' : ''} fist${f === 1 ? '' : 's'}`
}
const span = (s: Span) => `${clock(s.from)} to ${clock(s.to)}`
const WORD = { 'true night': 'true night', 'very dark': '“very dark”', dark: '“dark”' } as const
const up = (s: string) => s[0].toUpperCase() + s.slice(1)

/** On the two nights a year the clocks change, a sentence saying so, as the times either side
 *  look an hour out (the fresh look's 3.2; John, November 11th 2026). UK clocks go forward at
 *  01:00 GMT and back at 02:00 BST. */
export function clockChange(n: Night): string {
  if (!n.sunset || !n.sunrise) return ''
  const before = offsetMinutes(n.sunset), after = offsetMinutes(n.sunrise)
  if (after > before) return 'The clocks go forward an hour at 01:00.'
  if (after < before) return 'The clocks go back an hour at 02:00.'
  return ''
}

/** The opening: the big figure, the words under it, and the sentence beside the Moon. */
export function opening(n: Night): { figure: string; under: string; note: string; line: string } {
  const o = openingWords(n), clocks = clockChange(n)
  return clocks ? { ...o, line: `${o.line} ${clocks}` } : o
}

function openingWords(n: Night): { figure: string; under: string; note: string; line: string } {
  if (!n.darkest) return { figure: 'No darkness tonight', under: 'Half-light all night', note: '', line: 'The Sun stays close below the horizon, so the sky never gets dark.' }
  const kind = WORD[n.darkest.kind], none = n.moonFreeMs < 30_000, all = n.darkMs - n.moonFreeMs < 30_000
  // the length is left out when the big figure above already gives it, the Moon being down
  // throughout (John, November 10th 2026); when the Moon is up for some or all of it, it's new
  const total = all && !none ? '' : `, ${duration(n.darkMs)} in all`
  const runs = n.darkest.kind === 'true night'
    ? `True night runs from ${clock(n.darkest.from)} to ${clock(n.darkest.to)}${total}.`
    : `The sky is ${kind} from ${clock(n.darkest.from)} to ${clock(n.darkest.to)}${total}.`
  // In summer the darker kinds of night aren't reached, and the opening says so (John, November 10th 2026).
  const missed = n.darkest.kind === 'true night' ? '' : n.darkest.kind === 'very dark' ? 'True night is not reached tonight' : '“Very dark” and true night are not reached tonight'
  const inDark = n.moonUp.filter((s) => s.to > n.darkest!.from && s.from < n.darkest!.to)
  let moon: string
  if (none) moon = 'The Moon is up throughout.'
  else if (all) moon = 'The Moon stays down throughout.'
  else if (inDark.length === 1 && inDark[0].from <= n.darkest.from) moon = `The Moon sets at ${clock(inDark[0].to)}; the sky is at its darkest after that.`
  else if (inDark.length === 1 && inDark[0].to >= n.darkest.to) moon = `The Moon rises at ${clock(inDark[0].from)}; the sky is at its darkest before that.`
  else moon = `The Moon is up ${inDark.map((s) => `from ${span(s)}`).join(' and ')}.`
  return none
    ? { figure: 'No Moon-free night', under: missed ? 'The Moon is up throughout' : 'The Moon is up for the whole of true night', note: missed ? `(${missed} either.)` : '', line: `${runs} ${moon}` }
    : { figure: duration(n.moonFreeMs), under: missed ? `of Moon-free ${kind} night` : 'of Moon-free true night', note: missed ? `(${missed}.)` : '', line: `${runs} ${moon}` }
}

const where = (place: Place, own: string, azimuth: number) => `in the ${compassPoint(azimuth)}${describeToward(place, azimuth, own)}`

/** The Moon's phase in plain words, with the proper name beside them (John's wording,
 *  November 10th 2026). `lit` is the share of the face that is lit; `round` is how far the
 *  Moon is round its monthly circuit from one new Moon to the next, which is a different
 *  thing: at first quarter it is a quarter of the way round, and half lit. */
export function phaseLine(phase: string, lit: number, round: number): string {
  const pc = `${Math.round(lit * 100)}% lit`, way = `The Moon is ${Math.round(round * 100)}% of the way around its monthly circuit.`
  switch (phase) {
    case 'New Moon': return `New Moon, ${pc}. The Moon lies between us and the Sun, so its lit side faces away from us.`
    case 'Waxing crescent': return `A growing crescent Moon (waxing crescent), ${pc}.`
    case 'First quarter': return `A growing (waxing) Moon, first quarter, ${pc}. ${way}`
    case 'Waxing gibbous': return `A growing Moon, bulging in its phase between half and full (waxing gibbous), ${pc}.`
    case 'Full Moon': return `Full Moon, ${pc}. The Moon is opposite the Sun, so it rises around sunset and sets around sunrise.`
    case 'Waning gibbous': return `A shrinking Moon, bulging in its phase between full and half (waning gibbous), ${pc}.`
    case 'Last quarter': return `A shrinking (waning) Moon, last quarter, ${pc}. ${way}`
    default: return `A shrinking crescent Moon (waning crescent), ${pc}.`
  }
}

/** The Moon tonight: its phase, its rising and setting, and its highest point after dark. */
export function moonLines(place: Place, own: string, n: Night, moon: InView): string[] {
  const look = moonLook(place, n.darkest ? new Date((n.darkest.from.getTime() + n.darkest.to.getTime()) / 2) : n.sunset!)
  // named from the same lit share the sentence gives, so the two always agree
  const lines = [phaseLine(phaseName(n.moonLit, look.round * 360), n.moonLit, look.round)]
  const from = n.sunset!, to = n.sunrise!
  if (!n.moonUp.length) lines.push('It stays below the horizon all night.')
  for (const s of n.moonUp) {
    const rises = s.from > from, sets = s.to < to
    const at = (t: Date) => where(place, own, moonLook(place, t).azimuth)
    if (rises && sets) lines.push(`It rises at ${clock(s.from)} ${at(s.from)}, and sets at ${clock(s.to)} ${at(s.to)}.`)
    else if (rises) lines.push(`It rises at ${clock(s.from)} ${at(s.from)}, and is still up at sunrise.`)
    else if (sets) lines.push(`It is already up at sunset, and sets at ${clock(s.to)} ${at(s.to)}.`)
    else lines.push('It is up all night.')
  }
  if (moon.best) {
    // still falling at sunset, or still climbing at sunrise, its highest is at the very start or
    // end of the night, and the sentence says so (the fresh look's 3.5; John, November 11th 2026)
    const b = moon.best, first = moon.inView[0], last = moon.inView[moon.inView.length - 1]
    const close = (a: Date, c: Date) => Math.abs(a.getTime() - c.getTime()) <= 10 * 60_000
    const stands = `it stands ${Math.round(b.altitude)}° up (${fistWords(b.altitude)}) ${where(place, own, b.azimuth)}`
    if (close(b.at, first.from) && n.moonUp[0].from <= from) lines.push(`It is highest just after sunset, at ${clock(b.at)}, when ${stands}.`)
    else if (close(b.at, last.to) && n.moonUp[n.moonUp.length - 1].to >= to) lines.push(`It is highest just before sunrise, at ${clock(b.at)}, when ${stands}.`)
    else lines.push(`At its highest during the night, at ${clock(b.at)}, ${stands}.`)
  }
  return lines
}

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** The planets' lines, cut right down (John, November 10th 2026): when each is well placed or
 *  in view, and when it's highest. Where and how high are in "Where and when to look". Those in
 *  view come in the order they appear; then those not in view, together by reason. */
export function planetLines(planets: InView[]): string[] {
  const start = (b: InView) => b.inView[0]?.from.getTime() ?? Infinity
  const shown = planets.filter((b) => b.level).sort((x, y) => start(x) - start(y))
  const lines = shown.map((b) => {
    if (b.level === 'low') return `${b.name} is low: in view from ${b.inView.map(span).join(' and ')}.`
    return `${b.name} is well placed from ${b.wellPlaced.map(span).join(' and ')}, and at its highest at ${clock(b.best!.at)}.`
  })
  const whys = [...new Set(planets.filter((b) => !b.level).map((b) => b.why!))]
  for (const why of whys) lines.push(`${list(planets.filter((b) => !b.level && b.why === why).map((b) => b.name))}: not in view tonight, ${why}.`)
  return lines
}

/** A meteor shower's verdict, from how much of the time its source is well up (20° or more,
 *  in the darkest stretch) has no Moon (the fresh look's 3.4; John, November 11th 2026). */
export function showerVerdict(m: Pick<Shower, 'night' | 'upMs' | 'freeMs'>): string {
  if (!m.night.darkest) return 'a poor year for this annual event: the sky never gets dark that night'
  if (m.upMs < 60 * 60_000) return 'a poor year for this annual event: from here the shower is barely above the horizon before dawn'
  const share = m.freeMs / m.upMs, free = duration(m.freeMs), when = 'while the shower is well up'
  if (share >= 0.75) return share > 0.99 ? `a very good year for this annual event: no Moon ${when}` : `a good year for this annual event: ${free} of the night is Moon-free ${when}`
  if (share >= 0.35) return `a fair year for this annual event: ${free} of the night is Moon-free ${when}`
  return m.freeMs < 30_000 ? `a poor year for this annual event: the Moon is up the whole time the shower is well up` : `a poor year for this annual event: only ${free} of the night is Moon-free ${when}`
}

/** How far ahead "Looking ahead" shows things before the fold (John, November 10th 2026):
 *  30 days; the four big meteor showers (50 or more an hour at best) three months; the next
 *  eclipse of the Sun and of the Moon always. Everything else within a year is under the fold. */
/** An eclipse covering less than this share goes under the fold unless it's within 30 days. */
export const SMALL_ECLIPSE = 0.15
export const SOON_DAYS = 30, BIG_SHOWER_DAYS = 92, BIG_SHOWER_PER_HOUR = 50

/** The sentences after a full Moon's line: the first supermoon and the first Blue Moon on the list
 *  are explained; later ones just say "It’s a supermoon." (John, December 6th 2026). */
export const SUPERMOON_WHY = 'It’s a supermoon: the Moon is near its closest to Earth, so it looks a little bigger and brighter than usual.'
export const BLUE_MOON_WHY = 'A Blue Moon is a second full Moon in one calendar month, which happens about every two or three years.'

/** Looking ahead, in date order: what shows at once, and what is folded away. */
export function aheadLines(place: Place, date: string): { soon: string[]; later: string[] } {
  const from = dayFigures(place, date).noon, until = new Date(from.getTime() + 370 * 86_400_000)
  const out: { at: Date; line: string; always?: boolean; days?: number; eclipse?: boolean; sup?: boolean; blue?: boolean }[] = []
  const seen = new Set<string>()
  for (const q of moonPhases(from, 8)) if ((q.phase === 'New Moon' || q.phase === 'Full Moon') && !seen.has(q.phase)) {
    seen.add(q.phase)
    if (q.phase === 'New Moon') out.push({ at: q.at, line: `New Moon: ${onDay(ukDate(q.at), date)}.` })
  }
  // every full Moon named; the next one always, and supermoons and Blue Moons three months ahead, the
  // rest of the year under the fold (John, December 6th 2026)
  let firstFull = true
  for (const q of moonPhases(from, 52)) if (q.phase === 'Full Moon' && q.at < until) {
    const name = fullMoonName(q.at), sup = isSupermoon(q.at), blue = name === 'a Blue Moon'
    if (firstFull || sup || blue) out.push({ at: q.at, days: firstFull ? SOON_DAYS : BIG_SHOWER_DAYS, line: `Full Moon, known as ${name}: ${onDay(ukDate(q.at), date)}.`, sup, blue })
    firstFull = false
  }
  const SAFE = 'Looking at the Sun without proper protection is dangerous and should be avoided.'
  for (const e of solarEclipses(place, from, 1)) {
    // the Sun setting or rising part-way through (John, November 11th 2026)
    const pc = (x: number) => `${Math.round(x * 100)}%`
    const start = e.rises ? `from sunrise at ${clock(e.rises.at)}` : `from ${clock(e.begin)}`
    const finish = e.sets ? `until sunset at ${clock(e.sets.at)}` : `to ${clock(e.end)}`
    const what = e.peakUp || (!e.sets && !e.rises) ? `${start} ${finish}. At ${clock(e.peak)} the Moon covers ${pc(e.covered)} of the Sun.`
      : e.sets ? `${start} ${finish}, when the Moon covers ${pc(e.sets.covered)} of the Sun.`
      : `${start} ${finish}. At sunrise the Moon covers ${pc(e.rises!.covered)} of the Sun.`
    const shown = e.peakUp || (!e.sets && !e.rises) ? e.covered : e.sets?.covered ?? e.rises!.covered
    out.push({ at: e.peak, line: `Eclipse of the Sun: ${onDay(ukDate(e.peak), date)}, ${what} ${SAFE}`, always: shown >= SMALL_ECLIPSE, eclipse: true })
  }
  for (const e of lunarEclipses(place, from, 1)) out.push({ at: e.peak, line: `Eclipse of the Moon: ${onDay(ukDate(e.peak), date)}. At ${clock(e.peak)} the Earth’s shadow covers ${e.kind === 'total' ? 'all' : `${Math.round(e.covered * 100)}%`} of the Moon, which is ${Math.round(e.altitude)}° up.`, always: e.kind === 'total' || e.covered >= SMALL_ECLIPSE, eclipse: true })
  for (const o of oppositions(from)) if (o.at < until) out.push({ at: o.at, line: `${o.name} at its best: ${onDay(ukDate(o.at), date)}, when it is opposite the Sun, at its brightest and up all night.` })
  const firstOf = new Set<string>()
  for (const e of elongations(from, until)) if (!firstOf.has(e.name)) { firstOf.add(e.name); out.push({ at: e.at, line: `Best ${e.sky}s for ${e.name}: ${ukDate(e.at) === date ? `around now (${dayIn(date, date)})` : `around ${dayIn(ukDate(e.at), date)}`}, when it is furthest from the Sun.` }) }
  const showers = meteorShowers(place, from)
  // a small shower in a poor year goes under the fold however near it is (John, November 10th 2026)
  for (const m of showers) out.push({ at: m.peak, days: m.perHour >= BIG_SHOWER_PER_HOUR ? BIG_SHOWER_DAYS : showerVerdict(m).startsWith('a poor year') ? -1 : SOON_DAYS, line: `${m.name} meteor shower: ${m.night.date === date ? 'best tonight' : `best on the night of ${dayIn(m.night.date, date)}`}. ${up(showerVerdict(m))}.` })
  out.sort((a, b) => a.at.getTime() - b.at.getTime())
  const soon = (o: (typeof out)[number]) => o.always || o.at.getTime() - from.getTime() <= (o.days ?? SOON_DAYS) * 86_400_000
  const shown = out.filter(soon), folded = out.filter((o) => !soon(o) && (o.eclipse || o.at < until))
  let supSaid = false, blueSaid = false
  for (const o of [...shown, ...folded]) {
    if (o.blue) { o.line += ` ${blueSaid ? 'It’s a Blue Moon.' : BLUE_MOON_WHY}`; blueSaid = true }
    if (o.sup) { o.line += ` ${supSaid ? 'It’s a supermoon.' : SUPERMOON_WHY}`; supSaid = true }
  }
  return { soon: shown.map((o) => o.line), later: folded.map((o) => o.line) }
}

/** Every group for a place and the night that starts on `date`. */
export function sentences(place: Place, own: string, date: string): { title: string; opening: ReturnType<typeof opening>; groups: Group[] } {
  const n = night(place, date)
  const ahead = aheadLines(place, date)
  const bodies = sky(place, date)
  const moon = bodies[0], planets = bodies.slice(1)
  const next = longDate(addDays(date, 1)).split(' ')[0]
  return {
    title: `${longDate(date)} into ${next}`,
    opening: opening(n),
    groups: [
      { heading: 'The Moon', lines: moonLines(place, own, n, moon) },
      { heading: 'The planets', lines: planetLines(planets) },
      { heading: 'Looking ahead', lines: ahead.soon },
      { heading: 'See more (folded away)', lines: ahead.later },
    ],
  }
}
