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

// The first messages of one real run on the English example, shown on the landing page.
// The Korean version is a translation of that run.
export const EXAMPLE_DIALOGUE = {
  en: [
    { who: 'mine', text: "Hi, thanks for reaching out about the 2022 MacBook Air M2. It's listed at 720 USD and includes the original box and charger. Let me know if you have any questions." },
    { who: 'theirs', text: 'Thanks for the details. The dent and 89% battery health are concerns though—similar clean units go for 650 or less. Would you take 600 USD?' },
    { who: 'mine', text: 'The dent is small and the battery health is still solid for daily use. As mentioned, the original box and charger are included. Given the condition, would you be open to 680 USD?' }
  ],
  ko: [
    { who: 'mine', text: '안녕하세요, 2022년형 맥북 에어 M2 문의 주셔서 감사합니다. 720달러에 올려 두었고 박스와 충전기도 함께 드립니다. 궁금한 점이 있으면 말씀해 주세요.' },
    { who: 'theirs', text: '자세히 알려 주셔서 감사합니다. 그런데 찍힘과 배터리 성능 89%\u2060가 마음에 걸립니다. 비슷한 사양에 더 깨끗한 제품도 650달러 이하에 나옵니다. 600달러에 주실 수 있나요?' },
    { who: 'mine', text: '찍힘은 작고 배터리도 평소 쓰기에는 아직 충분합니다. 말씀드린 대로 박스와 충전기도 함께 드립니다. 이 정도 상태면 680달러는 어떠세요?' }
  ]
}

export const exampleFields = (lang) => {
  const { name: _name, ...fields } = EXAMPLE[lang] || EXAMPLE.en
  return fields
}

// Puts untouched example text into the given language. A field the visitor has edited no longer
// matches either example, so it is returned as it is.
export const localizeExample = (fields, lang) => {
  const example = exampleFields(lang)
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [
    key,
    Object.values(EXAMPLE).some((e) => e[key] === value) ? example[key] : value
  ]))
}
