import { describe, expect, it } from 'vitest'
import { parseScript, parseScriptToCuts } from '@/core/scriptImport'
import { splitScript, type ScriptBeat } from '@/core/scriptSplit'
import { openStudio, savesSettled } from './helpers/studio'

const beats = (text: string, options = {}) => splitScript(text, options).beats

/** The filled-in fields only, so a test shows exactly what one cut contains. */
const brief = (list: ScriptBeat[]) =>
  list.map((b) => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== '' && v !== undefined)))

const PROSE_KO =
  '비가 내리는 골목. 민수는 우산도 없이 뛰었다. 모퉁이를 돌자 지연이 서 있었다. "왜 이제 와?" 그녀가 물었다. 민수는 숨을 고르며 고개를 숙였다. 멀리서 천둥이 울렸다.'

const SCREENPLAY_KO = `S#1. 골목 / 밤
비가 내린다.
민수: 미안해, 늦었어.
지연: 왜 이제 와?
효과음: 천둥

S#2. 편의점 / 낮
지연이 라면을 고른다.
민수가 문을 연다.
민수(숨을 고르며): 여기 있었네.
민수(N): 그날은 이미 늦어 있었다.`

const SCREENPLAY_EN = `INT. ALLEY - NIGHT

Rain falls on the
empty street. Minsu runs.

MINSU
(panting)
Sorry I'm late.

JIYEON (V.O.)
I had already decided.

CUT TO:

EXT. CAFE - DAY

They sit in silence.`

describe('script splitting: prose', () => {
  it('divides one paragraph into cuts and lifts the quoted line into dialogue', () => {
    expect(brief(beats(PROSE_KO))).toEqual([
      { action: '비가 내리는 골목. 민수는 우산도 없이 뛰었다.' },
      { action: '모퉁이를 돌자 지연이 서 있었다. 그녀가 물었다.', dialogue: '왜 이제 와?' },
      { action: '민수는 숨을 고르며 고개를 숙였다. 멀리서 천둥이 울렸다.' },
    ])
  })

  it('keeps a quote that continues after "he said" in one cut, and gives a reply its own', () => {
    const cuts = beats('"Sorry," he said. "I\'m late." She looked away. "You always are."')
    expect(cuts.map((c) => c.dialogue)).toEqual(["Sorry\nI'm late.", 'You always are.'])
    expect(beats('"왜?" "그냥."').map((c) => c.dialogue)).toEqual(['왜?', '그냥.'])
  })

  it('keeps "she said" on the next line with the words it belongs to', () => {
    expect(brief(beats('“몇 층 가?”\n“신경 꺼.”\n수현이 차갑게 말했다.\n민수가 말했다. “그럼 같이 가.”'))).toEqual([
      { dialogue: '몇 층 가?' },
      { dialogue: '신경 꺼.', action: '수현이 차갑게 말했다.' },
      { action: '민수가 말했다.', dialogue: '그럼 같이 가.' },
    ])
    expect(brief(beats('민수는 "좋아" 하고 대답했다.'))).toEqual([{ action: '민수는 대답했다.', dialogue: '좋아' }])
  })

  it('leaves quoted words that nobody speaks in the action', () => {
    for (const line of ['문에 "출구"라고 적힌 간판이 있다.', 'A sign read "EXIT" above the door.', '"내일"이라는 말이 낯설다.']) {
      expect(brief(beats(line))).toEqual([{ action: line }])
    }
  })

  it('does not break sentences at abbreviations, times, decimals or mid-sentence pauses', () => {
    for (const line of ['Mr. Kim met Dr. Lee.', '10:30에 알람이 울렸다.', '체온은 38.5도였다.', '그는... 뛰었다.']) {
      expect(brief(beats(line))).toEqual([{ action: line }])
    }
  })

  it('treats *** as a scene break and never as text', () => {
    expect(brief(beats('비가 그쳤다.\n***\n다음 날 아침.'))).toEqual([
      { action: '비가 그쳤다.' },
      { action: '다음 날 아침.' },
    ])
  })
})

describe('script splitting: scripts', () => {
  it('reads S# headings, unquoted lines, stage directions and voice-over', () => {
    const { scenes, beats: cuts } = splitScript(SCREENPLAY_KO)
    expect(scenes).toEqual(['S#1. 골목 / 밤', 'S#2. 편의점 / 낮'])
    expect(brief(cuts)).toEqual([
      { sceneIndex: 0, action: '비가 내린다.', dialogue: '미안해, 늦었어.', speaker: '민수' },
      { sceneIndex: 0, dialogue: '왜 이제 와?', speaker: '지연', sfx: '천둥' },
      { sceneIndex: 1, action: '지연이 라면을 고른다.' },
      { sceneIndex: 1, action: '민수가 문을 연다. 민수 (숨을 고르며)', dialogue: '여기 있었네.', speaker: '민수' },
      { sceneIndex: 1, narration: '그날은 이미 늦어 있었다.', speaker: '민수' },
    ])
  })

  it('reads an English screenplay with names in capitals and wrapped lines', () => {
    const { scenes, beats: cuts } = splitScript(SCREENPLAY_EN)
    expect(scenes).toEqual(['INT. ALLEY - NIGHT', 'EXT. CAFE - DAY'])
    expect(brief(cuts)).toEqual([
      { sceneIndex: 0, action: 'Rain falls on the empty street. Minsu runs.' },
      { sceneIndex: 0, action: 'MINSU (panting)', dialogue: "Sorry I'm late.", speaker: 'MINSU' },
      { sceneIndex: 0, narration: 'I had already decided.', speaker: 'JIYEON', transition: 'CUT TO' },
      { sceneIndex: 1, action: 'They sit in silence.' },
    ])
  })

  it('reads names set apart by a tab or a wide gap', () => {
    const cuts = beats('비가 내린다.\n민수\t미안해, 늦었어.\n지연   왜 이제 와?')
    expect(cuts.map((c) => [c.speaker, c.dialogue])).toEqual([
      ['민수', '미안해, 늦었어.'],
      ['지연', '왜 이제 와?'],
    ])
  })

  it('reads the other ways to write a line', () => {
    const cases: Array<[string, Partial<ScriptBeat>]> = [
      ['민수: "미안해"', { speaker: '민수', dialogue: '미안해' }],
      ['민수 "미안해"', { speaker: '민수', dialogue: '미안해' }],
      ['민수:\n미안해', { speaker: '민수', dialogue: '미안해' }],
      ['경찰 1: 멈춰!', { speaker: '경찰 1', dialogue: '멈춰!' }],
      ['대사: 미안해', { dialogue: '미안해' }],
      ['NA) 그날은 비가 왔다.', { narration: '그날은 비가 왔다.' }],
      ['[나레이션] 그날은 비가 왔다.', { narration: '그날은 비가 왔다.' }],
      ['E) 빗소리', { sfx: '빗소리' }],
      ['BGM: 잔잔한 피아노', { sfx: 'BGM: 잔잔한 피아노' }],
      ['자막: 3년 전', { caption: '3년 전' }],
      ['화면: 비 내리는 창가', { action: '비 내리는 창가' }],
    ]
    for (const [text, expected] of cases) expect(brief(beats(text)), text).toEqual([expected])
  })

  it('does not take every colon for a speaker', () => {
    for (const line of [
      '장소: 골목',
      '시간: 밤',
      '오후 3:30에 만났다.',
      'https://frameiea.com/app',
      'One rule: never look back.',
      '그녀가 말했다: 가자.',
    ]) {
      const [cut, ...rest] = beats(line)
      expect(rest, line).toEqual([])
      expect([cut.dialogue, cut.speaker], line).toEqual(['', undefined])
      expect(cut.action, line).toBe(line)
    }
  })

  it('makes every line a cut when the script has no blank lines between cuts', () => {
    expect(beats('골목 전경\n민수 등장\n지연 뒤돌아본다').map((c) => c.action)).toEqual([
      '골목 전경',
      '민수 등장',
      '지연 뒤돌아본다',
    ])
  })

  it('divides a speech that is too long for one cut and keeps the speaker', () => {
    const line = '나는 오래전부터 이 말을 하고 싶었어. 그날 네가 떠난 뒤로 하루도 편하게 잠든 적이 없었어. '
    const cuts = beats(`민수: ${line.repeat(3)}`)
    expect(cuts.length).toBeGreaterThan(1)
    expect(cuts.every((c) => c.speaker === '민수')).toBe(true)
    expect(cuts.map((c) => c.dialogue).join(' ')).toBe(line.repeat(3).trim())
  })

  it('turns an outline of headings into one cut per scene', () => {
    const { scenes, beats: cuts } = splitScript('S#1. 골목\n\nS#2. 카페')
    expect(scenes).toHaveLength(2)
    expect(cuts.map((c) => [c.sceneIndex, c.action])).toEqual([
      [0, 'S#1. 골목'],
      [1, 'S#2. 카페'],
    ])
  })
})

describe('script splitting: cuts the writer already planned', () => {
  it('keeps one cut per block in a script with shot tags', () => {
    const cuts = beats('[WS] 골목. 비가 내린다. 민수가 뛴다. 지연이 본다.\n민수: 미안해\n지연: 왜?\n\n[CU] 민수의 손.')
    expect(brief(cuts)).toEqual([
      {
        shotSize: 'WS',
        action: '골목. 비가 내린다. 민수가 뛴다. 지연이 본다.',
        dialogue: '미안해\n왜?',
        speaker: '민수, 지연',
      },
      { shotSize: 'CU', action: '민수의 손.' },
    ])
  })

  it('starts a cut at each tagged line, but lets [CU] and [2s] share one', () => {
    expect(brief(beats('[WS] 골목.\n[CU] 민수의 손.\n[2s] 지연이 본다.'))).toEqual([
      { shotSize: 'WS', action: '골목.' },
      { shotSize: 'CU', action: '민수의 손.' },
      { durationMs: 2000, action: '지연이 본다.' },
    ])
    expect(brief(beats('[CU]\n[2s]\n민수의 손.'))).toEqual([{ shotSize: 'CU', durationMs: 2000, action: '민수의 손.' }])
  })

  it('follows numbered cuts, even with blank lines inside them', () => {
    expect(brief(beats('1컷\n비 내리는 골목\n\n민수: 미안해\n\n2컷. 번개\nE) 콰광\n\n[컷 3]\n지연이 돌아선다'))).toEqual([
      { action: '비 내리는 골목', dialogue: '미안해', speaker: '민수' },
      { action: '번개', sfx: '콰광' },
      { action: '지연이 돌아선다' },
    ])
  })

  it('reads a list numbered 1, 2, 3 as cuts, but not a stray number', () => {
    expect(brief(beats('1. 비 내리는 골목\n2. 민수: 미안해\n3. 지연이 돌아선다'))).toEqual([
      { action: '비 내리는 골목' },
      { dialogue: '미안해', speaker: '민수' },
      { action: '지연이 돌아선다' },
    ])
    expect(brief(beats('컷1 / 골목 전경\n컷2 / 민수 등장'))).toEqual([{ action: '골목 전경' }, { action: '민수 등장' }])
    expect(beats('24) 번째 밤이었다.')[0].action).toBe('24) 번째 밤이었다.')
  })

  it('does not read a sentence about a scene or a cut as a heading', () => {
    const { scenes, beats: cuts } = splitScript('장면 1이 끝났다. 3막은 없다.\n\n1컷 더 찍자.\n\nScene 1 was a disaster.')
    expect(scenes).toEqual([])
    expect(cuts.map((c) => c.action)).toEqual(['장면 1이 끝났다. 3막은 없다.', '1컷 더 찍자.', 'Scene 1 was a disaster.'])
  })

  it('keeps one cut per block when subdivide is off', () => {
    const text = '비가 내린다.\n민수가 뛴다.\n민수: 미안해\n지연: 왜?\n\n천둥이 울린다.'
    expect(beats(text, { subdivide: false })).toHaveLength(2)
    expect(beats(text).length).toBeGreaterThan(2)
  })
})

describe('script splitting: safety', () => {
  it('returns nothing for empty input and ignores surrounding blank lines', () => {
    expect(splitScript(' \n\n ')).toEqual({ scenes: [], beats: [] })
    expect(beats('\n\n골목 전경\n민수 등장\n')).toHaveLength(2)
  })

  it('loses no words, whatever the format', () => {
    const samples = [
      PROSE_KO,
      SCREENPLAY_KO,
      SCREENPLAY_EN,
      '제3화\n\nS#1. 옥상\n둘: 셋\n(넷) 다섯\n참고: 여섯\n[일곱] 여덟\n아홉) 열',
      '"하나" 둘 "셋." 넷 “다섯” 여섯\n\n「일곱」 여덟: "아홉" (열)',
    ]
    // Labels and particles that only say what kind of text follows.
    const markup = new Set(['효과음', 'N', 'V', 'O'])
    for (const text of samples) {
      for (const subdivide of [true, false]) {
        const { scenes, beats: cuts } = splitScript(text, { subdivide })
        const kept = [...scenes, ...cuts.flatMap((c) => Object.values(c))].join(' ')
        const words = text.match(/[\p{L}\p{N}']+/gu)!.filter((w) => !markup.has(w))
        expect(words.filter((w) => !kept.includes(w)), text).toEqual([])
      }
    }
  })

  it('stays fast on a whole novel chapter and on one very long line', () => {
    const started = performance.now()
    expect(beats(`${PROSE_KO}\n\n`.repeat(500)).length).toBe(1500)
    beats('민수는 '.repeat(20_000))
    beats('"'.repeat(20_000))
    beats('('.repeat(20_000))
    expect(performance.now() - started).toBeLessThan(3000)
  })
})

describe('script import: cuts and scenes', () => {
  it('links cuts to one scene per heading and adds bubbles', () => {
    const { cuts, scenes } = parseScript(SCREENPLAY_KO, { autoTime: true, formatId: 'film' })
    expect(scenes.map((s) => s.heading)).toEqual(['S#1. 골목 / 밤', 'S#2. 편의점 / 낮'])
    expect(scenes.flatMap((s) => s.cutIds)).toEqual(cuts.map((c) => c.id))
    for (const scene of scenes) {
      for (const id of scene.cutIds) expect(cuts.find((c) => c.id === id)?.sceneId).toBe(scene.id)
    }
    expect(cuts[0].visuals.overlays.map((o) => [o.type, o.text])).toEqual([['speech_bubble', '미안해, 늦었어.']])
    expect(cuts[4].visuals.overlays.map((o) => o.type)).toEqual(['narration_box'])
    expect(cuts.every((c) => c.direction.durationMs === c.direction.durationAutoMs)).toBe(true)
  })

  it('adds the scenes to the open board, or replaces them, and undoes both', async () => {
    const studio = await openStudio()
    const { appendImportedCuts, undo } = studio.state()
    const before = studio.state().doc
    const headings = () => (studio.state().doc.scenes ?? []).map((s) => s.heading)

    const first = parseScript('S#1. 골목\n비가 내린다.')
    appendImportedCuts(first.cuts, false, first.scenes)
    expect(headings()).toEqual([...(before.scenes ?? []).map((s) => s.heading), 'S#1. 골목'])
    expect(studio.state().doc.cuts).toHaveLength(before.cuts.length + 1)

    const second = parseScript('S#2. 카페\n커피가 식는다.')
    appendImportedCuts(second.cuts, true, second.scenes)
    expect(headings()).toEqual(['S#2. 카페'])
    await savesSettled()
    expect(studio.stored(before.id)?.scenes?.[0].cutIds).toEqual([second.cuts[0].id])

    undo()
    undo()
    expect(studio.state().doc.cuts.map((c) => c.id)).toEqual(before.cuts.map((c) => c.id))
    expect(studio.state().doc.scenes).toEqual(before.scenes)
  })

  it('parseScriptToCuts returns cuts that point to no scene', () => {
    expect(parseScriptToCuts(SCREENPLAY_KO).every((c) => c.sceneId === undefined)).toBe(true)
  })
})
