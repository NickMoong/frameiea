/**
 * Script splitter: turns raw prose, a screenplay or a webtoon script into beats (one beat = one cut).
 *
 * Pure, deterministic, offline. No AI key needed.
 *
 * How much is split depends on what the writer already decided:
 *   1. Shot/duration tags (`[CU]`, `[2.5s]`) or numbered cuts (`1컷`, `Cut 3:`) mean the writer
 *      planned the cuts. Those boundaries are kept as they are.
 *   2. Otherwise a blank line or a divider always ends a cut, and longer blocks are divided
 *      further by speaker, by line and by sentence.
 * Text is never dropped on purpose: whatever is not recognized stays in `action`.
 */

export interface ScriptBeat {
  shotSize?: string
  durationMs?: number
  transition?: string
  action: string
  dialogue: string
  narration: string
  sfx: string
  caption: string
  speaker?: string
  /** Index into `ScriptSplit.scenes`; unset before the first scene heading. */
  sceneIndex?: number
}

export interface ScriptSplit {
  /** Scene headings in order, as written. */
  scenes: string[]
  beats: ScriptBeat[]
}

export interface SplitScriptOptions {
  /** Divide blocks further by speaker, line and sentence. Off: one block = one cut. Default on. */
  subdivide?: boolean
}

/** One cut shows about this much action before a new cut starts. */
const MAX_ACTION_SENTENCES = 2
const MAX_ACTION_WEIGHT = 45
/** About ten seconds of speech. */
const MAX_SPEECH_WEIGHT = 60
const MAX_ATTRIBUTION_WEIGHT = 25

const SHOT_RE = /\[(EWS|WS|FS|MS|MCU|CU|ECU|OTS|POV)\]/i
const DURATION_RE = /(?:\[(\d+(?:\.\d+)?)\s*s\]|\((\d+(?:\.\d+)?)\s*s\))/i
const TAGS_RE = new RegExp(`${SHOT_RE.source}|${DURATION_RE.source}`, 'gi')
const LEADING_BULLET_RE = /^(?:[-*•]\s+|\d+[.)]\s+(?=\[))/

const DIVIDER_RE = /^(?:[-–—=_*＊~#◇◆■□○●※]\s*){3,}$/

// `S#1. 골목 / 밤`, `씬 2`, `Scene 3: Alley`, `シーン1`, `场景 1`
const SCENE_HASH_RE = /^S\s*#\s*\d+/i
const SCENE_WORD_RE = /^(?:씬|장면|Scene|シーン|场景|場景)\s*#?\s*\d+[A-Za-z]?(?:-\d+)?(?=$|[\s.:：)\]-])(.*)$/i
const SCENE_NUMBER_RE =
  /^(?:S\s*#|씬|장면|Scene|Escena|シーン|场景|場景|#)\s*#?\s*\d+[A-Za-z]?(?:-\d+)?(?![\p{L}\p{N}])\s*[.:：)\]-]?\s*/iu
/** Joins a chapter to the scene heading right below it: `제3화 — S#1. 골목 / 밤`. */
const CHAPTER_JOINER = ' — '
// `#1. 골목 / 밤`; a bare `#1` is treated as a numbered cut instead.
const HASH_NUMBER_RE = /^#\s*\d+(?:-\d+)?\s*[.:：)]?\s*(.*)$/
const LOCATION_HINT_RE = /[/／]|(?:^|[\s(,.])(?:낮|밤|새벽|아침|저녁|오전|오후|실내|실외|DAY|NIGHT|DAWN|DUSK|INT|EXT)(?:$|[\s),.])/i
const SLUG_LINE_RE = /^(?:INT|EXT|EST|INT\.?\/EXT|EXT\.?\/INT|I\/E)(?:\.\s*|\s+)\S/
const CHAPTER_RE =
  /^(?:제\s*\d+\s*[장화막부](?=$|[\s.:：])|\d+\s*[장화막](?=$|[.:：])|(?:Chapter|Episode)\s+\d+(?=$|[\s.:：])|第\s*[\d一二三四五六七八九十]+\s*[章話话回](?=$|[\s.:：]))(.*)$/i

// `1컷`, `[컷 2]`, `C#3 문이 열린다`, `Cut 4: ...`, `Panel 5`, `コマ6`
const CUT_BRACKET_RE =
  /^[[(<【]\s*(?:(?:컷|칸|C\s*#|Cut|Panel|Shot|カット|コマ|分镜|镜头)\s*#?\s*\d+(?:-\d+)?|\d+\s*(?:컷|칸|コマ|カット|格))\s*[\])>】]\s*[.:：]?\s*(.*)$/i
const CUT_NUMBER_RE =
  /^(?:(?:컷\s*#?|칸\s*#?|C\s*#\s*)\d+(?:-\d+)?(?=$|[\s.:：)-])|(?:(?:Cut|Panel|Shot|カット|コマ|分镜|镜头)\s*#?\s*\d+|\d+\s*(?:컷|칸|コマ|カット|格))(?=$|\s*[.:：)/|-]))\s*[.:：)/|-]?\s*(.*)$/i

/** `1. 비 내리는 골목`, `2) 민수가 뛴다`: cuts only when the numbers run 1, 2, 3... */
const LIST_NUMBER_RE = /^(\d{1,3})[.)]\s+(\S.*)$/

const TRANSITION_RE =
  /^>?\s*((?:(?:SMASH|MATCH|JUMP|HARD)\s+)?CUT TO|(?:SLOW\s+)?(?:FADE|DISSOLVE|WIPE)(?:\s+(?:IN|OUT|TO)(?:\s+(?:BLACK|WHITE))?)?)\s*[:.]?$/

type LabelKind = 'narration' | 'sfx' | 'music' | 'dialogue' | 'action' | 'caption' | 'meta'

const LABELS: Record<LabelKind, string> = {
  narration:
    '나레이션 내레이션 해설 n na narration narrator vo voiceover ナレーション 旁白 narración narracion narrador',
  sfx: '효과음 사운드 sfx fx se sound soundeffect 効果音 音效 efecto',
  music: 'bgm 음악 배경음악 music música musica 音楽 音乐',
  dialogue: '대사 d dialogue セリフ 台詞 台词 对白 diálogo dialogo',
  action: '지문 액션 동작 행동 묘사 화면 그림 action visual video 画面 ト書き 动作 acción accion',
  caption: '자막 caption subtitle subtitles テロップ 字幕',
  // Notes about the scene. Never a speaker; kept word for word.
  meta:
    '장소 시간 시각 배경 시점 카메라 앵글 샷 구도 연출 등장인물 인물 캐릭터 제목 부제 장르 로그라인 줄거리 의상 소품 조명 분위기 ' +
    '참고 주의 메모 비고 날짜 분량 규칙 결론 location place time setting camera angle shot title genre logline synopsis ' +
    'character characters cast wardrobe prop props lighting mood style note notes date warning ' +
    '場所 時間 カメラ 登場人物 地点 时间 镜头 人物 lugar hora cámara personajes título nota',
}

const LABEL_KIND = new Map<string, LabelKind>(
  (Object.keys(LABELS) as LabelKind[]).flatMap((kind) =>
    LABELS[kind].split(' ').map((word): [string, LabelKind] => [word, kind]),
  ),
)

const BRACKET_LABEL_RE = /^[[(【]\s*([^\])】:：]{1,14}?)\s*[\])】]\s*[:：]?\s*(.+)$/
const COLON_RE = /^([^:："“”「」]{1,40}?)\s*(?:[(（]([^)）]*)[)）])?\s*[:：]\s*(.*)$/
// Korean broadcast and ad scripts: `NA) 그날은`, `E) 빗소리`, `민수) 미안해`
const HALF_PAREN_RE = /^([^\s()（）:：]{1,10})\s*[)）]\s*(\S.*)$/
const HALF_PAREN_KIND = new Map<string, LabelKind>([
  ['e', 'sfx'],
  ['m', 'music'],
])
// Korean drama scripts: the name, a tab or a wide gap, then the line
const GAP_CUE_RE = /^(\S{1,10})\s*(?:[(（]([^)）]*)[)）])?(?:\t\s*| {2,})(\S.*)$/
// Webtoon scripts: `민수 "미안해"`
const NAME_QUOTE_RE = /^([^\s"“「]{1,10})\s+(["“「].+["”」])$/
/** `지연이 "..."`, `그때 "..."`: the start of a sentence rather than a name. */
const NOT_A_NAME_RE = /(?:은|는|이|가|을|를|에|도|고|서|로|며|자)$|^(?:하지만|그때|순간|문득|그러나|그런데|곧|다시|이내|결국)$/
// Screenplays: the name in capitals on its own line, the speech below it
const CAPS_CUE_RE = /^([A-Z][A-Z0-9 .'’-]{1,29}?)\s*(?:\(([^)]*)\))?$/

const VOICE_OVER_RE = /^(?:v\.?\s?o\.?|n|na|narration|voice\s?over|나레이션|내레이션|독백|속마음|モノローグ|独白)$/i

const QUOTE_RE = /“([^“”]+)”|「([^「」]+)」|«([^«»]+)»|"([^"]+)"/g
const WHOLE_QUOTE_RE = /^(?:“([^“”]+)”|「([^「」]+)」|«([^«»]+)»|"([^"]+)"|["“「](.+?)["”」])$/
/** `"출구"라고 적힌`, `"내일"이라는`: words that are shown or named, not spoken. */
const NAMED_NOT_SPOKEN_RE = /^(?:이?라는|이?란(?=\s)|처럼|같은|이?라고\s*(?:적|쓰|쓴|써|새겨|불리|불린|표시))/
const QUOTE_PARTICLE_RE = /^\s*(?:이?라고|이?라며|이?라면서|하고|고)는?(?=\s)\s*/
const SPEECH_VERB_RE =
  /말했|말하|말을|물었|묻는|외쳤|외친|외치|소리쳤|소리치|소리친|대답|속삭|중얼|되물|답했|덧붙|내뱉|투덜|입을 열|재촉|애원|言っ|言う|尋ね|叫ん|答え|囁|呟|说|說|问|問|喊|\b(?:said|says|asked|asks|replied|replies|whisper(?:ed|s)|shout(?:ed|s)|yell(?:ed|s)|mutter(?:ed|s)|murmur(?:ed|s)|answer(?:ed|s)|cried|added|called|snapped|exclaimed)\b/i
const ABBREVIATION_RE = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|No|[A-Z])\.$/

type Item =
  | { kind: 'action'; text: string; startsLine: boolean; attribution?: boolean }
  | { kind: 'dialogue'; text: string; speaker?: string; direction?: string; continues?: boolean }
  | { kind: 'narration'; text: string; speaker?: string; direction?: string }
  | { kind: 'sfx' | 'caption' | 'meta' | 'transition'; text: string }

interface ScriptContext {
  subdivide: boolean
  /** The script has no blank lines between cuts, so every line of action is its own cut. */
  lineIsCut: boolean
  gapCues: boolean
  capsCues: boolean
}

interface Block {
  lines: string[]
  /** Set for a scene without content: the cut shows the heading itself. */
  outline?: string
  sceneIndex?: number
  hasShot: boolean
  hasDuration: boolean
  hasText: boolean
  /** Opened by a numbered-cut marker or a tag: keep it even if it holds no text. */
  explicit: boolean
  /** Separated from the previous block by nothing but a blank line. */
  afterBlank: boolean
}

/** Reading weight without spaces: 1 per CJK letter, half for everything narrower. */
function weigh(text: string): number {
  let total = 0
  for (const ch of text) {
    if (/\s/.test(ch)) continue
    total += ch.charCodeAt(0) >= 0x1100 ? 1 : 0.5
  }
  return total
}

function firstGroup(match: RegExpMatchArray): string {
  return (match.slice(1).find((g) => g !== undefined) ?? '').trim()
}

function labelKind(raw: string): LabelKind | undefined {
  return LABEL_KIND.get(raw.toLowerCase().replace(/[\s.]/g, ''))
}

/** Whether the text before a colon, a gap or a quote can be a character's name. */
function isSpeakerName(name: string, quoted = false): boolean {
  if (name.length === 0 || name.length > 20) return false
  if (!/\p{L}/u.test(name) || /[.!?…,/\\#@=[\]<>]/.test(name.replace(/^(?:Mr|Mrs|Ms|Dr)\./, ''))) return false
  if (labelKind(name)) return false
  const words = name.split(/\s+/)
  if (words.length > 3) return false
  // `그녀가 말했다: ...` is a sentence, not a name.
  if (name.length >= 3 && /(?:다|며|면서|지만|는데)$/.test(name)) return false
  if (words.length > 1 && words.some((w) => w.length > 1 && /(?:는|를|을|에서|에게|으로)$/.test(w))) return false
  // `One rule: never look back` is a sentence, `Old Man: ...` is a name.
  return quoted || words.every((w) => !/^\p{Script=Latin}/u.test(w) || /^\p{Lu}/u.test(w))
}

/** Separate `(한숨) 미안해. (고개를 숙이며)` into the spoken words and the stage directions. */
function parseSpeech(raw: string): { text: string; direction?: string } {
  const directions: string[] = []
  let text = raw.trim()
  const lead = text.match(/^[(（]([^)）]+)[)）]\s*(\S.*)$/)
  if (lead) {
    directions.push(lead[1].trim())
    text = lead[2]
  }
  const trail = text.match(/^(.*\S)\s*[(（]([^)）]+)[)）]$/)
  if (trail) {
    directions.push(trail[2].trim())
    text = trail[1]
  }
  const whole = text.match(WHOLE_QUOTE_RE)
  return {
    text: whole ? firstGroup(whole) : text,
    ...(directions.length > 0 ? { direction: directions.join(', ') } : {}),
  }
}

function speechItem(raw: string, speaker?: string, note?: string): Item {
  const { text, direction } = parseSpeech(raw)
  const voiceOver = note !== undefined && VOICE_OVER_RE.test(note.trim())
  const directions = [voiceOver ? '' : (note ?? '').trim(), direction ?? ''].filter(Boolean)
  return {
    kind: voiceOver ? 'narration' : 'dialogue',
    text,
    ...(speaker ? { speaker } : {}),
    ...(directions.length > 0 ? { direction: directions.join(', ') } : {}),
  }
}

function labelItem(kind: LabelKind, label: string, note: string | undefined, text: string): Item[] {
  switch (kind) {
    case 'dialogue':
      return [speechItem(text, undefined, note)]
    case 'narration': {
      const speech = parseSpeech(text)
      return [{ kind, text: speech.text, ...(speech.direction ? { direction: speech.direction } : {}) }]
    }
    case 'action':
      return proseItems(text)
    case 'music':
      return [{ kind: 'sfx', text: `${label}: ${text}` }]
    case 'meta':
      return [{ kind, text: `${label}${note ? ` (${note})` : ''}: ${text}` }]
    default:
      return [{ kind, text }]
  }
}

function splitSentences(text: string): string[] {
  const out: string[] = []
  let start = 0
  for (const m of text.matchAll(/[.!?…]+["'”’)\]]*(?=\s)|[。！？]+[”」』）]*/g)) {
    // `그는... 뛰었다`: a pause inside the sentence.
    if (/^(?:\.{2,}|…+)$/.test(m[0])) continue
    const end = m.index + m[0].length
    const sentence = text.slice(start, end).trim()
    if (ABBREVIATION_RE.test(sentence)) continue
    if (sentence) out.push(sentence)
    start = end
  }
  const rest = text.slice(start).trim()
  if (rest) out.push(rest)
  return out
}

function isSpokenQuote(before: string, inner: string, after: string): boolean {
  if (NAMED_NOT_SPOKEN_RE.test(after)) return false
  if (/[.!?…~,—–。！？、-]$/.test(inner)) return true
  const opensSentence = /(?:^|[.!?…。！？:：,"”」)])$/.test(before.trim())
  if (opensSentence && !after.trim()) return true
  return SPEECH_VERB_RE.test(splitSentences(after)[0] ?? '')
}

/** Prose with the quoted speech lifted out of it. */
function proseItems(line: string): Item[] {
  const items: Item[] = []
  let cursor = 0
  let speechBefore = false
  let attributed = false

  const pushText = (raw: string) => {
    let text = raw
    if (speechBefore) text = text.replace(QUOTE_PARTICLE_RE, '')
    text = text.trim().replace(/^[,，]\s*|[,，:：]$/g, '')
    if (!/[\p{L}\p{N}]/u.test(text)) return
    for (const sentence of splitSentences(text)) {
      const attribution = speechBefore && isAttribution(sentence)
      items.push({ kind: 'action', text: sentence, startsLine: items.length === 0, attribution })
      attributed = attribution
      speechBefore = false
    }
  }

  for (const m of line.matchAll(QUOTE_RE)) {
    const inner = firstGroup(m)
    const end = m.index + m[0].length
    if (!inner || !isSpokenQuote(line.slice(0, m.index), inner, line.slice(end))) continue
    attributed = false
    pushText(line.slice(cursor, m.index))
    items.push({
      kind: 'dialogue',
      text: inner.replace(/[,，、]$/, ''),
      // `"Sorry," he said. "I'm late."`: still the same person.
      continues: attributed,
    })
    speechBefore = true
    cursor = end
  }
  pushText(line.slice(cursor))
  return items
}

type LineResult =
  | { items: Item[] }
  /** A name or label alone on its line; the text follows below. */
  | { cue: (text: string) => Item[]; untilBlockEnd: boolean }

function readLine(rawLine: string, hasNext: boolean, ctx: ScriptContext): LineResult {
  const line = rawLine.replace(LEADING_BULLET_RE, '')

  const transition = line.match(TRANSITION_RE)
  if (transition) return { items: [{ kind: 'transition', text: transition[1] }] }

  const bracket = line.match(BRACKET_LABEL_RE)
  const bracketKind = bracket && labelKind(bracket[1])
  if (bracket && bracketKind) return { items: labelItem(bracketKind, bracket[1], undefined, bracket[2]) }

  const colon = line.match(COLON_RE)
  if (colon) {
    const [, name, note, text] = colon
    const kind = labelKind(name)
    if (kind) {
      if (text) return { items: labelItem(kind, name, note, text) }
      if (hasNext) return { cue: (next) => labelItem(kind, name, note, next), untilBlockEnd: false }
    } else if (isSpeakerName(name, WHOLE_QUOTE_RE.test(text))) {
      const isTimeOrUrl = text.startsWith('//') || (/\d$/.test(name) && /^\d/.test(text))
      if (text && !isTimeOrUrl) return { items: [speechItem(text, name, note)] }
      if (!text && hasNext) return { cue: (next) => [speechItem(next, name, note)], untilBlockEnd: false }
    }
  }

  const half = line.match(HALF_PAREN_RE)
  if (half) {
    const kind = HALF_PAREN_KIND.get(half[1].toLowerCase()) ?? labelKind(half[1])
    if (kind) return { items: labelItem(kind, half[1], undefined, half[2]) }
    if (/^\p{Script=Hangul}+\d?$/u.test(half[1]) && isSpeakerName(half[1])) {
      return { items: [speechItem(half[2], half[1])] }
    }
  }

  const gap = ctx.gapCues ? line.match(GAP_CUE_RE) : null
  if (gap) {
    const kind = labelKind(gap[1])
    if (kind) return { items: labelItem(kind, gap[1], gap[2], gap[3]) }
    if (isSpeakerName(gap[1])) return { items: [speechItem(gap[3], gap[1], gap[2])] }
  }

  const nameQuote = line.match(NAME_QUOTE_RE)
  if (nameQuote && WHOLE_QUOTE_RE.test(nameQuote[2]) && isSpeakerName(nameQuote[1], true)) {
    const [, name, quote] = nameQuote
    const speech = speechItem(quote, NOT_A_NAME_RE.test(name) ? undefined : name)
    return {
      items: NOT_A_NAME_RE.test(name) ? [{ kind: 'action', text: name, startsLine: true }, speech] : [speech],
    }
  }

  const caps = ctx.capsCues && hasNext ? line.match(CAPS_CUE_RE) : null
  if (caps) {
    const [, name, note] = caps
    return {
      cue: (next) =>
        labelKind(name) === 'narration'
          ? labelItem('narration', name, note, next)
          : [speechItem(next, name, note)],
      untilBlockEnd: true,
    }
  }

  const items = proseItems(line)
  return { items: items.length > 0 ? items : [{ kind: 'action', text: line, startsLine: true }] }
}

function isAttribution(text: string): boolean {
  return weigh(text) <= MAX_ATTRIBUTION_WEIGHT && SPEECH_VERB_RE.test(text)
}

function readBlock(lines: string[], ctx: ScriptContext): Item[] {
  // Undo hard line wraps, e.g. from a PDF: the sentence goes on in lower case.
  const joined: string[] = []
  for (const line of lines) {
    const prev = joined[joined.length - 1]
    if (prev && /^[a-z]/.test(line) && /[\p{Ll},]$/u.test(prev)) joined[joined.length - 1] = `${prev} ${line}`
    else joined.push(line)
  }

  const items: Item[] = []
  for (let i = 0; i < joined.length; i += 1) {
    const result = readLine(joined[i], i + 1 < joined.length, ctx)
    if ('items' in result) {
      // A line of its own after a quote: `"신경 꺼."` / `수현이 차갑게 말했다.`
      const prev = items[items.length - 1]
      const [first, second] = result.items
      if (prev?.kind === 'dialogue' && !prev.speaker && first?.kind === 'action' && second?.kind !== 'dialogue') {
        first.attribution ||= isAttribution(first.text)
      }
      items.push(...result.items)
      continue
    }
    const last = result.untilBlockEnd ? joined.length : i + 2
    const spoken = joined.slice(i + 1, last)
    // `(panting)` on its own line belongs to the words after it.
    items.push(...result.cue(spoken.join(' ')))
    i = last - 1
  }
  return items
}

class BeatBuilder {
  private action: string[] = []
  private dialogue: string[] = []
  private narration: string[] = []
  private sfx: string[] = []
  private caption: string[] = []
  private speakers: string[] = []
  private voiceOverSpeaker?: string
  private lastSpeaker?: string
  private transition?: string
  private sentences = 0
  private actionWeight = 0
  private speechWeight = 0

  get isEmpty(): boolean {
    return (
      this.action.length + this.dialogue.length + this.narration.length + this.sfx.length + this.caption.length === 0
    )
  }

  /** Whether `item` still belongs to this cut. */
  accepts(item: Item, ctx: ScriptContext): boolean {
    const spoken = this.dialogue.length > 0
    switch (item.kind) {
      case 'action':
        if (item.attribution) return true
        // Narration that came first still needs its picture.
        if (spoken || (this.narration.length > 0 && this.sentences > 0)) return false
        if (this.sentences === 0) return true
        if (ctx.lineIsCut && item.startsLine) return false
        return (
          this.sentences < MAX_ACTION_SENTENCES && this.actionWeight + weigh(item.text) <= MAX_ACTION_WEIGHT
        )
      case 'meta':
        return !spoken
      case 'dialogue': {
        if (this.narration.length > 0) return false
        if (!spoken) return true
        const samePerson = item.continues || (item.speaker !== undefined && item.speaker === this.lastSpeaker)
        return samePerson && this.speechWeight + weigh(item.text) <= MAX_SPEECH_WEIGHT
      }
      case 'narration':
        if (spoken) return false
        return this.narration.length === 0 || this.speechWeight + weigh(item.text) <= MAX_SPEECH_WEIGHT
      default:
        return true
    }
  }

  add(item: Item): void {
    switch (item.kind) {
      case 'action':
        this.action.push(item.text)
        this.sentences += 1
        this.actionWeight += weigh(item.text)
        break
      case 'meta':
        this.action.push(item.text)
        break
      case 'dialogue':
      case 'narration':
        this[item.kind].push(item.text)
        this.speechWeight += weigh(item.text)
        if (item.direction) this.action.push(`${item.speaker ? `${item.speaker} ` : ''}(${item.direction})`)
        if (item.kind === 'narration') this.voiceOverSpeaker ??= item.speaker
        else if (item.speaker) {
          this.lastSpeaker = item.speaker
          if (!this.speakers.includes(item.speaker)) this.speakers.push(item.speaker)
        }
        break
      case 'transition':
        this.transition = item.text
        break
      default:
        this[item.kind].push(item.text)
    }
  }

  build(): ScriptBeat {
    const speaker = this.speakers.join(', ') || this.voiceOverSpeaker
    return {
      action: this.action.join(' '),
      dialogue: this.dialogue.join('\n'),
      narration: this.narration.join('\n'),
      sfx: this.sfx.join(' '),
      caption: this.caption.join('\n'),
      ...(speaker ? { speaker } : {}),
      ...(this.transition ? { transition: this.transition } : {}),
    }
  }
}

/** A speech too long for one cut, divided between sentences. */
function divideSpeech(item: Item): Item[] {
  if (item.kind !== 'dialogue' && item.kind !== 'narration') return [item]
  if (weigh(item.text) <= MAX_SPEECH_WEIGHT) return [item]
  const parts: string[] = []
  for (const sentence of splitSentences(item.text)) {
    const prev = parts[parts.length - 1]
    if (prev !== undefined && weigh(prev) + weigh(sentence) <= MAX_SPEECH_WEIGHT) {
      parts[parts.length - 1] = `${prev} ${sentence}`
    } else {
      parts.push(sentence)
    }
  }
  return parts.map((text, i) => (i === 0 ? { ...item, text } : { kind: item.kind, text, speaker: item.speaker }))
}

function groupItems(items: Item[], ctx: ScriptContext): ScriptBeat[] {
  const beats: ScriptBeat[] = []
  let current = new BeatBuilder()
  for (const item of ctx.subdivide ? items.flatMap(divideSpeech) : items) {
    if (ctx.subdivide && !current.isEmpty && !current.accepts(item, ctx)) {
      beats.push(current.build())
      current = new BeatBuilder()
    }
    current.add(item)
  }
  beats.push(current.build())
  return beats
}

type Boundary =
  | { kind: 'scene' | 'chapter'; heading: string }
  | { kind: 'cut'; rest: string }
  | { kind: 'divider' | 'blank' }

function readBoundary(line: string, numberedList: boolean): Boundary | null {
  if (!line) return { kind: 'blank' }
  if (DIVIDER_RE.test(line)) return { kind: 'divider' }

  const bare = line.replace(/^#{1,6}\s+(?=\D)/, '').replace(/^\*\*(.+)\*\*$/, '$1')
  // A heading is a short label; `Scene 1 was a disaster.` is a sentence.
  const isLabel = (rest: string) => rest.length <= 60 && !/(?:[!?。]|다\.?|[a-z]\.)$/.test(rest)

  if (SCENE_HASH_RE.test(bare) || SLUG_LINE_RE.test(bare)) return { kind: 'scene', heading: bare }
  const sceneWord = bare.match(SCENE_WORD_RE)
  if (sceneWord && isLabel(sceneWord[1])) return { kind: 'scene', heading: bare }
  const chapter = bare.match(CHAPTER_RE)
  if (chapter && isLabel(chapter[1])) return { kind: 'chapter', heading: bare }

  const cut = line.match(CUT_BRACKET_RE) ?? line.match(CUT_NUMBER_RE)
  if (cut) return { kind: 'cut', rest: cut[1] }
  const listed = numberedList ? line.match(LIST_NUMBER_RE) : null
  if (listed) return { kind: 'cut', rest: listed[2] }
  const numbered = line.match(HASH_NUMBER_RE)
  if (numbered) {
    return LOCATION_HINT_RE.test(numbered[1])
      ? { kind: 'scene', heading: line }
      : { kind: 'cut', rest: numbered[1] }
  }
  return null
}

function readBlocks(
  lines: string[],
  boundaries: Array<Boundary | null>,
): { scenes: string[]; blocks: Block[]; numberedCuts: boolean } {
  const numberedCuts = boundaries.some((b) => b?.kind === 'cut')
  const scenes: string[] = []
  const blocks: Block[] = []
  let open: Block | null = null
  let sceneIndex: number | undefined
  let sceneBlocks = 0
  let lastHeadingWasChapter = false
  let sinceBlock: Boundary['kind'] | null = null
  let insideNumberedCut = false

  const start = (explicit: boolean): Block => {
    open = {
      lines: [],
      ...(sceneIndex !== undefined ? { sceneIndex } : {}),
      hasShot: false,
      hasDuration: false,
      hasText: false,
      explicit,
      afterBlank: sinceBlock === 'blank',
    }
    blocks.push(open)
    sceneBlocks += 1
    sinceBlock = null
    return open
  }

  const closeScene = () => {
    // A heading with nothing under it still becomes a cut, so an outline is not lost.
    if (sceneIndex !== undefined && sceneBlocks === 0) start(true).outline = scenes[sceneIndex]
  }

  const pushLine = (line: string) => {
    const body = line.replace(LEADING_BULLET_RE, '')
    const shot = SHOT_RE.test(line)
    const duration = DURATION_RE.test(line)
    const leadsWithTag = body.search(SHOT_RE) === 0 || body.search(DURATION_RE) === 0
    const hasText = body.replace(TAGS_RE, '').trim() !== ''
    // `[CU]` and `[2s]` may share a cut, but a tagged line after a finished tagged cut is the next one.
    const opensCut =
      open === null ||
      (leadsWithTag &&
        ((shot && open.hasShot) ||
          (duration && open.hasDuration) ||
          (hasText && open.hasText && (open.hasShot || open.hasDuration))))
    const block = open === null || opensCut ? start(shot || duration) : open
    block.hasShot ||= shot
    block.hasDuration ||= duration
    block.hasText ||= hasText
    block.explicit ||= shot || duration
    block.lines.push(line)
  }

  for (const [i, line] of lines.entries()) {
    const boundary = boundaries[i]
    if (!boundary) {
      pushLine(line)
      continue
    }
    // Numbered cuts may have blank lines between their own parts.
    if (boundary.kind === 'blank' && numberedCuts && insideNumberedCut) continue

    open = null
    if (boundary.kind === 'cut') {
      insideNumberedCut = true
      start(true)
      if (boundary.rest) pushLine(boundary.rest)
      continue
    }
    if (boundary.kind === 'scene' || boundary.kind === 'chapter') {
      insideNumberedCut = false
      if (lastHeadingWasChapter && sceneBlocks === 0 && boundary.kind === 'scene') {
        scenes[scenes.length - 1] += `${CHAPTER_JOINER}${boundary.heading}`
      } else {
        closeScene()
        scenes.push(boundary.heading)
        sceneIndex = scenes.length - 1
        sceneBlocks = 0
      }
      lastHeadingWasChapter = boundary.kind === 'chapter'
    }
    if (boundary.kind !== 'blank' || (sinceBlock === null && blocks.length > 0)) sinceBlock = boundary.kind
  }
  closeScene()
  return { scenes, blocks, numberedCuts }
}

/**
 * The place and time in a scene heading, for prompts: `S#1. 골목 / 밤` gives `골목 / 밤`.
 * Empty when the heading is only a number or a chapter.
 */
export function sceneLocation(heading: string): string {
  const [first, ...rest] = heading.split(CHAPTER_JOINER)
  const own = CHAPTER_RE.test(first) ? rest.join(CHAPTER_JOINER) : heading
  return own.replace(SCENE_NUMBER_RE, '').trim()
}

/** Split raw script or story text into scenes and beats. */
export function splitScript(rawText: string, options: SplitScriptOptions = {}): ScriptSplit {
  const lines = rawText
    .replace(/[\uFEFF\u200B]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u3000/g, '  ')
    .replace(/\u00A0/g, ' ')
    .split('\n')
    .map((l) => l.trim())

  const listNumbers = lines.flatMap((l) => l.match(LIST_NUMBER_RE)?.[1] ?? [])
  const numberedList = listNumbers.length >= 2 && listNumbers.every((n, i) => Number(n) === i + 1)
  const boundaries = lines.map((l) => readBoundary(l, numberedList))
  const tagged = lines.some((l) => SHOT_RE.test(l) || DURATION_RE.test(l))
  const { scenes, blocks, numberedCuts } = readBlocks(lines, boundaries)

  const gapCueCount = lines.filter((l) => {
    const m = l.match(GAP_CUE_RE)
    return m !== null && (labelKind(m[1]) !== undefined || isSpeakerName(m[1]))
  }).length
  const capsCueCount = lines.filter((l, i) => CAPS_CUE_RE.test(l) && !TRANSITION_RE.test(l) && lines[i + 1]).length
  const ctx: ScriptContext = {
    subdivide: options.subdivide !== false && !tagged && !numberedCuts,
    lineIsCut: !blocks.some((b) => b.afterBlank),
    gapCues: gapCueCount >= 2,
    capsCues: capsCueCount >= 2 || (capsCueCount > 0 && lines.some((l) => SLUG_LINE_RE.test(l))),
  }

  const beats: ScriptBeat[] = []
  for (const block of blocks) {
    if (block.outline !== undefined) {
      beats.push({
        action: block.outline,
        dialogue: '',
        narration: '',
        sfx: '',
        caption: '',
        sceneIndex: block.sceneIndex,
      })
      continue
    }
    let text = block.lines.join('\n')
    const shot = text.match(SHOT_RE)
    if (shot) text = text.replace(SHOT_RE, '')
    const duration = text.match(DURATION_RE)
    if (duration) text = text.replace(DURATION_RE, '')
    const seconds = duration ? Number.parseFloat(duration[1] ?? duration[2]) : 0

    const content = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    for (const beat of groupItems(readBlock(content, ctx), ctx)) {
      const hasText = beat.action || beat.dialogue || beat.narration || beat.sfx || beat.caption
      if (!hasText && !block.explicit) {
        // `CUT TO:` on its own describes how the previous cut ends.
        const prev = beats[beats.length - 1]
        if (prev && beat.transition) prev.transition = beat.transition
        continue
      }
      beats.push({
        ...beat,
        ...(shot ? { shotSize: shot[1].toUpperCase() } : {}),
        ...(seconds > 0 ? { durationMs: Math.round(seconds * 1000) } : {}),
        ...(block.sceneIndex !== undefined ? { sceneIndex: block.sceneIndex } : {}),
      })
    }
  }
  return { scenes, beats }
}
