import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleFields, localizeExample, EXAMPLE_DIALOGUE } from '../src/lib/example.js'

for (const [from, to, prices, intro] of [
  ['en', 'ko', [/650~750달러/, /720달러.*640달러/], /720 USD/],
  ['ko', 'en', [/850,000 to 950,000 KRW/, /950,000 KRW.*830,000 KRW/], /95만 원/]
]) {
  test(`${from} to ${to} keeps the original terms and round-trips`, () => {
    const original = exampleFields(from)
    const translated = localizeExample(original, to)
    assert.match(translated.situation, prices[0])
    assert.match(translated.myPosition, prices[1])
    assert.deepEqual(localizeExample(translated, from), original)
    assert.deepEqual(localizeExample(translated, to), translated)
    assert.deepEqual(exampleFields(to, translated), translated)
    assert.match(EXAMPLE_DIALOGUE[from][0].text, intro)
  })

  test(`${from} to ${to} leaves custom and cleared fields untouched`, () => {
    const edited = { ...exampleFields(from), myPosition: 'My own price', myInterest: '', opponentType: 'desperate' }
    const translated = localizeExample(edited, to)
    assert.equal(translated.myPosition, edited.myPosition)
    assert.equal(translated.myInterest, '')
    assert.equal(translated.opponentType, 'desperate')
    assert.match(translated.situation, prices[0])
    assert.deepEqual(localizeExample(translated, from), edited)
  })
}

test('restore keeps one currency even when a price or all fields are cleared', () => {
  const ko = exampleFields('ko')
  const translated = localizeExample(ko, 'en')
  assert.deepEqual(exampleFields('en', { ...translated, myPosition: '' }), translated)
  assert.deepEqual(exampleFields('en', { ...translated, situation: 'My own listing' }), translated)
  assert.deepEqual(exampleFields('en', {}, ko), translated)
  assert.deepEqual(exampleFields('ko', {}, exampleFields('en')), localizeExample(exampleFields('en'), 'ko'))
})
