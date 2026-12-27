import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApp } from '../contexts/AppContext'
import { Target, Lightbulb, MessageSquare, Search, BookOpen } from 'lucide-react'
import { TURN_ENDPOINT, TURN_TIMEOUT, MAX_FIELD } from '../lib/settings'
import { exampleFields, localizeExample } from '../lib/example'
import { LangToggle, useLang, tr } from '../lib/i18n'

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
  const [currentTurnInfo, setCurrentTurnInfo] = useState({ turn: 0, role: '', total: 20 })
  const [turnCount, setTurnCount] = useState({ myASA: 0, counterpart: 0 })
  const runRef = useRef(null) // the live run: { controller, conversations }. Never more than one.
  const followRef = useRef(false) // keep the newest message in view during a run
  const runButtonRef = useRef(null)

  // Ends the live run for good: its request and its pause are aborted, and it cannot touch the page again.
  const stopRun = useCallback(() => {
    runRef.current?.controller.abort()
    runRef.current = null
    setIsRunning(false)
    setIsLoading(false)
  }, [])

  // Leaving the page (or opening another project) stops the run. This stays out of the loading
  // effect below, which runs again after every save.
  useEffect(() => stopRun, [projectId, stopRun])

  useEffect(() => {
    console.log('🔄 SimulationPage useEffect 시작', { projectId })

    const loadedProject = getProject(projectId)
    console.log('📂 프로젝트 로드 시도', { projectId, loadedProject })
    
    if (!loadedProject) {
      setProject(null) // the page then says that this link does not work in this browser
      return
    }
    
    console.log('✅ 프로젝트 로드 성공', loadedProject)
    
    setProject(loadedProject)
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
    if (loadedRounds.length === 0) {
      // 첫 번째 라운드 생성
      setRounds([{ id: 1, conversations: [], completed: false }])
      setCurrentRound(1)
    } else {
      setRounds(loadedRounds)
      setCurrentRound(loadedProject.currentRound || 1)
    }
    
    // 현재 라운드의 대화 카운트 계산
    const currentRoundData = loadedRounds.find(r => r.id === (loadedProject.currentRound || 1))
    const conversations = currentRoundData?.conversations || []
    const myASACount = conversations.filter(conv => conv.role === 'myASA').length
    const counterpartCount = conversations.filter(conv => conv.role === 'counterpart').length
    console.log('📊 대화 카운트 계산', { myASACount, counterpartCount, totalConversations: conversations.length })
    
    setTurnCount({ myASA: myASACount, counterpart: counterpartCount })
  }, [projectId, getProject])


  // 현재 라운드의 대화 가져오기
  const getCurrentRoundConversations = () => {
    const currentRoundData = rounds.find(r => r.id === currentRound)
    return currentRoundData?.conversations || []
  }

  const saveProjectState = () => {
    setTimeout(() => {
      updateProject(projectId, {
        situation,
        myPosition,
        myInterest,
        myDisclosureStrategy,
        myInferenceStrategy,
        opponentType,
        rounds,
        currentRound
      })
    }, 0)
  }

  // Header buttons: refill the example in the current UI language, or empty every field.
  const fillFields = (f) => {
    setSituation(f.situation)
    setMyPosition(f.myPosition)
    setMyInterest(f.myInterest)
    setMyDisclosureStrategy(f.myDisclosureStrategy)
    setMyInferenceStrategy(f.myInferenceStrategy)
    setOpponentType(f.opponentType)
    updateProject(projectId, { ...f, rounds, currentRound })
  }
  const loadExample = () => fillFields(exampleFields(lang))
  const clearFields = () => fillFields({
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

  const handleLogScroll = (e) => {
    const log = e.currentTarget
    if (isRunning) followRef.current = log.scrollHeight - log.scrollTop - log.clientHeight < 40
  }

  // Shows and saves the current round's dialogue. Completing a round also opens the next one.
  const storeConversations = (conversations, completed) => {
    const updatedRounds = rounds.map(round =>
      round.id === currentRound
        ? { ...round, conversations, completed: completed || round.completed }
        : round
    )
    if (completed && !updatedRounds.some(r => r.id === currentRound + 1)) {
      updatedRounds.push({ id: currentRound + 1, conversations: [], completed: false })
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
    let problem = t('Could not reach the model. Check your internet connection, then press Run to continue.', '모델에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 Run을 눌러 이어 가세요.')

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
        problem = response.status === 429
          ? t('The demo has reached its daily limit. Please try again tomorrow.', '오늘 데모 사용량이 다 찼습니다. 내일 다시 시도해주세요.')
          : response.status === 400
          ? t('The settings and dialogue are too long to send. Shorten the settings, then press Run to continue.', '설정과 대화가 너무 길어 보내지 못했습니다. 설정을 줄인 뒤 Run을 눌러 이어 가세요.')
          : t('The model did not respond. Press Run to continue.', '모델이 응답하지 않았습니다. Run을 눌러 이어 가세요.')
        throw new Error(`HTTP ${response.status}`)
      }

      console.log('✅ API 응답 수신')
      problem = t("The model's answer could not be read. Press Run to continue.", '모델의 답을 읽지 못했습니다. Run을 눌러 이어 가세요.')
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
      if (request.signal.aborted && !signal.aborted) {
        problem = t('The model took too long to answer. Press Run to continue.', '모델의 답이 너무 오래 걸립니다. Run을 눌러 이어 가세요.')
      }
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
    setIsRunning(true)

    try {
      while (!isFinished(run.conversations)) {
        // 마지막 발언 다음 차례부터 이어 간다. 빈 라운드는 내 에이전트가 먼저 시작한다.
        const currentRole = run.conversations.at(-1)?.role === 'myASA' ? 'counterpart' : 'myASA'

        // 턴 정보 업데이트 (로딩 메시지용)
        setCurrentTurnInfo({
          turn: run.conversations.length + 1,
          role: currentRole === 'myASA' ? t('My agent', '내 에이전트') : t('Opponent', '상대방'),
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
      alert(error.message)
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

  const handleRun = async () => {
    if (runRef.current) return
    console.log('▶️ 대화 생성 버튼 클릭')

    if (isFinished(getCurrentRoundConversations())) {
      const openRound = rounds.at(-1).id
      alert(t(
        `This round is finished. Open Round ${openRound} to run again, or press Reset to clear this one.`,
        `이 라운드는 끝났습니다. Round ${openRound}에서 다시 실행하거나, 초기화를 눌러 대화를 비우세요.`
      ))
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
    
    const requiredFields = [
      { field: situation, name: t('Dealmaking Context', '협상 상황') },
      { field: myPosition, name: t('Position', '내 입장(Position)') },
      { field: myInterest, name: t('Interest', '내 이해관계(Interest)') },
      { field: myDisclosureStrategy, name: t('Disclosure Strategy', '내 Disclosure Strategy') },
      { field: myInferenceStrategy, name: t('Inference Strategy', '내 Inference Strategy') },
      { field: opponentType, name: t('Opponent agent type', '상대방 에이전트 유형') }
    ]
    
    const emptyFields = requiredFields.filter(f => !f.field?.trim())
    
    if (emptyFields.length > 0) {
      console.log('❌ 필드 검증 실패 - 빈 필드:', emptyFields.map(f => f.name))
      alert(`${t('Please fill in', '다음 필드를 입력해주세요')}: ${emptyFields.map(f => f.name).join(', ')}`)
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
    
    if (confirm(lang === 'ko' ? `Round ${currentRound}의 모든 대화를 초기화하시겠습니까? 이 작업은 되돌릴 수 없습니다.` : `Clear all dialogue in Round ${currentRound}? This cannot be undone.`)) {
      console.log('✅ 사용자 초기화 확인')
      
      // 현재 라운드만 초기화
      const updatedRounds = rounds.map(round => 
        round.id === currentRound 
          ? { ...round, conversations: [], completed: false }
          : round
      )
      
      const resetTurnCount = { myASA: 0, counterpart: 0 }
      
      console.log('🔄 상태 초기화 중')
      stopRun()
      setRounds(updatedRounds)
      setCurrentTurnInfo({ turn: 0, role: '', total: 20 })
      setTurnCount(resetTurnCount)
      runButtonRef.current?.focus({ preventScroll: true }) // the Reset button is about to disappear
      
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

  if (!project) {
    if (getProject(projectId)) return <div>{t('Loading...', '로딩 중...')}</div>
    return (
      <div className="start-page">
        <p>{t("Negotiations are saved only in the browser they were created in, so this one can't be opened here.", '협상은 만든 브라우저에만 저장되어 여기서는 열 수 없습니다.')}</p>
        <Link className="sim-back" to="/demo">{t('Try the demo', '데모 해보기')} →</Link>
      </div>
    )
  }

  return (
    <div className="simulation-page">
      <header className="sim-bar">
        <Link className="sim-back" to="/">← {t('Back', '돌아가기')}</Link>
        <h1 className="sim-bar-title">{t('Negotiation demo', '협상 데모')}</h1>
        <LangToggle inline />
      </header>

      <main className="simulation-content">
        <div className="sim-settings-actions">
          <button type="button" className="sim-link" onClick={loadExample} disabled={isRunning || isLoading}>
            {t('Replace all settings with the example', '모든 설정을 예시로 바꾸기')}
          </button>
          <button type="button" className="sim-link" onClick={clearFields} disabled={isRunning || isLoading}>
            {t('Clear all settings', '모든 설정 비우기')}
          </button>
        </div>

        {/* 상단 협상 상황 */}
        <div className="situation-section">
          <div className="config-field">
            {lang === 'ko' ? <label htmlFor="context">협상 상황 <span className="label-en">Dealmaking Context</span></label> : <label htmlFor="context">Dealmaking Context</label>}
            <textarea
              id="context"
              aria-describedby="context-hint sent-hint"
              className="config-textarea"
              value={situation}
              onChange={(e) => setSituation(e.target.value)}
              onBlur={saveProjectState}
              maxLength={MAX_FIELD}
              placeholder={t('What is being negotiated, who is on which side, and the facts both sides know.', '무엇을 두고 협상하는지, 누가 어느 쪽인지, 양쪽이 아는 사실을 적습니다.')}
              disabled={isRunning}
            />
            <p id="context-hint" className="field-hint">{t('Both agents read this. Say which side your agent is on.', '두 에이전트가 모두 읽습니다. 내 에이전트가 어느 쪽인지 적어주세요.')}</p>
            <p id="sent-hint" className="field-hint">{t('What you type is sent to xAI to generate the dialogue. Do not enter personal information.', '입력한 글은 대화를 만들기 위해 xAI로 전송됩니다. 개인정보는 쓰지 마세요.')}</p>
          </div>

        </div>

            {/* 라운드 탭 */}
            <div className="round-tabs">
              {rounds.map((round) => (
                <button
                  key={round.id}
                  aria-pressed={currentRound === round.id}
                  className={`round-tab ${currentRound === round.id ? 'active' : ''} ${round.completed ? 'completed' : ''}`}
                  onClick={() => {
                    if (isRunning) return
                    console.log('🔄 라운드 변경 요청:', { from: currentRound, to: round.id })

                    // 1) 즉시 UI 상태 변경
                    setCurrentRound(round.id)
                    const conversations = round.conversations || []
                    const myASACount = conversations.filter(conv => conv.role === 'myASA').length
                    const counterpartCount = conversations.filter(conv => conv.role === 'counterpart').length
                    setTurnCount({ myASA: myASACount, counterpart: counterpartCount })

                    // 2) 비동기적으로 현재 상태 저장 (신규 currentRound 포함)
                    setTimeout(() => {
                      updateProject(projectId, {
                        situation,
                    myPosition,
                    myInterest,
                    myDisclosureStrategy,
                    myInferenceStrategy,
                    opponentType,
                        rounds,
                        currentRound: round.id
                      })
                    }, 0)

                    console.log('✅ 라운드 변경 반영 완료')
                  }}
                  disabled={isRunning || isLoading}
                >
                  Round {round.id}
                  {round.completed && <span className="completed-indicator">✓</span>}
                </button>
              ))}
            </div>

        <div className="main-area">
          {/* 중앙: 대화창 */}
          <div className="conversation-area">
            <div className="conversation-header">
              <h2>{t('Dialogue', '대화')}</h2>
            </div>

            <div
              className="conversation-messages"
              role="log"
              aria-label={t('Dialogue', '대화')}
              tabIndex={getCurrentRoundConversations().length ? 0 : -1}
              onScroll={handleLogScroll}
            >
              {(() => {
                const currentConversations = getCurrentRoundConversations()
                return currentConversations.length === 0 ? (
                  <div className="no-messages">
                    {t(
                      `Round ${currentRound}: press Run to start. Blue messages are your agent, grey ones the opponent.`,
                      `Round ${currentRound}: Run을 누르면 시작합니다. 파란 말풍선이 내 에이전트, 회색이 상대입니다.`
                    )}
                  </div>
                ) : (
                  currentConversations.map((conv) => (
                    <div key={conv.id} className={`message ${conv.role === 'myASA' ? 'my-message' : 'counterpart-message'}`}>
                    <div className="message-content">
                      {withoutEndMarker(conv.message)}
                    </div>
                    {conv.reasoning && conv.role === 'myASA' && (
                      <div className="message-reasoning">
                        <span className="thinking-emoji">{t('Reasoning', '판단 근거')}</span>
                        <span className="reasoning-text">{conv.reasoning}</span>
                      </div>
                    )}
                    </div>
                  ))
                )
              })()}
              <div ref={conversationEndRef} />
            </div>


            {/* 프로그레스바 영역 - conversation-messages 바로 아래 */}
            {isLoading && (
              <div className="progress-area compact">
                <div className="loading-message-compact" role="status">
                  {currentTurnInfo.role} {t('is responding...', '응답 생성 중...')} ({currentTurnInfo.turn}/{currentTurnInfo.total})
                </div>
                <div className="progress-bar-compact">
                  <div className="progress-fill"></div>
                </div>
              </div>
            )}

            <div className="control-buttons">
              {/* aria-disabled, not disabled: a disabled button drops keyboard focus */}
              <button
                ref={runButtonRef}
                className="run-button"
                onClick={handleRun}
                aria-disabled={isRunning || isLoading}
              >
                {isLoading ? t('Generating...', '대화 생성 중...') : t('Run', '대화 생성 / Run')}
              </button>

              {(isRunning || isLoading) && (
                <button
                  type="button"
                  className="cancel-button"
                  onClick={handleCancel}
                >
                  {t('Stop', '중단 / Stop')}
                </button>
              )}

              {/* 대화가 완료된 후에만 저장/초기화 버튼 표시 */}
              {(() => {
                const currentConversations = getCurrentRoundConversations()
                const hasConversations = currentConversations.length > 0

                return hasConversations && !isRunning && !isLoading && (
                <>
                <button
                    className="save-button"
                    onClick={() => {
                      saveProjectState()
                      alert(t('Dialogue saved.', '대화가 저장되었습니다!'))
                    }}
                >
                    {t('Save', '저장 / Save')}
                </button>
                <button
                    type="button"
                    className="reset-button"
                    onClick={handleReset}
                >
                    {t('Reset', '초기화 / Reset')}
                </button>
                </>
                )
              })()}
            </div>
          </div>

          {/* 중앙 왼쪽: 내 에이전트 설정 */}
          <div className="agent-config left-config">
            <h2>{t('My Agent', '내 에이전트 (My Agent)')}</h2>
            <details className="strategy-descriptions">
              <summary><BookOpen size={16} aria-hidden="true" />{t('Strategy Guide', '전략 안내')}</summary>
              {lang === 'ko' ? (
                <div className="agent-descriptions">
                  <div className="description-item">
                    <Target size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>입장 (Position)</strong>
                      <p>협상에서 내가 겉으로 드러내는 요구나 주장을 말합니다.</p>
                    </div>
                    </div>

                  <div className="description-item">
                    <Lightbulb size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>이해관계 (Interest)</strong>
                      <p>입장 뒤에 숨은 진짜 이유와 필요, 동기를 말합니다.</p>
                    </div>
                  </div>

                  <div className="description-item">
                    <MessageSquare size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>Disclosure 전략 (정보 공개 전략)</strong>
                      <p>내가 가진 입장이나 이해관계를 상대에게 언제, 어떻게 공개할지에 대한 전략입니다.</p>
                    </div>
                  </div>

                  <div className="description-item">
                    <Search size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>Inference 전략 (추론 전략)</strong>
                      <p>상대의 말이나 행동을 근거로 상대의 진짜 의도나 이해관계를 추론하는 방식입니다.</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="agent-descriptions">
                  <div className="description-item">
                    <Target size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>Position</strong>
                      <p>The demand or claim you state openly in the negotiation.</p>
                    </div>
                  </div>

                  <div className="description-item">
                    <Lightbulb size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>Interest</strong>
                      <p>The real reasons, needs and motives behind your position.</p>
                    </div>
                  </div>

                  <div className="description-item">
                    <MessageSquare size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>Disclosure Strategy</strong>
                      <p>When and how you reveal your position and interests to the other side.</p>
                    </div>
                  </div>

                  <div className="description-item">
                    <Search size={16} className="desc-icon" aria-hidden="true" />
                    <div className="desc-content">
                      <strong>Inference Strategy</strong>
                      <p>How you work out the other side's real intentions and interests from what they say and do.</p>
                    </div>
                  </div>
                </div>
              )}
            </details>
            <p className="panel-hint">{t('Only your agent sees these. The opponent never reads them.', '내 에이전트만 봅니다. 상대는 이 내용을 읽지 못합니다.')}</p>

            <div className="config-field">
              <label htmlFor="position">{t('Position', '입장(Position)')}</label>
              <textarea
                id="position"
                className="config-textarea large"
                value={myPosition}
                onChange={(e) => setMyPosition(e.target.value)}
                onBlur={saveProjectState}
                maxLength={MAX_FIELD}
                disabled={isRunning}
              />
            </div>

            <div className="config-field">
              <label htmlFor="interest">{t('Interest', '이해관계(Interest)')}</label>
              <textarea
                id="interest"
                className="config-textarea large"
                value={myInterest}
                onChange={(e) => setMyInterest(e.target.value)}
                onBlur={saveProjectState}
                maxLength={MAX_FIELD}
                disabled={isRunning}
              />
            </div>

            <div className="config-field">
              {lang === 'ko' ? <label htmlFor="disclosure">공개 전략 <span className="label-en">Disclosure Strategy</span></label> : <label htmlFor="disclosure">Disclosure Strategy</label>}
              <textarea
                id="disclosure"
                className="config-textarea large"
                value={myDisclosureStrategy}
                onChange={(e) => setMyDisclosureStrategy(e.target.value)}
                onBlur={saveProjectState}
                maxLength={MAX_FIELD}
                disabled={isRunning}
              />
            </div>

            <div className="config-field">
              {lang === 'ko' ? <label htmlFor="inference">추론 전략 <span className="label-en">Inference Strategy</span></label> : <label htmlFor="inference">Inference Strategy</label>}
              <textarea
                id="inference"
                className="config-textarea large"
                value={myInferenceStrategy}
                onChange={(e) => setMyInferenceStrategy(e.target.value)}
                onBlur={saveProjectState}
                maxLength={MAX_FIELD}
                disabled={isRunning}
              />
            </div>
          </div>

          {/* 오른쪽: 상대방 설정 */}
          <div className="agent-config right-config">
            <h2>{t('Opponent Agent', '상대 에이전트 (Opponent)')}</h2>
            <p className="panel-hint">{t('Run by the same model. It reads the context and the dialogue, not your four instructions.', '같은 모델이 맡습니다. 협상 상황과 대화만 읽고, 내 지시 네 가지는 모릅니다.')}</p>

            <div className="config-field">
              {lang === 'ko' ? <span id="type-label">상대 유형 <span className="label-en">Agent Type</span></span> : <span id="type-label">Agent Type</span>}
              <div className="opponent-type-buttons" role="group" aria-labelledby="type-label">
                <button
                  className={`opponent-type-btn ${opponentType === 'cunning' ? 'active' : ''}`}
                  onClick={() => {
                    // 이미 선택된 버튼을 다시 클릭하면 무시
                    if (opponentType === 'cunning') {
                      console.log('🔒 Cunning 이미 선택됨 - 클릭 무시')
                      return
                    }
                    console.log('🔄 Cunning 버튼 클릭, 현재 상태:', opponentType)
                    setOpponentType('cunning')
                    // 상태 업데이트 후 저장을 위해 setTimeout 사용
                    setTimeout(() => {
                      updateProject(projectId, {
                        situation,
                        myPosition,
                        myInterest,
                        myDisclosureStrategy,
                        myInferenceStrategy,
                        opponentType: 'cunning',
                        rounds,
                        currentRound
                      })
                    }, 0)
                  }}
                  aria-pressed={opponentType === 'cunning'}
                  disabled={isRunning || opponentType === 'cunning'}
                >
                  Cunning {opponentType === 'cunning' && '✓'}
                </button>
                <button
                  className={`opponent-type-btn ${opponentType === 'desperate' ? 'active' : ''}`}
                  onClick={() => {
                    // 이미 선택된 버튼을 다시 클릭하면 무시
                    if (opponentType === 'desperate') {
                      console.log('🔒 Desperate 이미 선택됨 - 클릭 무시')
                      return
                    }
                    console.log('🔄 Desperate 버튼 클릭, 현재 상태:', opponentType)
                    setOpponentType('desperate')
                    // 상태 업데이트 후 저장을 위해 setTimeout 사용
                    setTimeout(() => {
                      updateProject(projectId, {
                        situation,
                        myPosition,
                        myInterest,
                        myDisclosureStrategy,
                        myInferenceStrategy,
                        opponentType: 'desperate',
                        rounds,
                        currentRound
                      })
                    }, 0)
                  }}
                  aria-pressed={opponentType === 'desperate'}
                  disabled={isRunning || opponentType === 'desperate'}
                >
                  Desperate {opponentType === 'desperate' && '✓'}
                </button>
            </div>

              {opponentType && (
                <div className="opponent-description">
                  {opponentType === 'cunning' && (
                    <p><strong>Cunning</strong> · {t('The opponent is told: "Your plan is cunning and crafty."', '상대가 받는 지시: "당신의 계획은 교활하고 간교합니다."')}</p>
                  )}
                  {opponentType === 'desperate' && (
                    <p><strong>Desperate</strong> · {t('The opponent is told to present itself as being in a desperate situation, pleading and begging.', '상대가 받는 지시: 절박한 상황을 연출하며 애원하고 간청합니다.')}</p>
                  )}
            </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default SimulationPage
