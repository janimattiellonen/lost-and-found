import { DisposalMethod, ReturnMethod, type DisposalMethodValue, type ReturnMethodValue } from '~/discMethods';

/**
 * The actions that can be applied to a whole selection of discs at once.
 *
 * Both marks name their method rather than taking one beside them. The method
 * is the whole point of either mark — a released disc that says neither sale
 * nor donation, or a returned one that says neither by post nor in person, is a
 * row nobody can act on — and by the time the admin picks the action the choice
 * is already made, so a second step asking for it would be a step to click
 * past. The single-disc forms still ask, because there either can be left
 * unanswered.
 *
 * Messaging is not one of these: it is a walk through the selection one owner
 * at a time (see the send-batch page), not a single write.
 */
export const batchActions = ['delete', 'returnByMail', 'returnPickedUp', 'sell', 'donate'] as const;

export type BatchAction = (typeof batchActions)[number];

export function isBatchAction(value: unknown): value is BatchAction {
  return typeof value === 'string' && (batchActions as readonly string[]).includes(value);
}

/**
 * What an action writes beyond the date: which pair of columns, and the method
 * that goes in them. Null for a delete, which records nothing.
 *
 * The method is a smallint in the database and nothing in the UI shows the
 * number, so a mapping that had sale and donation the wrong way round — or
 * posted and collected — would be invisible. It is declared once, in the table
 * below beside the action's own wording, and pinned by tests against the
 * labels.
 */
export type BatchMark =
  | { columns: 'return'; method: ReturnMethodValue }
  | { columns: 'disposal'; method: DisposalMethodValue };

export function markFor(action: BatchAction): BatchMark | null {
  return copy[action].mark;
}

/**
 * The most discs one of these actions may write to at once.
 *
 * Small on purpose. They are irreversible from the UI — a delete especially —
 * and the number is what a mis-click can cost: twenty is more than a normal
 * batch and still a set the admin can read down before confirming.
 *
 * The cap is on the action, not on the selection. Ticking discs harms nothing,
 * and the other thing a selection is for — walking through the owners to text
 * them — writes nothing either, so there is no reason for it to inherit a limit
 * that exists to bound a delete.
 *
 * Enforced twice: the dropdown withholds these actions from a larger selection
 * and says why, and the route refuses a longer body regardless, since the list
 * is not the only thing that can post one.
 */
export const MAX_DISCS_PER_WRITE = 20;

/** A count of discs, with the noun in the case Finnish puts it in. */
function discCount(count: number): string {
  return count === 1 ? '1 kiekko' : `${count} kiekkoa`;
}

/** The wording of one action, and what it writes. */
type Copy = {
  label: string;
  asks: (count: number) => string;
  did: (count: number) => string;
  mark: BatchMark | null;
};

type MarkCopyInput = {
  /** What one disc becomes: "1 kiekko myytäväksi". */
  one: string;
  /**
   * What the discs become after any other count, where Finnish wants the plural:
   * "3 kiekkoa myytäviksi". The label uses it too, since it offers the mark for
   * a selection.
   */
  other: string;
  mark: BatchMark;
};

/**
 * The row of a mark. Its three wordings are one sentence — the label offers it,
 * the confirm asks it, the report says it was done — so they are built from the
 * same two words: what the discs become, in the number that agrees with the
 * count.
 */
function markCopy({ one, other, mark }: MarkCopyInput): Copy {
  const becomes = (count: number): string => (count === 1 ? one : other);

  return {
    label: `Merkitse ${other}`,
    asks: (count) => `Merkitäänkö ${discCount(count)} ${becomes(count)}?`,
    did: (count) => `Merkittiin ${becomes(count)} ${discCount(count)}`,
    mark,
  };
}

/**
 * Everything that varies per action: what it is called where it is offered,
 * what it asks before it runs, what it calls what it did afterwards, and what
 * it writes.
 *
 * One row per action rather than a table per field. The three wordings are the
 * same sentence in three tenses and had already drifted apart when they were
 * separate; the mark belongs with them because an action's name and what it
 * writes are the same decision, and a reader checking that "myytäviksi" really
 * records a sale should not have to hold two files open.
 *
 * The labels say nothing about a selection — the dropdown they sit in is beside
 * the count of ticked discs, which is what says what they act on. What the
 * confirmation leaves out is which discs: the selection is on screen right
 * behind the dialog, and naming a dozen of them would be read as noise and
 * clicked past.
 */
const copy: Record<BatchAction, Copy> = {
  returnByMail: markCopy({
    one: 'palautetuksi (postitettu)',
    other: 'palautetuiksi (postitettu)',
    mark: { columns: 'return', method: ReturnMethod.ByMail },
  }),
  returnPickedUp: markCopy({
    one: 'palautetuksi (noudettu)',
    other: 'palautetuiksi (noudettu)',
    mark: { columns: 'return', method: ReturnMethod.PickedUp },
  }),
  sell: markCopy({
    one: 'myytäväksi',
    other: 'myytäviksi',
    mark: { columns: 'disposal', method: DisposalMethod.Sold },
  }),
  donate: markCopy({
    one: 'lahjoitettavaksi',
    other: 'lahjoitettaviksi',
    mark: { columns: 'disposal', method: DisposalMethod.Donated },
  }),
  delete: {
    label: 'Poista',
    asks: (count) => `Poistetaanko ${discCount(count)}? Poistoa ei voi peruuttaa.`,
    did: (count) => `Poistettiin ${discCount(count)}`,
    mark: null,
  },
};

/** The order the dropdown offers the writes in. */
export const batchActionOrder: BatchAction[] = ['returnByMail', 'returnPickedUp', 'sell', 'donate', 'delete'];

export function batchActionLabel(action: BatchAction): string {
  return copy[action].label;
}

/** What the browser asks before the action runs. */
export function confirmBatchAction(action: BatchAction, count: number): string {
  return copy[action].asks(count);
}

/**
 * What the bar reports once the action has gone through.
 *
 * A shortfall is reported rather than passed over: an id that no longer
 * resolves is not an error, but the admin should not be told a dozen discs were
 * handled when ten were.
 */
export function batchActionOutcome(action: BatchAction, affected: number, requested: number): string {
  const done = `${copy[action].did(affected)}.`;

  if (affected < requested) {
    const missed = requested - affected;
    const why =
      missed === 1
        ? 'kiekkoa ei löytynyt tai sitä ei voitu muuttaa'
        : 'kiekkoja ei löytynyt tai niitä ei voitu muuttaa';

    return `${done} ${discCount(missed)} jäi käsittelemättä – ${why}.`;
  }

  return done;
}

/**
 * The same report, when something after the write failed.
 *
 * Both sentences, in that order: what was done first, because it was done and
 * the admin is looking at a list that no longer has those discs in it, then
 * what did not happen. Reporting only the failure would say "nothing happened",
 * which is the one reading that is wrong.
 */
type NoticeInput = {
  action: BatchAction;
  /** How many discs the write reached. */
  affected: number;
  /** How many it was asked to reach. */
  requested: number;
  /** What did not happen afterwards, or null when everything did. */
  warning: string | null;
};

export function batchActionNotice({ action, affected, requested, warning }: NoticeInput): {
  kind: 'done' | 'warning';
  text: string;
} {
  const outcome = batchActionOutcome(action, affected, requested);

  return warning === null ? { kind: 'done', text: outcome } : { kind: 'warning', text: `${outcome} ${warning}` };
}
