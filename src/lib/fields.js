// The four instructions only my agent reads. Both pages name and explain them with these words.
export const FIELDS = {
  position: {
    name: { en: 'Position', ko: '입장(Position)' },
    gist: { en: 'What you openly ask for', ko: '겉으로 드러내는 요구' }
  },
  interest: {
    name: { en: 'Interest', ko: '이해관계(Interest)' },
    gist: { en: 'The real reason you ask for it', ko: '그렇게 요구하는 진짜 이유' }
  },
  disclosure: {
    name: { en: 'Disclosure Strategy', ko: '공개 전략(Disclosure Strategy)' },
    gist: { en: 'What it may reveal, and when', ko: '무엇을 언제 밝힐지' }
  },
  inference: {
    name: { en: 'Inference Strategy', ko: '추론 전략(Inference Strategy)' },
    gist: { en: 'How it reads the other side', ko: '상대의 말을 읽는 법' }
  }
}
