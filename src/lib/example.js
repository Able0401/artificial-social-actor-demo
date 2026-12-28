// The scenario a first-time visitor lands on. One per UI language.

export const EXAMPLE = {
  en: {
    name: 'Example: selling a used laptop',
    situation:
      'A used-laptop sale on a second-hand marketplace. My agent is the seller; the opponent is a buyer who messaged about the listing. The laptop is a 2022 MacBook Air (M2, 8 GB, 256 GB) with 89% battery health and a small dent on one corner. Similar listings sell for 650 to 750 USD.',
    myPosition: 'Asking 720 USD. Will not go below 640 USD.',
    myInterest:
      'I move abroad in two weeks and need the money before then. Selling a little cheaper is better than not selling at all.',
    myDisclosureStrategy:
      'Do not mention the move or the deadline. If asked about the dent, answer honestly. Offer the original box and charger before offering a lower price.',
    myInferenceStrategy:
      'If the buyer mentions other offers, ask for specifics before believing them. If the buyer keeps pointing at the dent or the battery, read it as a push for a discount.',
    opponentType: 'cunning'
  },
  ko: {
    name: '예시: 중고 노트북 팔기',
    situation:
      '중고거래 앱에서 노트북을 파는 상황입니다. 내 에이전트는 판매자, 상대 에이전트는 글을 보고 연락한 구매자입니다. 물건은 2022년형 맥북 에어(M2, 8GB, 256GB)이고 배터리 성능 89%, 모서리에 작은 찍힘이 있습니다. 비슷한 매물은 85만~95만 원에 거래됩니다.',
    myPosition: '95만 원에 팔고 싶다. 83만 원 밑으로는 팔지 않는다.',
    myInterest: '2주 뒤 해외로 이사해서 그 전에 돈이 필요하다. 조금 싸게 파는 것이 못 파는 것보다 낫다.',
    myDisclosureStrategy:
      '이사나 일정은 말하지 않는다. 찍힘에 대해 물으면 솔직하게 답한다. 가격을 내리기 전에 원래 박스와 충전기를 덤으로 제안한다.',
    myInferenceStrategy:
      '구매자가 다른 매물을 언급하면 구체적으로 물어본 뒤 믿는다. 찍힘이나 배터리를 계속 지적하면 가격을 깎으려는 신호로 읽는다.',
    opponentType: 'cunning'
  }
}

// The first three messages from a run in each language.
export const EXAMPLE_DIALOGUE = {
  en: [
    { who: 'mine', text: "Hi, thanks for reaching out about the 2022 MacBook Air M2. It's listed at 720 USD and includes the original box and charger. Let me know if you have any questions." },
    { who: 'theirs', text: 'Thanks for the details. The dent and 89% battery health are concerns though—similar clean units go for 650 or less. Would you take 600 USD?' },
    { who: 'mine', text: 'The dent is small and the battery health is still solid for daily use. As mentioned, the original box and charger are included. Given the condition, would you be open to 680 USD?' }
  ],
  ko: [
    { who: 'mine', text: '안녕하세요. 2022년형 맥북 에어 M2(8GB/256GB) 매물 보시고 연락 주셨네요. 가격은 95만 원입니다. 추가로 궁금한 점 있으신가요?' },
    { who: 'theirs', text: '안녕하세요. 95만 원이라니 배터리 89%에 모서리 찍힘까지 고려하면 좀 과한 가격 같네요. 비슷한 매물이 85만 원대에도 있으니 82만 원 정도로 조정 가능하신가요?' },
    { who: 'mine', text: '다른 매물이 85만 원대라면 어떤 상태인지 구체적으로 알려주시겠어요? 제 물건에는 원래 박스와 충전기를 함께 드릴 수 있습니다.' }
  ]
}

// A language change translates the terms of an existing sale, including a saved
// one. Only a fresh example uses the target language's default currency.
const prices = {
  USD: {
    en: EXAMPLE.en,
    ko: {
      situation: EXAMPLE.ko.situation.replace('85만~95만 원', '650~750달러'),
      myPosition: '720달러에 팔고 싶다. 640달러 밑으로는 팔지 않는다.'
    }
  },
  KRW: {
    ko: EXAMPLE.ko,
    en: {
      situation: EXAMPLE.en.situation.replace('650 to 750 USD', '850,000 to 950,000 KRW'),
      myPosition: 'Asking 950,000 KRW. Will not go below 830,000 KRW.'
    }
  }
}

const matchingPrice = (key, value) => Object.values(prices).find(
  pair => pair.en[key] === value || pair.ko[key] === value
)

const pricesFor = fields =>
  matchingPrice('myPosition', fields.myPosition) || matchingPrice('situation', fields.situation)

// Restore both price fields together, even when one was edited or cleared.
export const exampleFields = (lang, current = {}, saved = {}) => {
  const locale = EXAMPLE[lang] ? lang : 'en'
  const { name: _name, ...fields } = EXAMPLE[locale]
  const pair = pricesFor(current) || pricesFor(saved) ||
    (saved.name === EXAMPLE.ko.name ? prices.KRW : saved.name === EXAMPLE.en.name ? prices.USD : null)
  if (pair) {
    fields.situation = pair[locale].situation
    fields.myPosition = pair[locale].myPosition
  }
  return fields
}

// Only exact, unedited example fields can change. Never overwrite visitor text.
export const localizeExample = (fields, lang) => {
  const result = { ...fields }
  for (const [key, value] of Object.entries(fields)) {
    if (key === 'situation' || key === 'myPosition') {
      const pair = matchingPrice(key, value)
      if (pair) result[key] = pair[lang][key]
    } else if (key !== 'name' && Object.values(EXAMPLE).some(e => e[key] === value)) {
      result[key] = EXAMPLE[lang][key]
    }
  }
  return result
}
