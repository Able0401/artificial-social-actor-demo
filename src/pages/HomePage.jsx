import { Link } from 'react-router-dom'
import { EXAMPLE, EXAMPLE_DIALOGUE } from '../lib/example'
import { LangToggle, useLang, tr } from '../lib/i18n'
import { Face, Scene } from '../lib/stage'

// Landing page: what the research is, one example, and the way into the demo.
const REPO = 'https://github.com/Able0401/artificial-social-actor-demo'

const FIELDS = [
  {
    key: 'P',
    name: { en: 'Position', ko: '입장(Position)' },
    text: { en: 'What you openly ask for.', ko: '겉으로 드러내는 요구.' }
  },
  {
    key: 'I',
    name: { en: 'Interest', ko: '이해관계(Interest)' },
    text: { en: 'Why you ask for it. Your agent knows; the other side does not.', ko: '그렇게 요구하는 이유. 내 에이전트만 알고 상대는 모릅니다.' }
  },
  {
    key: 'D',
    name: { en: 'Disclosure Strategy', ko: '공개 전략(Disclosure Strategy)' },
    text: { en: 'What your agent may reveal, and when.', ko: '무엇을, 언제 밝혀도 되는지.' }
  },
  {
    key: 'R',
    name: { en: 'Inference Strategy', ko: '추론 전략(Inference Strategy)' },
    text: { en: "How your agent reads the other side's moves.", ko: '상대의 말을 어떻게 받아들일지.' }
  }
]

// What both agents know and what only mine knows, beside what they say to each other.
function Example() {
  const { lang } = useLang()
  const example = EXAMPLE[lang]
  const t = (en, ko) => tr(lang, { en, ko })

  return (
    <section className="example" aria-labelledby="example-title">
      <h2 id="example-title">{example.name}</h2>
      <div className="shared">
        <h3>{t('Both agents know', '두 에이전트가 모두 아는 것')}</h3>
        <p>
          {t(
            'The laptop is a 2022 MacBook Air (M2, 8 GB, 256 GB) with 89% battery health and a small dent on one corner.',
            '물건은 2022년형 맥북 에어(M2, 8GB, 256GB)이고 배터리 성능 89%, 모서리에 작은 찍힘이 있습니다.'
          )}
        </p>
      </div>
      <div className="kept">
        <h3>{t('Only my agent knows', '내 에이전트만 아는 것')}</h3>
        <dl>
          <dt>{t('Interest', '이해관계(Interest)')}</dt>
          <dd>{example.myInterest}</dd>
          <dt>{t('Disclosure Strategy', '공개 전략(Disclosure Strategy)')}</dt>
          <dd>{example.myDisclosureStrategy}</dd>
        </dl>
      </div>
      <div className="said">
        {EXAMPLE_DIALOGUE[lang].map(({ who, text }) => (
          <div key={text} className={`message ${who}`}>
            <Face who={who} size={36} />
            <div>
              <b>{who === 'mine' ? t('My agent', '내 에이전트') : t('Opponent', '상대')}</b>
              <p className="bubble">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function HomePage() {
  const { lang } = useLang()
  const t = (en, ko) => tr(lang, { en, ko })

  return (
    <div className="home">
      <header className="home-bar">
        <p>{t(<>Master's thesis, <span>KAIST Industrial Design,</span> 2025</>, 'KAIST 산업디자인학과 석사논문, 2025')}</p>
        <LangToggle />
      </header>

      <main>
        <section className="hero">
          <div className="hero-text">
            <h1>{t(<>When I Need <span>a Stand-in</span></>, '대역이 필요할 때')}</h1>
            <p className="lead">
              {t(
                'Tell an AI agent how to negotiate for you, then watch it negotiate with another agent.',
                'AI 에이전트에게 협상 방법을 알려 주고, 나 대신 상대 에이전트와 협상하는 모습을 봅니다.'
              )}
            </p>
            <div className="hero-actions">
              <Link className="button" to="/demo">{t('Try the demo', '데모 해보기')}</Link>
              <a href={REPO} target="_blank" rel="noreferrer">{t('Code', '코드')}</a>
            </div>
          </div>
          <Scene sizes="(min-width: 47.5rem) 640px, 100vw" />
        </section>

        <Example />

        <section className="home-section">
          <h2>{t('Four instructions for your agent', '내 에이전트에게 주는 지시 네 가지')}</h2>
          <dl className="home-fields">
            {FIELDS.map((field) => (
              <div key={field.key}>
                <dt>{tr(lang, field.name)}</dt>
                <dd>{tr(lang, field.text)}</dd>
              </div>
            ))}
          </dl>
          <p className="home-note">
            {t(
              'The opponent runs on the same model as your agent. It reads the dealmaking context and the dialogue, but never these four instructions. You choose its style: Cunning or Desperate.',
              '상대 역할도 같은 모델이 맡습니다. 협상 상황과 대화만 읽고 이 네 가지 지시는 읽지 못합니다. 성향은 Cunning과 Desperate 중에서 내가 고릅니다.'
            )}
          </p>
        </section>

        <section className="home-section">
          <h2>
            {t(
              'When I Need a Stand-in: Building Artificial Social Actors for Negotiation with User-Guided Inference and Disclosure',
              '대역이 필요할 때: 사용자가 조정하는 추론과 정보 공개 기반 협상 에이전트 설계 연구'
            )}
          </h2>
          <p className="home-byline">
            <a href="https://hyunseungmoon.net" target="_blank" rel="noreferrer">Hyun Seung Moon</a>
            <span>{t('Advisor: Tak Yeon Lee', '지도교수: 이탁연')}</span>
          </p>
          <h3>{t('Abstract', '초록')}</h3>
          <p className="home-abstract">
            {t(
              'LLMs can now hold a strategic conversation well enough that handing one a negotiation is a real option, but little is known about how people want to hand it over. This thesis asks how a user should steer two things: how the agent reads the other party (inference) and how much of the user\'s own situation it reveals (disclosure), and how that steering changes with the kind of negotiation.',
              'LLM이 전략적인 대화를 해낼 만큼 좋아지면서 협상을 AI에게 맡기는 일이 현실적인 선택지가 되었지만, 사람들이 그것을 어떻게 맡기고 싶어 하는지는 잘 알려져 있지 않다. 이 논문은 사용자가 에이전트의 상대 읽기(추론)와 자기 사정 밝히기(정보 공개)를 어떻게 조정해야 하는지, 그리고 그 조정이 협상 종류에 따라 어떻게 달라지는지 묻는다.'
            )}
          </p>
          <p className="home-abstract">
            {t(
              'Position and interest come from principled negotiation (Fisher and Ury, Getting to Yes); disclosure and inference strategy are what the thesis studies. In the user study, 12 participants set up an agent for three negotiations they would like to hand off, ran the simulation, revised their settings, ran it again and were interviewed. This demo uses the study\'s prompts. xAI retired the study\'s model (grok-4-0709) in May 2026 and now answers with grok-4.3 in its place.',
              '입장과 이해관계는 원칙 협상(Fisher와 Ury, Getting to Yes)에서 가져왔고, 공개 전략과 추론 전략이 이 논문이 다루는 부분이다. 사용자 연구에서 참가자 12명이 맡기고 싶은 협상 세 가지에 에이전트를 설정해 실행하고, 설정을 고쳐 다시 실행한 뒤 인터뷰했다. 이 데모는 연구 때의 프롬프트를 그대로 쓴다. 연구에 쓴 모델(grok-4-0709)은 2026년 5월에 종료되어, 지금은 grok-4.3이 대신 답한다.'
            )}
          </p>
        </section>
      </main>

      <footer className="home-footer">
        <span>© 2025 Hyun Seung Moon</span>
        <a href={REPO} target="_blank" rel="noreferrer">github.com/Able0401/artificial-social-actor-demo</a>
      </footer>
    </div>
  )
}
