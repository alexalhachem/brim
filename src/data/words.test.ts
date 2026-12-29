import { describe, expect, it } from 'vitest'
import { readWords } from './words'

const TODAY = '2026-12-28' // a Monday
const read = (text: string) => readWords(text, TODAY)

describe('reading what was typed', () => {
  it.each([
    ['Essay Friday 45 min', { title: 'Essay', date: '2027-01-01', minutes: 45 }],
    ['Essay 45m fri', { title: 'Essay', date: '2027-01-01', minutes: 45 }],
    ['Call the bank tomorrow', { title: 'Call the bank', date: '2026-12-29' }],
    ['Pay rent today', { title: 'Pay rent', date: TODAY }],
    ['Report due 8 jan, 1h30', { title: 'Report', date: '2027-01-08', isDeadline: true, minutes: 90 }],
    ['Report by March 3rd', { title: 'Report', date: '2027-03-03', isDeadline: true }],
    ['Gym on wed', { title: 'Gym', date: '2026-12-30', isDeadline: false }],
    ['Dentist next Tuesday', { title: 'Dentist', date: '2027-01-05' }],
    ['Trip monday', { title: 'Trip', date: '2027-01-04' }],
    ['Slides in 3 days 1.5 hours', { title: 'Slides', date: '2026-12-31', minutes: 90 }],
    ['Plan next week', { title: 'Plan', date: '2027-01-04' }],
    ['Problem set 4 every friday 2 h', { title: 'Problem set 4', date: '2027-01-01', weekly: true, minutes: 120 }],
    ['Water the plants every week', { title: 'Water the plants', weekly: true }],
  ])('%s', (text, expected) => expect(read(text)).toEqual(expected))

  it.each([
    'Read about the sun', 'Food for Friday', 'Friday', 'Tomorrow', 'Essay 31 feb', 'Problem set 4', 'Buy a Sunday paper',
    'Read chapter 6', 'Watch Interstellar', 'Mail from May', '45 min', '', 'Essay due', 'Summary of monday', 'Read 1984',
  ])('leaves "%s" alone', (text) => expect(read(text)).toBeUndefined())
})
