// RoDTEP on the Export screen once the scheme is not in force: the row of SW Info and the RoDTEP box follow the rule
// the Shipping Bill builder has (tests/sbIcegateRejects.test.mjs), so the screen shows what the file carries.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dayOf,
  indiaDay,
  listedRitcs,
  noRodtepRowNote,
  rodtepEnded,
  rodtepEndedText,
  rodtepRowNotDue,
  sbDayOf,
  showsRodtepRow,
  withoutUndueRodtepRows,
} from '../../frontend/src/utils/rodtepDue.js';
import { rodtepFlagFor } from '../../frontend/src/utils/exportSchemeParts.js';
import { firstSwInfoRows } from '../../frontend/src/utils/swInfoFirstRows.js';
import { itemsForJob } from '../../frontend/src/utils/exportShipmentRead.js';
import {
  dayOf as serverDayOf,
  indiaDay as serverIndiaDay,
  rodtepFacts,
  rodtepNotDue,
} from '../src/utils/customs/rodtepRows.js';

const ENDED = { today: '2027-01-02', rodtepTill: '2026-12-31' };
const RUNNING = { today: '2026-12-31', rodtepTill: '2026-12-31' };
const SCHEDULE = [{ tariffItem: '33030090' }, { tariffItem: '61091000' }, { tariffItem: '99999999', isActive: false }];
const kinds = (rows) =>
  rows.map(
    (row) => `${row.swInfoField1}/${row.swInfoField2}${row.swInfoField2 === 'RDT' ? `:${row.swInfoField3}` : ''}`,
  );

test('the day a Shipping Bill of the job counts for: today, or the date of the SB it already has', () => {
  assert.equal(sbDayOf({}, '2027-01-02'), '2027-01-02');
  assert.equal(sbDayOf({ sbNo: '1234567', sbDate: '2026-12-30T00:00:00.000Z' }, '2027-01-02'), '2026-12-30');
  assert.equal(sbDayOf({ sbNumber: '1234567', sbDate: '30-12-2026' }, '2027-01-02'), '2026-12-30');
  // a date without an SB number is not a filed SB; an SB number without a date falls back on today
  assert.equal(sbDayOf({ sbDate: '2026-12-30' }, '2027-01-02'), '2027-01-02');
  assert.equal(sbDayOf({ sbNo: '1234567' }, '2027-01-02'), '2027-01-02');
  assert.equal(sbDayOf({}, ''), '');
  assert.deepEqual(['2027-01-02', '02/01/2027', '20270102', 'soon'].map(dayOf), [
    '2027-01-02',
    '2027-01-02',
    '2027-01-02',
    '',
  ]);
});

test('the scheme has ended only from the day after its last day, and never when a day is not known', () => {
  assert.equal(rodtepEnded(ENDED, {}), true);
  assert.equal(rodtepEnded(RUNNING, {}), false);
  assert.equal(rodtepEnded({ today: '2027-01-01', rodtepTill: '2026-12-31' }, {}), true);
  // the date moved on in Settings > Validity Alerts: in force again
  assert.equal(rodtepEnded({ today: '2027-01-02', rodtepTill: '2027-03-31' }, {}), false);
  // an SB filed while the scheme ran is amended under its own date
  assert.equal(rodtepEnded(ENDED, { sbNo: '1234567', sbDate: '2026-12-30' }), false);
  for (const unknown of [
    undefined,
    null,
    {},
    { today: '2027-01-02' },
    { today: '2027-01-02', rodtepTill: '' },
    { rodtepTill: '2026-12-31' },
  ]) {
    assert.equal(rodtepEnded(unknown, {}), false);
  }
});

test('the screen and the Shipping Bill builder give the same answer for the same facts', () => {
  const listed = listedRitcs(SCHEDULE);
  assert.deepEqual([...listed].sort(), ['33030090', '61091000']); // the switched-off line is not in it
  assert.equal(listedRitcs([]), null);
  assert.equal(listedRitcs(undefined), null);
  for (const days of [ENDED, RUNNING]) {
    for (const ritc of ['33030090', '84099990', '8409', '']) {
      for (const known of [listed, null]) {
        const server = rodtepNotDue(rodtepFacts({ day: days.today, validTill: days.rodtepTill, listed: known }), ritc);
        assert.equal(
          rodtepRowNotDue({ ended: rodtepEnded(days, {}), listed: known, ritc }),
          server,
          `${days.today} ${ritc}`,
        );
      }
    }
  }
  assert.equal(indiaDay(Date.UTC(2027, 0, 1, 19, 0)), serverIndiaDay(Date.UTC(2027, 0, 1, 19, 0)));
  assert.equal(indiaDay(Date.UTC(2027, 0, 1, 19, 0)), '2027-01-02'); // half past midnight in India
  assert.equal(dayOf('02-01-2027'), serverDayOf('02-01-2027'));
});

test('a claim keeps its row; "RoDTEP: no" is said only while customs wants it said', () => {
  const listed = listedRitcs(SCHEDULE);
  assert.equal(showsRodtepRow({ claims: false, ended: false, listed, ritc: '33030090' }), true);
  assert.equal(showsRodtepRow({ claims: false, ended: true, listed, ritc: '33030090' }), false);
  assert.equal(showsRodtepRow({ claims: false, ended: false, listed, ritc: '84099990' }), false);
  assert.equal(showsRodtepRow({ claims: true, ended: true, listed, ritc: '84099990' }), true);
  // nothing known (the server has not answered, the schedule is not read, the RITC is not typed yet): as before
  assert.equal(showsRodtepRow({ claims: false, ended: false, listed: null, ritc: '84099990' }), true);
  assert.equal(showsRodtepRow({ claims: false, ended: false, listed, ritc: '8409' }), true);
});

test('the rows of an item lose only the "no" row, in either shape', () => {
  const screen = [
    { swInfoField1: 'CHR', swInfoField2: 'SQC', swInfoField5: '10', swInfoField6: 'KGS' },
    { swInfoField1: 'DTY', swInfoField2: 'RDT', swInfoField3: 'RODTEPN', swInfoField5: '10', swInfoField6: 'KGS' },
  ];
  const claimed = [{ type: 'DTY', qual: 'RDT', code: 'RODTEPY' }];
  const ofFile = [
    { infoType: 'DTY', infoQualifier: 'RDT', infoCode: 'RODTEPN' },
    { infoType: 'ORC', infoQualifier: 'STO', infoCode: '09' },
  ];
  assert.deepEqual(withoutUndueRodtepRows(screen, { ended: true, ritc: '33030090' }), [screen[0]]);
  assert.deepEqual(withoutUndueRodtepRows(claimed, { ended: true, ritc: '33030090' }), claimed);
  assert.deepEqual(withoutUndueRodtepRows(ofFile, { ended: true, ritc: '33030090' }), [ofFile[1]]);
  assert.equal(withoutUndueRodtepRows(screen, { ended: false, listed: null, ritc: '33030090' }), screen);
  assert.deepEqual(withoutUndueRodtepRows(undefined, { ended: true }), []);
});

test('what the window and the toast say', () => {
  assert.match(
    noRodtepRowNote('ENDED', ENDED),
    /^RoDTEP ended on 31-12-2026 \(Settings > Validity Alerts\): an item that does not claim it has no DTY \/ RDT row/,
  );
  assert.match(noRodtepRowNote('NOT_LISTED', ENDED), /not in the RoDTEP schedule/);
  assert.equal(noRodtepRowNote('', ENDED), '');
  assert.equal(rodtepEndedText(ENDED), 'RoDTEP set to N: the scheme ended on 31-12-2026 (Settings > Validity Alerts)');
});

test('the RoDTEP box: N for every tariff line once the scheme has ended, as before while it runs', () => {
  const item = { scheme: '19 - DRAWBACK', ritc: '33030090' };
  assert.equal(rodtepFlagFor(item, {}, SCHEDULE), 'Y');
  assert.equal(rodtepFlagFor(item, {}, SCHEDULE, { ended: false }), 'Y');
  assert.equal(rodtepFlagFor(item, {}, SCHEDULE, { ended: true }), 'N');
  // even with the schedule not read or the RITC not typed yet - nothing is eligible after the last day
  assert.equal(rodtepFlagFor({ scheme: '19', ritc: '' }, {}, [], { ended: true }), 'N');
  // and still nothing to say before a scheme code is there
  assert.equal(rodtepFlagFor({ scheme: '', ritc: '33030090' }, {}, SCHEDULE, { ended: true }), '');
});

test('an item put on the job by AI Read: no claim and no "no" row after the last day', () => {
  const item = { ritc: '33030090', qty: '10', unit: 'KGS', rodtep: 'N' };
  assert.deepEqual(
    kinds(firstSwInfoRows({ item, stateCode: '09', districtCode: '155', tariffUnit: 'KGS', firstId: 1 })),
    ['ORC/STO', 'ORC/DOO', 'ORC/EPT', 'DTY/GCESS', 'CHR/SQC', 'DTY/RDT:RODTEPN'],
  );
  assert.deepEqual(
    kinds(
      firstSwInfoRows({
        item,
        stateCode: '09',
        districtCode: '155',
        tariffUnit: 'KGS',
        firstId: 1,
        rodtep: { ended: true },
      }),
    ),
    ['ORC/STO', 'ORC/DOO', 'ORC/EPT', 'DTY/GCESS', 'CHR/SQC'],
  );
  assert.deepEqual(
    kinds(
      firstSwInfoRows({
        item,
        tariffUnit: 'KGS',
        firstId: 1,
        rodtep: { ended: false, listed: listedRitcs([{ tariffItem: '61091000' }]) },
      }),
    ).slice(-1),
    ['CHR/SQC'],
  );
  // a claim that is there stays a row
  assert.deepEqual(
    kinds(
      firstSwInfoRows({ item: { ...item, rodtep: 'Y' }, tariffUnit: 'KGS', firstId: 1, rodtep: { ended: true } }),
    ).slice(-1),
    ['DTY/RDT:RODTEPY'],
  );

  const shipment = { invoices: [{ items: [{ ritc: '33030090', qty: 10, unit: 'KGS', amount: 100 }] }] };
  const read = [{ ritc: '33030090', qty: '10', unit: 'KGS', rateUnit: 'KGS', totalFc: '100', scheme: '' }];
  const schemes = [{ code: '19', desc: 'DRAWBACK' }];
  const put = (extra) =>
    itemsForJob({
      shipment,
      invoiceIndex: 0,
      items: read,
      schemes,
      rodteps: SCHEDULE,
      job: {},
      schemeForAll: '19',
      ...extra,
    })[0].rodtep;
  assert.equal(put({}), 'Y');
  assert.equal(put({ rodtepEnded: true }), 'N');
});
