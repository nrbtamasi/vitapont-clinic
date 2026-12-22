import { clinicDateTimeParts } from './time.util';

describe('clinicDateTimeParts (magyar időzóna)', () => {
  it('télen (UTC+1) az UTC szerinti 23:30 már a következő nap 00:30-a', () => {
    expect(clinicDateTimeParts('2026-12-22T23:30:00Z')).toEqual({ date: '2026-12-23', time: '00:30' });
  });

  it('nyáron (UTC+2) az UTC szerinti 22:15 már a következő nap 00:15-e', () => {
    expect(clinicDateTimeParts('2027-07-01T22:15:00Z')).toEqual({ date: '2027-07-02', time: '00:15' });
  });

  it('napközben ugyanarra a napra esik, helyes órával', () => {
    expect(clinicDateTimeParts('2027-01-12T08:00:00Z')).toEqual({ date: '2027-01-12', time: '09:00' });
  });

  it('Date objektumot is elfogad', () => {
    expect(clinicDateTimeParts(new Date('2027-03-28T01:30:00Z'))).toEqual({ date: '2027-03-28', time: '03:30' });
  });
});
