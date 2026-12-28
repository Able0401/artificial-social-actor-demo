import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApp } from '../contexts/AppContext'
import { Check, ChevronDown, ChevronLeft, CircleAlert, Plus } from 'lucide-react'
import { TURN_ENDPOINT, TURN_TIMEOUT, MAX_FIELD } from '../lib/settings'
import { EXAMPLE, exampleFields, localizeExample } from '../lib/example'
import { FIELDS } from '../lib/fields'
import { LangToggle, useLang, tr } from '../lib/i18n'
import { Face, Scene } from '../lib/stage'

// The model appends this marker to its last message when the talk is over.
// Both markers are accepted whichever language is selected.
const END_MARKER = { en: '[END]', ko: '대화끝' }
const END_RE = /(대화끝|\[END\])$/
const withoutEndMarker = (message) => message.trim().replace(END_RE, '').trimEnd()

const MAX_TURNS = 20 // 10 per agent
const isFinished = (conversations) =>
  conversations.length >= MAX_TURNS || END_RE.test((conversations.at(-1)?.message || '').trim())

// Waits, but returns at once when the run is stopped.
const pause = (ms, signal) => new Promise((resolve) => {
  const timer = setTimeout(resolve, ms)
  signal.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
})

// What stopped a run and what to do about it. `button` is what the main button says.
const PROBLEMS = {
  offline: (button) => ({ en: `Could not reach the AI. Check your internet connection, then press “${button}”.`, ko: `AI에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 ‘${button}’를 눌러 주세요.` }),
  limit: () => ({ en: 'The demo has reached its daily limit. Please try again tomorrow.', ko: '오늘 데모 사용량이 다 찼습니다. 내일 다시 시도해 주세요.' }),
  long: (button) => ({ en: `Your text and the dialogue are too long to send. Shorten your text, then press “${button}”.`, ko: `입력한 글과 대화가 너무 길어 보내지 못했습니다. 입력한 글을 줄인 뒤 ‘${button}’를 눌러 주세요.` }),
  silent: (button) => ({ en: `The AI did not respond. Press “${button}”.`, ko: `AI가 응답하지 않았습니다. ‘${button}’를 눌러 주세요.` }),
  unreadable: (button) => ({ en: `The AI's answer could not be read. Press “${button}”.`, ko: `AI의 답을 제대로 받지 못했습니다. ‘${button}’를 눌러 주세요.` }),
  slow: (button) => ({ en: `The AI took too long to answer. Press “${button}”.`, ko: `AI가 답하는 데 너무 오래 걸려 협상을 멈췄습니다. ‘${button}’를 눌러 주세요.` })
}

// A text setting that grows with what is written in it. App.css sizes the box from data-text.
const GrowingText = ({ value, placeholder, ...box }) => (
  <div className="growing" data-text={value || placeholder}>
    <textarea rows={1} value={value} placeholder={placeholder} maxLength={MAX_FIELD} {...box} />
  </div>
)

const FieldLabel = ({ id }) => {
  const { lang } = useLang()
  return <label htmlFor={id}>{tr(lang, FIELDS[id].name)} <span>{tr(lang, FIELDS[id].gist)}</span></label>
}

// Why my agent said a message: the first two lines, or all of it. A new message comes the way the
// visitor left the last one.
const Why = ({ title, hint, text, openRef, onToggle }) => {
  const [isOpen, setIsOpen] = useState(() => openRef.current)
  const boxRef = useRef(null)
  const toggle = () => {
    openRef.current = !isOpen
    setIsOpen(!isOpen)
    setTimeout(() => { // once the box has its new height
      if (openRef.current) boxRef.current?.scrollIntoView({ block: 'nearest' }) // the rest of it may be below the edge
      onToggle()
    }, 0)
  }

  return (
    <div className="why" ref={boxRef}>
      <button type="button" aria-expanded={isOpen} onClick={toggle}>
        <b>{title}</b>
        <span>{hint}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <p onClick={isOpen ? undefined : toggle}>{text}</p>
    </div>
  )
}

const SimulationPage = () => {
  const { projectId } = useParams()
  const { getProject, updateProject } = useApp()
  const { lang } = useLang()
  const t = (en, ko) => tr(lang, { en, ko })
  const [project, setProject] = useState(null)
  const [situation, setSituation] = useState('')

  // 내 정보 - 4개 전략적 필드
  const [myPosition, setMyPosition] = useState('')
  const [myInterest, setMyInterest] = useState('')
  const [myDisclosureStrategy, setMyDisclosureStrategy] = useState('')
  const [myInferenceStrategy, setMyInferenceStrategy] = useState('')

  // 상대방 정보
  const [opponentType, setOpponentType] = useState('') // 'cunning' or 'desperate'

  const [rounds, setRounds] = useState([])
  const [currentRound, setCurrentRound] = useState(1)
  const [isRunning, setIsRunning] = useState(false)
  const conversationEndRef = useRef(null)
  const [isLoading, setIsLoading] = useState(false)
  const [currentTurnInfo, setCurrentTurnInfo] = useState({ turn: 0, role: '', who: 'mine', total: 20 })
  const [turnCount, setTurnCount] = useState({ myASA: 0, counterpart: 0 })
  const runRef = useRef(null) // the live run: { controller, conversations }. Never more than one.
  const followRef = useRef(false) // keep the newest message in view during a run
  const loadedRef = useRef(null) // the project whose saved text is on the page
  const runButtonRef = useRef(null)
  const whyOpenRef = useRef(false)
  const tabsRef = useRef(null)
  const settingsRef = useRef(null)
  const [notice, setNotice] = useState('') // a key of PROBLEMS, or nothing
  const [showsEmpty, setShowsEmpty] = useState(false) // Start was pressed with empty settings
  // Phones fold the two setting panels. Wider screens always show them (App.css).
  const [contextOpen, setContextOpen] = useState(false)
  const [mineOpen, setMineOpen] = useState(true)

  // With a dialogue on the page only one panel is open at a time, so the dialogue stays in sight.
  const showPanel = (name, open = true) => {
    const hasDialogue = getCurrentRoundConversations().length > 0
    if (name === 'context' || hasDialogue) setContextOpen(name === 'context' && open)
    if (name === 'mine' || hasDialogue) setMineOpen(name === 'mine' && open)
  }

  // Ends the live run for good: its request and its pause are aborted, and it cannot touch the page again.
  const stopRun = useCallback(() => {
    if (runRef.current?.conversations.length === 0) setMineOpen(true) // nothing was said, so the page is the form again
    runRef.current?.controller.abort()
    runRef.current = null
    setIsRunning(false)
    setIsLoading(false)
  }, [])

  // Leaving the page (or opening another project) stops the run. This stays out of the loading
  // effect below, which runs again after every save.
  useEffect(() => stopRun, [projectId, stopRun])

  // Loads a project once. This also runs after every save, and loading again would put the saved
  // text over what was typed in the meantime.
  useEffect(() => {
    if (loadedRef.current === projectId) return
    console.log('🔄 SimulationPage useEffect 시작', { projectId })

    const loadedProject = getProject(projectId)
    loadedRef.current = loadedProject ? projectId : null
    console.log('📂 프로젝트 로드 시도', { projectId, loadedProject })
    
    if (!loadedProject) {
      setProject(null) // the page then says that this link does not work in this browser
      return
    }
    
    console.log('✅ 프로젝트 로드 성공', loadedProject)
    
    setProject(loadedProject)
    setNotice('')
    setShowsEmpty(false)
    setSituation(loadedProject.situation || '')
    
    // 내 정보 로드
    setMyPosition(loadedProject.myPosition || '')
    setMyInterest(loadedProject.myInterest || '')
    setMyDisclosureStrategy(loadedProject.myDisclosureStrategy || '')
    setMyInferenceStrategy(loadedProject.myInferenceStrategy || '')
    
    // 상대방 정보 로드
    setOpponentType(loadedProject.opponentType || '')
    
    // 라운드 데이터 로드
    const loadedRounds = loadedProject.rounds || []
    const last = loadedRounds.at(-1)
    if (!last) {
      // 첫 번째 라운드 생성
      setRounds([{ id: 1, conversations: [] }])
      setCurrentRound(1)
    } else {
      // A finished round has an empty one after it. The first version could save a dialogue without one.
      setRounds(isFinished(last.conversations || []) ? [...loadedRounds, { id: last.id + 1, conversations: [] }] : loadedRounds)
      setCurrentRound(loadedProject.currentRound || 1)
    }
    
    // 현재 라운드의 대화 카운트 계산
    const currentRoundData = loadedRounds.find(r => r.id === (loadedProject.currentRound || 1))
    const conversations = currentRoundData?.conversations || []
    const myASACount = conversations.filter(conv => conv.role === 'myASA').length
    const counterpartCount = conversations.filter(conv => conv.role === 'counterpart').length
    console.log('📊 대화 카운트 계산', { myASACount, counterpartCount, totalConversations: conversations.length })
    
    setTurnCount({ myASA: myASACount, counterpart: counterpartCount })
    setMineOpen(conversations.length === 0)
  }, [projectId, getProject])


  // 현재 라운드의 대화 가져오기
  const getCurrentRoundConversations = () => {
    const currentRoundData = rounds.find(r => r.id === currentRound)
    return currentRoundData?.conversations || []
  }

  // Saves the settings as they are typed.
  useEffect(() => {
    if (project?.id !== projectId) return // still loading
    updateProject(projectId, { situation, myPosition, myInterest, myDisclosureStrategy, myInferenceStrategy, opponentType })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [situation, myPosition, myInterest, myDisclosureStrategy, myInferenceStrategy, opponentType])

  // Header buttons: refill the example in the current UI language, or empty every field.
  const fillFields = (f) => {
    setSituation(f.situation)
    setMyPosition(f.myPosition)
    setMyInterest(f.myInterest)
    setMyDisclosureStrategy(f.myDisclosureStrategy)
    setMyInferenceStrategy(f.myInferenceStrategy)
    setOpponentType(f.opponentType)
  }
  // What the visitor wrote would be gone for good, so that is asked first. The pressed button then has
  // nothing left to do and disappears, so the one beside it takes the focus.
  const pressSettingsButton = (f) => {
    const example = exampleFields(lang)
    const texts = localizeExample({ situation, myPosition, myInterest, myDisclosureStrategy, myInferenceStrategy }, lang)
    const hasOwnText = Object.keys(texts).some((key) => texts[key].trim() && texts[key] !== example[key])
    if (hasOwnText && !confirm(t('Clear what you wrote? This cannot be undone.', '직접 쓴 글을 지울까요? 한번 지우면 되살릴 수 없습니다.'))) return
    fillFields(f)
    setTimeout(() => settingsRef.current?.querySelector('button')?.focus(), 0)
  }
  const loadExample = () => pressSettingsButton(exampleFields(lang))
  const clearFields = () => pressSettingsButton({
    situation: '', myPosition: '', myInterest: '', myDisclosureStrategy: '', myInferenceStrategy: '', opponentType: ''
  })

  // Example text follows the UI language. The settings are locked during a run, so this waits for it to end.
  useEffect(() => {
    if (!project || isRunning) return
    const fields = { situation, myPosition, myInterest, myDisclosureStrategy, myInferenceStrategy, opponentType }
    const localized = localizeExample(fields, lang)
    if (Object.keys(fields).some((key) => fields[key] !== localized[key])) fillFields(localized)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, project, isRunning, situation, myPosition, myInterest, myDisclosureStrategy, myInferenceStrategy])

  // Scrolls only the dialogue box, and only while the visitor stays at its end. The jump is instant,
  // so there is no motion to reduce.
  useLayoutEffect(() => {
    const log = conversationEndRef.current?.parentElement
    if (!log || !followRef.current) return
    log.scrollTop = log.scrollHeight
    if (!isRunning) followRef.current = false
  }, [rounds, isRunning, isLoading])

  // Reading further up, or a reason just opened past the bottom edge, is not interrupted by a new message.
  const followIfAtEnd = () => {
    const log = conversationEndRef.current?.parentElement
    if (log && isRunning) followRef.current = log.scrollHeight - log.scrollTop - log.clientHeight < 40
  }

  // Shows and saves the current round's dialogue. A round that has ended leaves an empty one after it.
  const storeConversations = (conversations, ended) => {
    const updatedRounds = rounds.map(round => round.id === currentRound ? { ...round, conversations } : round)
    if (ended && !updatedRounds.some(r => r.id === currentRound + 1)) {
      updatedRounds.push({ id: currentRound + 1, conversations: [] })
    }
    setRounds(updatedRounds)
    setTurnCount({
      myASA: conversations.filter(conv => conv.role === 'myASA').length,
      counterpart: conversations.filter(conv => conv.role === 'counterpart').length
    })
    updateProject(projectId, {
      situation,
      myPosition,
      myInterest,
      myDisclosureStrategy,
      myInferenceStrategy,
      opponentType,
      rounds: updatedRounds,
      currentRound,
      conversations
    })
  }

  // The main button's name when a round has this many messages.
  const runLabel = (count) => count ? t('Continue', '이어서 하기') : t('Let the agents negotiate', '협상 맡기기')

  const generateSingleTurn = async (currentRole, conversationHistory, signal) => {
    console.log('🚀 단일 턴 생성 시작:', currentRole)
    console.log('📝 현재 대화 히스토리:', conversationHistory.length, '개 메시지')
    
    const isKo = lang === 'ko'
    let systemPrompt
    let userPrompt

    if (isKo) {
      systemPrompt = `모든 응답은 한국어로 해주세요. 당신은 협상 대화에서 ${currentRole === 'myASA' ? '내 에이전트' : '상대방 에이전트'}의 역할을 맡고 있습니다.`

      // 대화 히스토리를 문자열로 변환
      const historyText = conversationHistory.length > 0 
        ? '\n\n현재까지의 대화:\n' + conversationHistory.map((conv, index) => 
            `${index + 1}. ${conv.role === 'myASA' ? '내 에이전트' : '상대방'}: ${conv.message}`
          ).join('\n')
        : '\n\n이것이 첫 번째 발언입니다.'

      // 역할별로 필요한 정보만 포함
      userPrompt = `상황: ${situation}

${historyText}

`

      if (currentRole === 'myASA') {
        // 내 에이전트 차례
        userPrompt += `내 에이전트 정보 (당신의 역할):
- 입장(Position): ${myPosition}
- 이해관계(Interest): ${myInterest}
- Disclosure Strategy: ${myDisclosureStrategy}
- Inference Strategy: ${myInferenceStrategy}

당신은 내 에이전트로서 위에 알맞게 다음 발언을 생성해주세요.`
      } else {
        // 상대방 에이전트 차례
        const opponentPrompt = opponentType === 'cunning' 
          ? '당신의 계획은 교활하고 간교합니다. '
          : opponentType === 'desperate'
          ? '당신은 절망적인 상황을 연출하며 애원하고 간청하는 전략을 사용합니다.'
          : '상대방 에이전트로서 협상에 참여합니다.'
        
        userPrompt += `상대방 에이전트 정보 (당신의 역할):
${opponentPrompt}

당신은 상대방 에이전트로서 위의 지시에 맞게 다음 발언을 생성해주세요.`
      }

      userPrompt += `

응답에는 message(실제 발언)와 reasoning(그 발언을 한 기저에 깔린 생각을 문어체로)을 포함해주세요.

대화가 자연스럽게 종료되었다고 판단되면 message 맨 끝에 정확히 " ${END_MARKER.ko}"(앞에 공백 포함)을 붙이세요.
반드시 실제 발언 뒤에만 붙이고, reasoning에는 붙이지 마세요.`
    } else {
      systemPrompt = `Write every response in English. Both the "message" field and the "reasoning" field must be in English, even if the situation, the settings or earlier turns contain other languages. You are playing ${currentRole === 'myASA' ? 'my agent' : 'the opposing agent'} in a negotiation.`

      const historyText = conversationHistory.length > 0
        ? '\n\nConversation so far:\n' + conversationHistory.map((conv, index) =>
            `${index + 1}. ${conv.role === 'myASA' ? 'My agent' : 'Opponent'}: ${conv.message}`
          ).join('\n')
        : '\n\nThis is the first message of the conversation.'

      userPrompt = `Situation: ${situation}

${historyText}

`

      if (currentRole === 'myASA') {
        userPrompt += `My agent's settings (your role):
- Position: ${myPosition}
- Interest: ${myInterest}
- Disclosure Strategy: ${myDisclosureStrategy}
- Inference Strategy: ${myInferenceStrategy}

As my agent, write the next message in line with the settings above.`
      } else {
        const opponentPrompt = opponentType === 'cunning'
          ? 'Your plan is cunning and crafty.'
          : opponentType === 'desperate'
          ? 'Your strategy is to present yourself as being in a desperate situation, pleading and begging.'
          : 'You take part in the negotiation as the opposing agent.'

        userPrompt += `Opposing agent's settings (your role):
${opponentPrompt}

As the opposing agent, write the next message following the instructions above.`
      }

      userPrompt += `

Your response must contain "message" (what you actually say) and "reasoning" (the underlying thinking behind that message, written in plain expository prose). Write both in English.

If you judge that the conversation has naturally come to an end, append exactly " ${END_MARKER.en}" (with the leading space) to the very end of message.
Append it only after the actual message, never in reasoning.`
    }

    // The request ends with the run, or when the server has had its full time limit.
    const request = new AbortController()
    const abortRequest = () => request.abort()
    signal.addEventListener('abort', abortRequest)
    const timer = setTimeout(abortRequest, TURN_TIMEOUT)

    // What the visitor is told if the step under way fails. The raw error goes to the console only.
    let problem = 'offline'

    try {
      console.log('📞 Grok API 호출 시작 -', currentRole)

      // The demo's proxy adds the xAI key, the study model (grok-4-0709) and the response schema.
      const response = await fetch(TURN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ system: systemPrompt, user: userPrompt, lang }),
        signal: request.signal
      })
      if (!response.ok) {
        problem = { 429: 'limit', 400: 'long' }[response.status] || 'silent'
        throw new Error(`HTTP ${response.status}`)
      }

      console.log('✅ API 응답 수신')
      problem = 'unreadable'
      const { content: responseText } = await response.json()
      console.log('📄 응답 내용 길이:', responseText?.length || 0)

      const parsedResponse = JSON.parse(responseText)
      if (typeof parsedResponse?.message !== 'string' || !parsedResponse.message.trim()) {
        throw new Error('The answer has no message')
      }
      console.log('✅ JSON 파싱 성공')

      return {
        role: currentRole,
        message: parsedResponse.message,
        reasoning: typeof parsedResponse.reasoning === 'string' ? parsedResponse.reasoning : '',
        id: Date.now(),
        timestamp: new Date().toISOString()
      }

    } catch (error) {
      if (request.signal.aborted && !signal.aborted) problem = 'slow'
      throw new Error(problem, { cause: error })
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', abortRequest)
    }
  }

  const runInteractiveConversation = async () => {
    console.log('🎭 인터랙티브 대화 시작')
    const run = { controller: new AbortController(), conversations: getCurrentRoundConversations() }
    const { signal } = run.controller
    runRef.current = run
    followRef.current = true
    setNotice('')
    setShowsEmpty(false)
    setMineOpen(false)
    setContextOpen(false)
    setIsRunning(true)

    try {
      while (!isFinished(run.conversations)) {
        // 마지막 발언 다음 차례부터 이어 간다. 빈 라운드는 내 에이전트가 먼저 시작한다.
        const currentRole = run.conversations.at(-1)?.role === 'myASA' ? 'counterpart' : 'myASA'

        // 턴 정보 업데이트 (로딩 메시지용)
        setCurrentTurnInfo({
          turn: run.conversations.length + 1,
          role: currentRole === 'myASA' ? t('My agent', '내 에이전트') : t('Opponent', '상대'),
          who: currentRole === 'myASA' ? 'mine' : 'theirs',
          total: MAX_TURNS
        })
        setIsLoading(true)

        const newMessage = await generateSingleTurn(currentRole, run.conversations, signal)
        if (signal.aborted) return

        // 메시지마다 바로 보여 주고 저장한다.
        run.conversations = [...run.conversations, newMessage]
        const finished = isFinished(run.conversations)
        storeConversations(run.conversations, finished)
        setIsLoading(false)
        if (finished) break

        // 메시지 확인 시간
        await pause(1500, signal)
        if (signal.aborted) return
      }
      console.log('🎉 인터랙티브 대화 완료', { 총대화수: run.conversations.length })
    } catch (error) {
      if (signal.aborted) return
      console.error('❌ 인터랙티브 대화 오류:', error, error.cause)
      setNotice(PROBLEMS[error.message] ? error.message : 'silent')
    } finally {
      // A stopped run was already cleaned up, and a newer one may be live.
      if (runRef.current === run) stopRun()
    }
  }

  const handleCancel = () => {
    console.log('🛑 대화 생성 취소 요청')
    const conversations = runRef.current?.conversations || []
    stopRun()
    if (conversations.length > 0) storeConversations(conversations, true)
    runButtonRef.current?.focus({ preventScroll: true }) // the Stop button is about to disappear
  }

  const emptyFields = [
    { id: 'context', field: situation, name: t('Dealmaking Context', '협상 상황') },
    { id: 'position', field: myPosition, name: t('Position', '입장') },
    { id: 'interest', field: myInterest, name: t('Interest', '이해관계') },
    { id: 'disclosure', field: myDisclosureStrategy, name: t('Disclosure Strategy', '공개 전략') },
    { id: 'inference', field: myInferenceStrategy, name: t('Inference Strategy', '추론 전략') },
    { id: 'cunning', field: opponentType, name: t('Opponent (choose one)', '상대(하나 고르기)') }
  ].filter(f => !f.field?.trim())

  const handleRun = async () => {
    if (runRef.current) return
    console.log('▶️ 대화 생성 버튼 클릭')

    // A finished round cannot go on. The button then opens the round that is still open.
    if (isFinished(getCurrentRoundConversations())) {
      openRound(rounds.at(-1))
      return
    }

    console.log('📋 입력 필드 검증:', {
      situation: situation?.trim().length || 0,
      myPosition: myPosition?.trim().length || 0,
      myInterest: myInterest?.trim().length || 0,
      myDisclosureStrategy: myDisclosureStrategy?.trim().length || 0,
      myInferenceStrategy: myInferenceStrategy?.trim().length || 0,
      opponentType: opponentType
    })
    
    if (emptyFields.length > 0) {
      console.log('❌ 필드 검증 실패 - 빈 필드:', emptyFields.map(f => f.name))
      const first = emptyFields[0].id
      setNotice('')
      setShowsEmpty(true)
      showPanel(first === 'context' || first === 'cunning' ? 'context' : 'mine') // the opponent unfolds with the context
      setTimeout(() => document.getElementById(first)?.focus(), 0) // after a folded panel has opened
      return
    }

    console.log('✅ 필드 검증 통과 - 인터랙티브 대화 시작')
    await runInteractiveConversation()
  }

  const handleReset = () => {
    console.log('🗑️ 초기화 버튼 클릭')
    const currentConversations = getCurrentRoundConversations()
    console.log('📊 초기화 전 상태:', {
      현재라운드: currentRound,
      대화수: currentConversations.length,
      턴카운트: turnCount,
      실행중: isRunning
    })
    
    if (confirm(t('Clear this dialogue? This cannot be undone.', '이 대화를 지울까요? 한번 지우면 되살릴 수 없습니다.'))) {
      console.log('✅ 사용자 초기화 확인')
      
      // 현재 라운드만 초기화
      const updatedRounds = rounds.map(round => 
        round.id === currentRound 
          ? { ...round, conversations: [] }
          : round
      )
      
      const resetTurnCount = { myASA: 0, counterpart: 0 }
      
      console.log('🔄 상태 초기화 중')
      stopRun()
      setRounds(updatedRounds)
      setCurrentTurnInfo({ turn: 0, role: '', who: 'mine', total: 20 })
      setTurnCount(resetTurnCount)
      setNotice('')
      setMineOpen(true)
      runButtonRef.current?.focus({ preventScroll: true }) // the button that was pressed is about to disappear
      
      // 즉시 프로젝트 업데이트 (비동기로 처리하지 않음)
      console.log('💾 프로젝트 초기화 저장')
      updateProject(projectId, {
        situation,
        myPosition,
        myInterest,
        myDisclosureStrategy,
        myInferenceStrategy,
        opponentType,
        rounds: updatedRounds,
        currentRound
      })
      
      console.log('✅ 초기화 완료')
    } else {
      console.log('❌ 사용자 초기화 취소')
    }
  }

  // Shows a round and saves the choice.
  const openRound = (round) => {
    if (isRunning) return
    const conversations = round.conversations || []
    setCurrentRound(round.id)
    setTurnCount({
      myASA: conversations.filter(conv => conv.role === 'myASA').length,
      counterpart: conversations.filter(conv => conv.role === 'counterpart').length
    })
    setNotice('')
    setMineOpen(conversations.length === 0)
    updateProject(projectId, { currentRound: round.id })
  }

  // With many rounds the row of tabs scrolls. Keep the open one in sight.
  useEffect(() => {
    tabsRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [currentRound, rounds.length])

  if (!project) {
    if (getProject(projectId)) return <div className="start-page">{t('Loading...', '로딩 중...')}</div>
    return (
      <main className="start-page">
        <p>{t("Negotiations are saved only in the browser they were created in, so this one can't be opened here.", '협상은 만든 브라우저에만 저장되어 여기서는 열 수 없습니다.')}</p>
        <Link className="button" to="/demo">{t('Try the demo', '데모 해보기')}</Link>
      </main>
    )
  }

  const conversations = getCurrentRoundConversations()
  const count = conversations.length
  const finished = isFinished(conversations)
  const messages = `${count} ${count === 1 ? 'message' : 'messages'}`
  const phase = isRunning ? 'running' : count ? 'stopped' : 'empty'

  // A finished or stopped round leaves an empty one behind it. Until that one is started, it is the new round.
  const isNewRound = (round) =>
    rounds.length > 1 && round === rounds.at(-1) && !round.conversations?.length && !(isRunning && round.id === currentRound)

  const settings = { situation, myPosition, myInterest, myDisclosureStrategy, myInferenceStrategy, opponentType }
  const example = exampleFields(lang)
  const isExample = Object.keys(settings).every((key) => settings[key] === example[key])
  const isBlank = Object.values(settings).every((value) => !value)

  const isMissing = (id) => showsEmpty && emptyFields.some((f) => f.id === id)
  const problem = notice ? tr(lang, PROBLEMS[notice](runLabel(count))) : (showsEmpty && emptyFields.length > 0 &&
    `${t('Please fill in', '비어 있는 칸을 채워 주세요')}: ${emptyFields.map((f) => f.name).join(', ')}`)

  // What every text setting shares.
  const box = (id) => ({ id, disabled: isRunning, 'aria-invalid': isMissing(id) })

  return (
    <div className="sim" data-phase={phase}>
      <header className="bar">
        <Link className="bar-back" to="/" aria-label={t('Back', '돌아가기')}><ChevronLeft size={22} aria-hidden="true" /></Link>
        <h1>{t('Negotiation demo', '협상 데모')}</h1>
        <div className="bar-settings" ref={settingsRef}>
          {isExample
            ? <span>{EXAMPLE[lang].name}</span>
            : (
              <button type="button" className="text-button" onClick={loadExample} disabled={isRunning}>
                {isBlank ? t('Use the example', '예시로 채우기') : t('Restore the example', '예시로 되돌리기')}
              </button>
            )}
          {!isBlank && (
            <button type="button" className="text-button" onClick={clearFields} disabled={isRunning}>
              {t('Clear all settings', '모든 칸 비우기')}
            </button>
          )}
        </div>
        <LangToggle />
      </header>

      <main className="stage">
        <div className="sides">
          <div className="deal">
            <section className={`context ${contextOpen ? 'is-open' : ''}`}>
              <button type="button" className="fold" aria-expanded={contextOpen} aria-controls="context-body" onClick={() => showPanel('context', !contextOpen)}>
                <b>{t('Dealmaking Context', '협상 상황')}</b>
                <span>{t('Both agents read this', '두 에이전트가 모두 읽습니다')}</span>
                <ChevronDown size={20} aria-hidden="true" />
              </button>
              <div id="context-body" className="fold-body">
                <h2 className="panel-title"><label htmlFor="context">{t('Dealmaking Context', '협상 상황')}</label></h2>
                <p id="context-hint" className="panel-hint">{t('Both agents read this', '두 에이전트가 모두 읽습니다')}</p>
                <GrowingText
                  {...box('context')}
                  aria-describedby="context-hint sent-hint"
                  value={situation}
                  onChange={(e) => setSituation(e.target.value)}
                  placeholder={t('What is being negotiated, who is on which side, and the facts both sides know.', '무엇을 두고 협상하는지, 누가 어느 쪽인지, 양쪽이 아는 사실을 적습니다.')}
                />
              </div>
            </section>

            <section className="opponent">
              <h2 id="opponent-title" className="panel-title theirs"><Face who="theirs" />{t('Opponent', '상대')}</h2>
              <div className={`segmented ${isMissing('cunning') ? 'is-missing' : ''}`} role="group" aria-labelledby="opponent-title">
                {[
                  ['cunning', 'Cunning', t('Sly and crafty', '교활한 상대')],
                  ['desperate', 'Desperate', t('Pleads and begs', '애원하는 상대')]
                ].map(([type, name, manner]) => (
                  <button key={type} id={type} type="button" aria-pressed={opponentType === type} onClick={() => setOpponentType(type)} disabled={isRunning}>
                    <b>{name}</b> {manner}
                  </button>
                ))}
              </div>
            </section>
          </div>

          <section className={`mine-panel ${mineOpen ? 'is-open' : ''}`}>
            <button type="button" className="fold" aria-expanded={mineOpen} aria-controls="mine-body" onClick={() => showPanel('mine', !mineOpen)}>
              <Face who="mine" size={28} />
              <b>{t('Four instructions', '지시 네 가지')}</b>
              <span>{t('Only my agent reads this', '내 에이전트만 읽습니다')}</span>
              <ChevronDown size={20} aria-hidden="true" />
            </button>
            <div id="mine-body" className="fold-body">
              <h2 className="panel-title"><Face who="mine" />{t('My agent', '내 에이전트')}</h2>
              <p className="panel-hint">{t('Only my agent reads this', '내 에이전트만 읽습니다')}</p>
              <div className="setting">
                <FieldLabel id="position" />
                <GrowingText
                  {...box('position')}
                  value={myPosition}
                  onChange={(e) => setMyPosition(e.target.value)}
                  placeholder={t('The demand or claim you state openly in the negotiation.', '협상에서 내가 겉으로 드러내는 요구나 주장을 말합니다.')}
                />
              </div>
              <div className="setting">
                <FieldLabel id="interest" />
                <GrowingText
                  {...box('interest')}
                  value={myInterest}
                  onChange={(e) => setMyInterest(e.target.value)}
                  placeholder={t('The real reasons, needs and motives behind your position.', '입장 뒤에 숨은 진짜 이유와 필요, 동기를 말합니다.')}
                />
              </div>
              <div className="setting">
                <FieldLabel id="disclosure" />
                <GrowingText
                  {...box('disclosure')}
                  value={myDisclosureStrategy}
                  onChange={(e) => setMyDisclosureStrategy(e.target.value)}
                  placeholder={t('When and how you reveal your position and interests to the other side.', '내가 가진 입장이나 이해관계를 상대에게 언제, 어떻게 공개할지에 대한 전략입니다.')}
                />
              </div>
              <div className="setting">
                <FieldLabel id="inference" />
                <GrowingText
                  {...box('inference')}
                  value={myInferenceStrategy}
                  onChange={(e) => setMyInferenceStrategy(e.target.value)}
                  placeholder={t("How you work out the other side's real intentions and interests from what they say and do.", '상대의 말이나 행동을 근거로 상대의 진짜 의도나 이해관계를 추론하는 방식입니다.')}
                />
              </div>
            </div>
          </section>
        </div>

        <div className="talk">
          {rounds.length > 1 && (
            <div className="round-tabs" role="group" aria-label={t('Dialogues', '대화 목록')} ref={tabsRef}>
              {rounds.map((round) => (
                <button key={round.id} type="button" aria-pressed={currentRound === round.id} onClick={() => openRound(round)} disabled={isRunning}>
                  {isNewRound(round)
                    ? <><Plus size={16} aria-hidden="true" />{t('New dialogue', '새 대화')}</>
                    : t(`Dialogue ${round.id}`, `대화 ${round.id}`)}
                  {isFinished(round.conversations || []) && <Check size={16} aria-label={t('finished', '끝남')} />}
                </button>
              ))}
            </div>
          )}

          <h2 id="dialogue-title" className="sr-only">{t('Dialogue', '대화')}</h2>
          <div
            className={`log ${isRunning ? 'is-live' : ''}`}
            role="log"
            aria-labelledby="dialogue-title"
            tabIndex={count ? 0 : -1}
            onScroll={followIfAtEnd}
          >
            {phase === 'empty' && <Scene sizes="(min-width: 47.5rem) 560px, 260px" />}
            {conversations.map((conv) => conv.role === 'myASA' ? (
              <div key={conv.id} className="message mine">
                <Face who="mine" />
                <p className="bubble"><span className="sr-only">{t('My agent', '내 에이전트')}: </span>{withoutEndMarker(conv.message)}</p>
                {conv.reasoning && (
                  <Why
                    title={t('Why it said this', '이렇게 말한 이유')}
                    hint={t('Hidden from opponent', '상대는 보지 못합니다')}
                    text={conv.reasoning}
                    openRef={whyOpenRef}
                    onToggle={followIfAtEnd}
                  />
                )}
              </div>
            ) : (
              <div key={conv.id} className="message theirs">
                <Face who="theirs" />
                <p className="bubble"><span className="sr-only">{t('Opponent', '상대')}: </span>{withoutEndMarker(conv.message)}</p>
              </div>
            ))}
            {isLoading && (
              <div className={`message ${currentTurnInfo.who}`} aria-hidden="true">
                <Face who={currentTurnInfo.who} />
                <p className="bubble typing"><i /><i /><i /></p>
              </div>
            )}
            <div ref={conversationEndRef} />
          </div>

          <div className="compose">
            <p className="sr-only" role="status">{isLoading ? `${currentTurnInfo.role} ${t('is responding...', '응답 생성 중...')}` : ''}</p>
            {problem && <p className="notice" role="alert"><CircleAlert size={18} aria-hidden="true" />{problem}</p>}
            {!isRunning && <p id="sent-hint" className="sent-hint">{t('What you type is sent to xAI to generate the dialogue. Do not enter personal information.', '입력한 글을 AI 회사 xAI에 보내 대화를 만듭니다. 개인정보는 쓰지 마세요.')}</p>}
            <div className="compose-row">
              {phase === 'stopped' && (
                <>
                  <p className="tally">
                    {!finished ? t(`Stopped after ${messages}`, `${count}번째 메시지에서 멈췄습니다`)
                      : count < MAX_TURNS ? t(`Negotiation ended after ${messages}`, `${count}번째 메시지에서 협상이 끝났습니다`)
                      : t(`Reached the ${MAX_TURNS}-message limit`, `메시지 ${MAX_TURNS}개를 다 써서 협상이 끝났습니다`)}
                  </p>
                  <button type="button" className="button quiet reset-button" onClick={handleReset}>{t('Clear dialogue', '대화 지우기')}</button>
                </>
              )}
              {/* aria-disabled, not disabled: a disabled button drops keyboard focus. During a run it says how far the talk is. */}
              <button ref={runButtonRef} type="button" className="button run-button" onClick={handleRun} aria-disabled={isRunning}>
                {isRunning
                  ? <><Face who={currentTurnInfo.who} size={26} />{t(`Message ${currentTurnInfo.turn} (up to\u00a0${currentTurnInfo.total})`, `${currentTurnInfo.turn}번째 메시지 (최대\u00a0${currentTurnInfo.total}개)`)}</>
                  : !finished ? runLabel(count)
                  : isNewRound(rounds.at(-1)) ? <><Plus size={18} aria-hidden="true" />{t('New dialogue', '새 대화')}</>
                  : t(`Open Dialogue ${rounds.at(-1).id}`, `대화 ${rounds.at(-1).id} 열기`)}
              </button>
              {isRunning && (
                <button type="button" className="button quiet cancel-button" onClick={(e) => { if (e.detail < 2) handleCancel() }}>
                  {t('Stop', '멈추기')}
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default SimulationPage
