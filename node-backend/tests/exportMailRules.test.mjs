import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  daysBack,
  isAdminUser,
  mailboxesFor,
  mailboxKeyOf,
  mailboxToKeep,
  isAutomaticSender,
  isPaper,
  listedMail,
  mailTextOf,
  papersToSend,
  senderOf,
  conversationOf,
  isSameOffice,
  mailsAsOne,
  uidsToRead,
  listedReply,
  withReplies,
  ownWordsOf,
  repliesToRead,
} from '../src/modules/customs/export-mail/exportMail.rules.js';

test('invoice and packing list files are papers; checklists, logos and inline pictures are not', () => {
  assert.equal(isPaper({ filename: 'ADAREFORD INV 26.12.2026.pdf', size: 454914 }), true);
  assert.equal(isPaper({ filename: '2800008532- International Motors, LLC- Air.xlsm', size: 61300 }), true);
  assert.equal(isPaper({ filename: 'scan of invoice.JPG', size: 800000 }), true);
  assert.equal(isPaper({ filename: 'Export CheckList JobNo 33275 Dt 26-Dec-2026.pdf', size: 207296 }), false);
  assert.equal(isPaper({ filename: 'Export CheckList-EXP6566326-27-26-DEC-2026_08_08_AM.pdf' }), false);
  assert.equal(isPaper({ filename: 'image001.png', size: 90000 }), false);
  assert.equal(isPaper({ filename: 'logo.png', size: 4000 }), false);
  assert.equal(isPaper({ filename: 'photo.png', size: 900000, inline: true }), false);
  assert.equal(isPaper({ filename: 'notes.docx' }), false);
  assert.equal(isPaper(), false);
});

test('the sender is read from the From line, and machines are known', () => {
  assert.deepEqual(senderOf('"Kumar Sanjeev" <KumarSanjeev@Client.com>'), {
    name: 'Kumar Sanjeev',
    address: 'kumarsanjeev@client.com',
  });
  assert.deepEqual(senderOf('ops@client.com'), { name: '', address: 'ops@client.com' });
  assert.equal(isAutomaticSender('noreply@icegate.gov.in'), true);
  assert.equal(isAutomaticSender('no-reply@anything.com'), true);
  assert.equal(isAutomaticSender('ops@client.com'), false);
});

test('a client mail with an invoice is listed with its paper files only', () => {
  const row = listedMail({
    uid: 41,
    from: 'Kumar Sanjeev <ks@client.com>',
    subject: ' INVOICE FOR LENS WORLD ',
    date: 'Sat, 26 Dec 2026 12:56:00 +0530',
    attachments: [
      { filename: 'RX INV.pdf', size: 456713 },
      { filename: 'RX INV.xlsx', size: 30000 },
      { filename: 'image001.png', size: 2000, inline: true },
    ],
  });
  assert.deepEqual(row, {
    uid: 41,
    from: 'Kumar Sanjeev',
    fromAddress: 'ks@client.com',
    subject: 'INVOICE FOR LENS WORLD',
    date: '2026-12-26T07:26:00.000Z',
    files: ['RX INV.pdf', 'RX INV.xlsx'],
    hasChecklist: false,
    conversation: 'INVOICE FOR LENS WORLD',
    isOwnOffice: false,
  });
});

test('ICEGATE mails and mails with only a checklist or no file are not listed', () => {
  assert.equal(
    listedMail({
      uid: 1,
      from: 'noreply@icegate.gov.in',
      subject: 'Final OOC copy',
      attachments: [{ filename: 'BE.pdf', size: 400000 }],
    }),
    null,
  );
  assert.equal(
    listedMail({
      uid: 2,
      from: 'a@b.com',
      subject: 'RE: checklist',
      attachments: [{ filename: 'Export CheckList JobNo 33272.pdf', size: 200000 }],
    }),
    null,
  );
  assert.equal(listedMail({ uid: 3, from: 'a@b.com', subject: 'ok', attachments: [] }), null);
  const withBoth = listedMail({
    uid: 4,
    from: 'a@b.com',
    subject: 'x',
    date: 'nonsense',
    attachments: [
      { filename: 'inv.pdf', size: 9 },
      { filename: 'Checklist.pdf', size: 9 },
    ],
  });
  assert.equal(withBoth.hasChecklist, true);
  assert.equal(withBoth.date, '');
});

test('a mailbox typed in Settings is kept with Gmail defaults and its app password without spaces', () => {
  const { mailbox, problems } = mailboxToKeep({ email: ' Docs3@Office.com ', appPassword: 'abcd efgh ijkl mnop' });
  assert.deepEqual(problems, []);
  assert.deepEqual(mailbox, {
    email: 'docs3@office.com',
    host: 'imap.gmail.com',
    port: 993,
    appPassword: 'abcdefghijklmnop',
  });
});

test('a mailbox without address or password is refused; a saved password may stay', () => {
  assert.deepEqual(mailboxToKeep({ email: 'docs3', appPassword: '' }).problems, [
    'Enter the mail address of the mailbox.',
    'Enter the app password of the mailbox.',
  ]);
  const kept = mailboxToKeep(
    { email: 'a@b.com', appPassword: '', host: 'imap.b.com', port: '143' },
    { hasSavedPassword: true },
  );
  assert.deepEqual(kept.problems, []);
  assert.deepEqual(kept.mailbox, { email: 'a@b.com', host: 'imap.b.com', port: 143 });
  assert.deepEqual(mailboxToKeep({ email: 'a@b.com', appPassword: 'x', port: 'abc' }).problems, [
    'The port must be a number (993 for Gmail).',
  ]);
});

test('a mailbox is named m<id> (Settings) or p<id> (ICEGATE profile)', () => {
  assert.deepEqual(mailboxKeyOf('m3'), { kind: 'settings', id: 3 });
  assert.deepEqual(mailboxKeyOf('p12'), { kind: 'profile', id: 12 });
  assert.equal(mailboxKeyOf('3'), null);
  assert.equal(mailboxKeyOf(undefined), null);
});

test('an admin reads every mailbox; anyone else only the ones given, and none when none was given', () => {
  const all = [
    { id: 'm1', email: 'docs3@office.com' },
    { id: 'm2', email: 'sea@office.com' },
    { id: 'p4', email: 'cha@office.com' },
  ];
  assert.equal(isAdminUser({ role: 'Admin' }), true);
  assert.equal(isAdminUser({ role: 'operator' }), false);
  assert.equal(isAdminUser(undefined), false);
  assert.deepEqual(mailboxesFor({ role: 'admin' }, all, []), all);
  assert.deepEqual(
    mailboxesFor({ role: 'operator' }, all, ['m2', 'p4']).map((mailbox) => mailbox.id),
    ['m2', 'p4'],
  );
  assert.deepEqual(mailboxesFor({ role: 'operator' }, all, []), []);
  assert.deepEqual(mailboxesFor({ role: 'operator' }, all, ['m9']), []);
  assert.deepEqual(mailboxesFor(undefined, all, undefined), []);
});

test('the list goes 2 days back unless asked, never more than 7', () => {
  assert.equal(daysBack(undefined), 2);
  assert.equal(daysBack('5'), 5);
  assert.equal(daysBack('30'), 7);
  assert.equal(daysBack('0'), 2);
});

test('the mail text loses its blank runs and is cut when very long', () => {
  assert.equal(
    mailTextOf('Dear All,\r\n\r\n\r\n\r\nAD code 6680002   \r\nThanks'),
    'Dear All,\n\nAD code 6680002\nThanks',
  );
  assert.equal(mailTextOf('x'.repeat(50000)).length, 20000);
  assert.equal(mailTextOf(null), '');
});

test('at most 24 papers go to the screen, and a file over 20 MB is left out and named', () => {
  const many = Array.from({ length: 26 }, (unused, index) => ({ filename: `inv${index}.pdf`, size: 1000 }));
  const { sent, left } = papersToSend([
    { filename: 'huge.pdf', size: 30 * 1024 * 1024 },
    ...many,
    { filename: 'image001.png', size: 100 },
  ]);
  assert.equal(sent.length, 24);
  assert.deepEqual(left, ['huge.pdf', 'inv24.pdf', 'inv25.pdf']);
});

test('a mail and its replies are one conversation whatever stands in front of the subject', () => {
  const first = conversationOf('UPS Invoices- Bolle Safety UK DT 26-12-2026 ERX/26/DEC/0511');
  assert.equal(conversationOf('Re: UPS Invoices- Bolle  Safety UK DT 26-12-2026 ERX/26/DEC/0511'), first);
  assert.equal(
    conversationOf('RE: [EXTERNAL] FW: ups invoices- bolle safety uk dt 26-12-2026 erx/26/dec/0511 '),
    first,
  );
  assert.notEqual(conversationOf('UPS Invoices- Bolle Safety UK DT 26-12-2026 ERX/26/DEC/0510'), first);
  assert.equal(conversationOf(''), '');
});

test('a mail of our own office is told from a client mail by the mail domain of the mailbox', () => {
  assert.equal(isSameOffice('delcare1@CommittedCargo.com', 'docs3@committedcargo.com'), true);
  assert.equal(isSameOffice('tram@ups.com', 'docs3@committedcargo.com'), false);
  assert.equal(isSameOffice('someone@x.com', ''), false);
  const row = listedMail({
    uid: 1,
    from: 'A <a@committedcargo.com>',
    subject: 'RE: Inv 5',
    attachments: [{ filename: 'inv.pdf' }],
    mailbox: 'docs3@committedcargo.com',
  });
  assert.equal(row.isOwnOffice, true);
  assert.equal(row.conversation, 'INV 5');
});

test('the mails of a conversation become one: oldest first, every file once, each text under its own heading', () => {
  const invoice = { filename: 'Export Invoice 0511.pdf', size: 900 };
  const one = mailsAsOne([
    {
      from: 'Client',
      date: '2026-12-26T09:00:00.000Z',
      text: 'Please find the tax invoice.',
      attachments: [
        { filename: '0511.pdf', size: 400 },
        { filename: 'export invoice 0511.PDF', size: 900 },
      ],
    },
    {
      from: 'Client',
      date: '2026-12-26T07:00:00.000Z',
      text: 'AD code 6680002. Export invoice attached.',
      attachments: [invoice],
    },
  ]);
  assert.deepEqual(
    one.attachments.map((file) => file.filename),
    ['Export Invoice 0511.pdf', '0511.pdf'],
  );
  assert.match(one.text, /^--- MAIL 1 OF 2, from Client, 2026-12-26T07:00 ---\nAD code 6680002/);
  assert.match(one.text, /--- MAIL 2 OF 2[^\n]*\nPlease find the tax invoice\./);
  assert.equal(one.newest.text, 'Please find the tax invoice.');
  // a single mail keeps its text as it is, with no heading
  assert.equal(mailsAsOne([{ text: 'Only this.', attachments: [] }]).text, 'Only this.');
});

test('the mail chosen and at most four more are read, each once and only real numbers', () => {
  assert.deepEqual(uidsToRead('7', '9,7,x,12'), [7, 9, 12]);
  assert.deepEqual(uidsToRead('7', '1,2,3,4,5,6'), [7, 1, 2, 3, 4]);
  assert.deepEqual(uidsToRead('abc', ''), []);
});

test('a mail without papers is a reply of its conversation, shown under the mails that carry the papers', () => {
  const mailbox = 'docs3@committedcargo.com';
  const reply = listedReply({
    uid: 31,
    from: 'Asha <asha@client.com>',
    subject: 'RE: [EXTERNAL] Inv 5',
    date: '2026-12-27T05:00:00Z',
    attachments: [{ filename: 'image001.png', size: 900, inline: true }],
    mailbox,
  });
  assert.deepEqual(reply, {
    uid: 31,
    from: 'Asha',
    fromAddress: 'asha@client.com',
    date: '2026-12-27T05:00:00.000Z',
    conversation: 'INV 5',
    isOwnOffice: false,
  });
  // a machine's mail, a mail with papers (a row itself) and a mail with no subject are not replies
  assert.equal(
    listedReply({ uid: 32, from: 'noreply@icegate.gov.in', subject: 'RE: Inv 5', attachments: [], mailbox }),
    null,
  );
  assert.equal(
    listedReply({
      uid: 33,
      from: 'asha@client.com',
      subject: 'RE: Inv 5',
      attachments: [{ filename: 'inv.pdf', size: 9000 }],
      mailbox,
    }),
    null,
  );
  assert.equal(listedReply({ uid: 34, from: 'asha@client.com', subject: '', attachments: [], mailbox }), null);
  // every listed mail gets the replies of its own conversation, newest first, five at most
  const many = [1, 2, 3, 4, 5, 6, 7].map((day) => ({
    uid: 40 + day,
    from: 'Asha',
    fromAddress: 'asha@client.com',
    date: `2026-12-2${day}T05:00:00.000Z`,
    conversation: 'INV 5',
    isOwnOffice: false,
  }));
  const other = {
    uid: 60,
    from: 'Ravi',
    fromAddress: 'ravi@committedcargo.com',
    date: '2026-12-27T06:00:00.000Z',
    conversation: 'INV 9',
    isOwnOffice: true,
  };
  const rows = withReplies(
    [
      { uid: 1, conversation: 'INV 5' },
      { uid: 2, conversation: 'INV 9' },
      { uid: 3, conversation: 'INV 77' },
      { uid: 4, conversation: '' },
    ],
    [...many, other],
  );
  assert.deepEqual(
    rows[0].replies.map((written) => written.uid),
    [47, 46, 45, 44, 43],
  );
  assert.deepEqual(rows[1].replies, [
    {
      uid: 60,
      from: 'Ravi',
      fromAddress: 'ravi@committedcargo.com',
      date: '2026-12-27T06:00:00.000Z',
      isOwnOffice: true,
    },
  ]);
  assert.deepEqual(rows[2].replies, []);
  assert.deepEqual(rows[3].replies, []);
});

test("of a reply only the writer's own words are taken; a forward is kept whole", () => {
  const gmail =
    'Please use AD code 0510005 now.\n\nRegards\nAsha\n\nOn Sat, 26 Dec 2026 at 10:15, Docs <docs3@committedcargo.com>\nwrote:\n> Checklist attached.\n> AD code 6680002';
  assert.equal(ownWordsOf(gmail, 'Re: Inv 5'), 'Please use AD code 0510005 now.\n\nRegards\nAsha');
  const outlook =
    'Hold this invoice.\n\nFrom: Docs <docs3@committedcargo.com>\nSent: 26 December 2026 10:15\nTo: Asha\nSubject: RE: Inv 5\n\nChecklist attached.';
  assert.equal(ownWordsOf(outlook, 'RE: Inv 5'), 'Hold this invoice.');
  assert.equal(ownWordsOf('Noted.\n-----Original Message-----\nold text', 'RE: x'), 'Noted.');
  assert.equal(ownWordsOf('Ok\n________________________________\nFrom: a\nold', 'RE: x'), 'Ok');
  // a line that only starts like a heading is the writer's own
  assert.equal(
    ownWordsOf('From: tomorrow we ship by sea.\nOn Monday the goods are ready.', 'RE: x'),
    'From: tomorrow we ship by sea.\nOn Monday the goods are ready.',
  );
  // a reply that only quotes says nothing
  assert.equal(ownWordsOf('On Sat, 26 Dec 2026 at 10:15, Docs <d@c.com> wrote:\n> hello', 'RE: x'), '');
  // in a forward the forwarded text is the message
  assert.equal(
    ownWordsOf('FYI\n\nFrom: Asha\nSent: today\n\nAD code 0510005', 'FW: Inv 5'),
    'FYI\n\nFrom: Asha\nSent: today\n\nAD code 0510005',
  );
});

test('replies without papers join the conversation with their own words only, and never their files', () => {
  const papers = {
    from: 'Asha',
    date: '2026-12-26T07:00:00.000Z',
    subject: 'Inv 5',
    text: 'AD code 6680002. Invoice attached.',
    attachments: [{ filename: 'inv5.pdf', size: 900 }],
  };
  const reply = {
    from: 'Asha',
    date: '2026-12-27T05:00:00.000Z',
    subject: 'RE: Inv 5',
    isReply: true,
    text: 'Please use AD code 0510005 now.\n\nOn Sat, 26 Dec 2026 at 12:30, Asha <asha@client.com> wrote:\n> AD code 6680002. Invoice attached.',
    attachments: [{ filename: 'other.pdf', size: 500 }],
  };
  const ours = {
    from: 'Ravi',
    date: '2026-12-26T09:00:00.000Z',
    subject: 'RE: Inv 5',
    isReply: true,
    isOwnOffice: true,
    text: 'Checklist will follow.',
    attachments: [],
  };
  const quoteOnly = {
    from: 'Asha',
    date: '2026-12-27T06:00:00.000Z',
    subject: 'RE: Inv 5',
    isReply: true,
    text: '> AD code 6680002',
    attachments: [],
  };
  const one = mailsAsOne([reply, papers, ours, quoteOnly]);
  assert.deepEqual(
    one.attachments.map((file) => file.filename),
    ['inv5.pdf'],
  );
  assert.equal(
    one.text,
    [
      '--- MAIL 1 OF 3, from Asha, 2026-12-26T07:00 ---\nAD code 6680002. Invoice attached.',
      '--- MAIL 2 OF 3, from Ravi, 2026-12-26T09:00, a reply without files, written by OUR OWN OFFICE ---\nChecklist will follow.',
      '--- MAIL 3 OF 3, from Asha, 2026-12-27T05:00, a reply without files ---\nPlease use AD code 0510005 now.',
    ].join('\n\n'),
  );
  // the screen names the mail with the papers, and knows how many replies were taken
  assert.equal(one.newest.subject, 'Inv 5');
  assert.equal(one.replies, 2);
  // a reply that says nothing leaves the mail as a single mail, with no heading
  assert.equal(mailsAsOne([papers, quoteOnly]).text, 'AD code 6680002. Invoice attached.');
  // ten mails together still fit in what the AI reads of a mail, and the newest is whole
  const long = (index) => ({
    from: 'Asha',
    date: `2026-12-2${index}T07:00:00.000Z`,
    subject: 'Inv 5',
    text: `${'word '.repeat(2000)}END${index}`,
    attachments: [],
  });
  const ten = mailsAsOne([0, 1, 2, 3, 4, 5, 6, 7, 8].map(long).concat({ ...reply, date: '2026-12-29T09:00:00.000Z' }));
  assert.ok(ten.text.length <= 20000);
  assert.match(ten.text, /Please use AD code 0510005 now\.$/);
});

test('the replies read with the mails: five at most, each once, none that is read as a mail already', () => {
  assert.deepEqual(repliesToRead('9,7,x,12,9', [7]), [9, 12]);
  assert.deepEqual(repliesToRead('1,2,3,4,5,6,7', [70]), [1, 2, 3, 4, 5]);
  assert.deepEqual(repliesToRead('', [7]), []);
  assert.deepEqual(repliesToRead(undefined, [7]), []);
});
