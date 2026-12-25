import { Fragment, useMemo, useState, type JSX } from 'react';

import { Link, useOutletContext } from 'react-router';

import { add, isAfter } from 'date-fns';

import * as stylex from '@stylexjs/stylex';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingFn,
  type SortingState,
} from '@tanstack/react-table';

import { setDiscCourse } from '~/features/discs/courseChange/setDiscCourse';
import { deleteDisc } from '~/features/discs/deletion/deleteDisc';
import { markForDisposal } from '~/features/discs/disposal/markForDisposal';
import { markForRetrieval } from '~/features/discs/retrieval/markForRetrieval';
import RetrievalMethodForm from '~/features/discs/retrieval/RetrievalMethodForm';
import { retrievalErrandMethod, type StoredErrand } from '~/features/discs/retrieval/retrievalErrand';
import { markAsReturned } from '~/features/discs/return/markAsReturned';
import { disposalMethodOptions, returnMethodOptions, type DisposalMethodValue } from '~/discMethods';
import { editDiscPath } from '~/features/discs/edit/returnTo';
import CourseForm from '~/features/discs/list/CourseForm';
import DateAndMethodForm from '~/features/discs/list/DateAndMethodForm';
import OverdueMarker from '~/features/discs/list/OverdueMarker';
import { hasPhoneNumber, newestDiscIdsWithPhoneNumber } from '~/features/discs/list/newestDiscs';
import SelectedDiscsActions, { type SelectedDisc } from '~/features/discs/list/SelectedDiscsActions';
import {
  ArrowDownwardIcon,
  ArrowUpwardIcon,
  CheckCircleIcon,
  DeleteIcon,
  EditIcon,
  InfoIcon,
  InventoryIcon,
  PlaceIcon,
  SellIcon,
  TextsmsIcon,
} from '~/ui/icons';
import Button from '~/ui/Button';
import Checkbox from '~/ui/Checkbox';
import { dark, font, icon, space } from '~/styles/tokens.stylex';

import type { DiscDTO } from '~/types';
import { formatPhoneNumber } from '~/phoneNumber';

type DiscTableProps = {
  discs: DiscDTO[];
  /** Called after a disc has been deleted or marked returned, to reload the list. */
  onChanged?: () => void;
  /**
   * The discs already waiting to be fetched, keyed by external id, with what
   * their owners asked for. Null for a visitor who is not signed in, which is
   * what leaves the row action out.
   */
  pendingRetrievals?: Record<string, StoredErrand> | null;
  /**
   * The courses this club collects from; empty for a club that records none.
   * Drives both the Rata column and the admin tool that sets it, so the two
   * cannot disagree about whether this club files discs under a course.
   */
  courses?: string[];
  /**
   * The day the most recently added disc in the whole list was added, before
   * any filter — what "Valitse uusimmat" calls newest. Null when no disc has a
   * usable date.
   */
  newestDay?: string | null;
};

interface Row {
  id: number;
  discName: string;
  discColour: string;
  owner: string;
  ownerPhoneNumber: string;
  course: string;
  addedAt: string;
  internalDiscId: number | null;
  /** Only present for a signed-in visitor; the admin actions are keyed on it. */
  externalId?: string;
  /** Club-internal notes. The loader only sends these to a signed-in visitor. */
  additionalInfo?: string;
  /**
   * What the disc is waiting to be fetched for, or null when it is not on the
   * retrieval list at all.
   */
  retrieval: StoredErrand | null;
}

type OutletContext = {
  session: { user?: { id?: string } } | null;
};

type Comparator = (a: Row, b: Row) => number;

function getComparator(sortColumn: string): Comparator {
  switch (sortColumn) {
    case 'id': {
      return (a, b) => a.id - b.id;
    }
    case 'discName':
    case 'discColour':
    case 'owner':
    case 'ownerPhoneNumber':
    case 'course': {
      return (a, b) => a[sortColumn].localeCompare(b[sortColumn]);
    }
    case 'addedAt': {
      return (a, b) => new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime();
    }
    default: {
      throw new Error(`unsupported sortColumn: "${sortColumn}"`);
    }
  }
}

// Reuse the existing comparators as a TanStack sortingFn (ascending; TanStack
// negates for descending).
const sortDiscs: SortingFn<Row> = (a, b, columnId) => getComparator(columnId)(a.original, b.original);

function formatDate(dateStr: string | undefined): string {
  if (!dateStr) {
    return '';
  }

  return new Intl.DateTimeFormat('fi-FI').format(new Date(dateStr));
}

const isInDangerOfBeingDonatedOrSold = (dateStr: string): boolean => {
  const date = add(new Date(dateStr), { months: 3 });
  const now = new Date();

  return !isAfter(date, now);
};

/** Columns sized by their content rather than by a resizable width. */
function isTightColumn(columnId: string): boolean {
  return columnId === 'id' || columnId === 'actions' || columnId === 'select';
}

function mapToDataRows(discs: DiscDTO[], pendingRetrievals: Record<string, StoredErrand> | null): Row[] {
  return discs.map((disc, index) => ({
    id: index + 1,
    discName: disc.discName,
    discColour: disc.discColour,
    owner: disc.ownerName ?? '',
    ownerPhoneNumber: disc.ownerPhoneNumber ?? '',
    course: disc.course ?? '',
    addedAt: disc.addedAt ?? '',
    internalDiscId: disc.internalDiscId,
    externalId: disc.externalId,
    additionalInfo: disc.additionalInfo,
    // The open requests come from a query of their own, which the loader runs
    // for a signed-in admin of a club that keeps a list and for nobody else.
    retrieval: disc.externalId ? (pendingRetrievals?.[disc.externalId] ?? null) : null,
  }));
}

/** Which of the two marks is open on a row. */
type MarkKind = 'return' | 'disposal';

/** What the row expanded under a disc is showing: a mark form, or its notes. */
type PanelKind = MarkKind | 'info' | 'course' | 'retrieval';

type OpenPanel = { externalId: string; kind: PanelKind };

/**
 * The club-internal notes on a disc, shown under it rather than in a column of
 * their own: they are free text, and most discs have none.
 */
function AdditionalInfoPanel({ row }: { row: Row }): JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-dark-text-subtle">Lisätiedot – {row.discName}</span>
      <span className="whitespace-pre-wrap">{row.additionalInfo}</span>
    </div>
  );
}

type MarkFormProps = {
  row: Row;
  externalId: string;
  kind: MarkKind;
  onDone: () => void;
  onCancel: () => void;
};

/**
 * The inline form behind both admin marks: returned to its owner, or released
 * for sale or donation.
 *
 * Both record a date and an optional method, replacing the free-text notes that
 * used to be typed into the Google Sheet ("29.8.2026 (Janimatti), postitettu").
 * The wording and the endpoint are all that differ.
 */
function MarkForm({ row, externalId, kind, onDone, onCancel }: MarkFormProps): JSX.Element {
  if (kind === 'disposal') {
    // The two saves differ only in whether the disc still has to be fetched:
    // "Merkitse" puts it on the retrieval list, the other is for a disc the
    // admin already has in hand, so it is not fetched a second time.
    const release =
      (alreadyInHand: boolean) =>
      async (date: string, method: DisposalMethodValue | null): Promise<string | null> => {
        const result = await markForDisposal({
          externalId,
          canBeSoldOrDonatedDate: date,
          canBeSoldOrDonatedMethod: method,
          alreadyInHand,
        });

        if (result.status === 'error') {
          return result.message;
        }

        onDone();

        return null;
      };

    return (
      <DateAndMethodForm
        title="Merkitse myytäväksi tai lahjoitettavaksi"
        discName={row.discName}
        idPrefix={`disposal-${externalId}`}
        dateLabel="Päivämäärä"
        methodLabel="Tapa"
        options={disposalMethodOptions}
        submitLabel="Merkitse"
        onCancel={onCancel}
        onSubmit={release(false)}
        alternateSubmit={{ label: 'Merkitse, ei noutolistalle', onSubmit: release(true) }}
      />
    );
  }

  return (
    <DateAndMethodForm
      title="Merkitse palautetuksi"
      discName={row.discName}
      idPrefix={`return-${externalId}`}
      dateLabel="Palautuspäivä"
      methodLabel="Palautustapa"
      options={returnMethodOptions}
      submitLabel="Merkitse palautetuksi"
      onCancel={onCancel}
      onSubmit={async (date, method) => {
        const result = await markAsReturned({
          externalId,
          returnedToOwnerDate: date,
          returnMethod: method,
        });

        if (result.status === 'error') {
          return result.message;
        }

        onDone();

        return null;
      }}
    />
  );
}

type DeleteButtonProps = {
  row: Row;
  onDeleted?: () => void;
};

/**
 * Deletes one disc, after a confirmation. Owns its own busy state so the rest
 * of the table does not re-render while one row is being deleted.
 */
function DeleteButton({ row, onDeleted }: DeleteButtonProps): JSX.Element | null {
  const [isDeleting, setIsDeleting] = useState(false);

  const externalId = row.externalId;

  // No external id means the loader did not send one, i.e. nobody is signed in.
  if (!externalId) {
    return null;
  }

  const handleClick = async (): Promise<void> => {
    const owner = row.owner ? ` (${row.owner})` : '';

    if (!window.confirm(`Poistetaanko kiekko ${row.discName}${owner}? Poistoa ei voi peruuttaa.`)) {
      return;
    }

    setIsDeleting(true);

    const result = await deleteDisc(externalId);

    setIsDeleting(false);

    if (result.status === 'error') {
      window.alert(result.message);
      return;
    }

    onDeleted?.();
  };

  return (
    <button
      type="button"
      aria-label={`Poista kiekko ${row.discName}`}
      title="Poista kiekko"
      disabled={isDeleting}
      onClick={handleClick}
      {...stylex.props(styles.rowAction, styles.actionDelete)}
    >
      <DeleteIcon width={18} height={18} />
    </button>
  );
}

export default function DiscTable({
  discs,
  onChanged,
  courses = [],
  pendingRetrievals = null,
  newestDay = null,
}: DiscTableProps): JSX.Element | null {
  const showCourse = courses.length > 0;

  const { session } = useOutletContext<OutletContext>();
  const isLoggedIn = !!session?.user?.id;

  // Which disc has a panel open under it, and what that panel is showing.
  const [openForm, setOpenForm] = useState<OpenPanel | null>(null);

  // Keyed on external id (see getRowId), so a tick survives re-sorting.
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const rows = useMemo(() => mapToDataRows(discs, pendingRetrievals), [discs, pendingRetrievals]);

  /** Opens the given panel on the given disc, or closes it if already open. */
  const toggleForm = (externalId: string, kind: PanelKind): void =>
    setOpenForm((current) =>
      current?.externalId === externalId && current.kind === kind ? null : { externalId, kind },
    );

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      // Ticking rows is an admin affair, and only a signed-in visitor is sent
      // the external ids the selection is keyed on.
      ...(isLoggedIn
        ? [
            {
              id: 'select',
              enableSorting: false,
              enableResizing: false,
              // Clears the selection, and does nothing else. There is
              // deliberately no way to tick every disc: the actions behind a
              // selection cannot be undone, and one click that arms all of
              // them is the mis-click worth designing out. Emptying a
              // selection is safe, so that half stays.
              header: ({ table }) => {
                const selected = table.getRowModel().rows.filter((row) => row.getIsSelected()).length;

                if (selected === 0) {
                  return null;
                }

                return (
                  <Checkbox
                    aria-label="Poista kaikkien kiekkojen valinta"
                    checked
                    onChange={() => table.resetRowSelection()}
                  />
                );
              },
              cell: ({ row }) => (
                <Checkbox
                  aria-label={`Valitse kiekko ${row.original.discName}`}
                  checked={row.getIsSelected()}
                  disabled={!row.getCanSelect()}
                  onChange={row.getToggleSelectedHandler()}
                />
              ),
            } satisfies ColumnDef<Row>,
          ]
        : []),
      { accessorKey: 'id', header: '#', enableResizing: false, sortingFn: sortDiscs },
      { accessorKey: 'discName', header: 'Kiekko', sortingFn: sortDiscs },
      { accessorKey: 'discColour', header: 'Väri', sortingFn: sortDiscs },
      { accessorKey: 'owner', header: 'Omistaja', sortingFn: sortDiscs },
      {
        accessorKey: 'ownerPhoneNumber',
        header: 'Puhelinnumero',
        sortingFn: sortDiscs,
        cell: ({ row }) =>
          row.original.ownerPhoneNumber ? (
            // inline-flex keeps the SMS icon on the same line — Tailwind's
            // preflight sets `svg { display: block }`, which otherwise wraps it.
            <span className="inline-flex items-center gap-2">
              {/* A signed-in admin is sent the whole number and sees it,
                  grouped for reading; the loader only ever sends the last four
                  to anyone else, so the mask stands in for the digits that
                  never arrived — and four digits need no grouping. */}
              {isLoggedIn ? formatPhoneNumber(row.original.ownerPhoneNumber) : `****${row.original.ownerPhoneNumber}`}
              {/* /message/send is keyed on the external id, which every disc
                  has — a web-added disc can be messaged too. Only a signed-in
                  visitor is sent the id at all. */}
              {isLoggedIn && row.original.externalId && (
                <Link to={`/message/send/${row.original.externalId}`} className="inline-flex">
                  <TextsmsIcon width={18} height={18} />
                </Link>
              )}
            </span>
          ) : (
            ''
          ),
      },
      ...(showCourse ? [{ accessorKey: 'course', header: 'Rata', sortingFn: sortDiscs } satisfies ColumnDef<Row>] : []),
      {
        accessorKey: 'addedAt',
        header: 'Lisätty',
        sortingFn: sortDiscs,
        cell: ({ row }) => (
          <div className="flex gap-4 items-center">
            {formatDate(row.original.addedAt)}
            {isInDangerOfBeingDonatedOrSold(row.original.addedAt) && <OverdueMarker />}
          </div>
        ),
      },
      // A column of its own rather than icons in the phone number cell: a disc
      // with no phone number has an empty cell there, and it still has to be
      // deletable and markable as returned.
      ...(isLoggedIn
        ? [
            {
              id: 'actions',
              header: '',
              enableSorting: false,
              enableResizing: false,
              cell: ({ row }) => (
                <span className="inline-flex items-center gap-2">
                  {row.original.externalId && (
                    <>
                      {/* The one action that changes what the disc *is* rather
                          than what became of it: a page of its own, since a
                          typo in a name or a number needs a text field. */}
                      <Link
                        to={editDiscPath(row.original.externalId)}
                        aria-label={`Muokkaa kiekon ${row.original.discName} tietoja`}
                        title="Muokkaa tietoja"
                        {...stylex.props(styles.rowAction, styles.actionNeutral)}
                      >
                        <EditIcon width={18} height={18} />
                      </Link>

                      <button
                        type="button"
                        aria-label={`Merkitse kiekko ${row.original.discName} palautetuksi`}
                        title="Merkitse palautetuksi"
                        aria-expanded={openForm?.externalId === row.original.externalId && openForm.kind === 'return'}
                        onClick={() => toggleForm(row.original.externalId!, 'return')}
                        {...stylex.props(styles.rowAction, styles.actionReturned)}
                      >
                        <CheckCircleIcon width={18} height={18} />
                      </button>

                      <button
                        type="button"
                        aria-label={`Merkitse kiekko ${row.original.discName} myytäväksi tai lahjoitettavaksi`}
                        title="Merkitse myytäväksi tai lahjoitettavaksi"
                        aria-expanded={openForm?.externalId === row.original.externalId && openForm.kind === 'disposal'}
                        onClick={() => toggleForm(row.original.externalId!, 'disposal')}
                        {...stylex.props(styles.rowAction, styles.actionSellable)}
                      >
                        <SellIcon width={18} height={18} />
                      </button>

                      {/* Only for the club that stores its discs somewhere
                          the admin has to travel to. A disc already on the
                          list keeps the action, which is how a change of
                          mind about posting it is recorded. */}
                      {pendingRetrievals !== null && (
                        <button
                          type="button"
                          aria-label={
                            row.original.retrieval !== null
                              ? `Muuta kiekon ${row.original.discName} noutotapaa`
                              : `Lisää kiekko ${row.original.discName} noutolistalle`
                          }
                          title={
                            row.original.retrieval !== null
                              ? 'Kiekko on noutolistalla – muuta noutotapaa'
                              : 'Lisää noutolistalle'
                          }
                          aria-expanded={
                            openForm?.externalId === row.original.externalId && openForm.kind === 'retrieval'
                          }
                          onClick={() => toggleForm(row.original.externalId!, 'retrieval')}
                          {...stylex.props(
                            styles.rowAction,
                            row.original.retrieval !== null ? styles.actionRetrieval : styles.actionNeutral,
                          )}
                        >
                          <InventoryIcon width={18} height={18} />
                        </button>
                      )}

                      {/* Only for a club that files discs under a course.
                          The fix for a disc saved before the course was
                          picked, which used to mean editing the row by hand
                          in the SQL editor. */}
                      {showCourse && (
                        <button
                          type="button"
                          aria-label={`Aseta kiekon ${row.original.discName} rata`}
                          title="Aseta rata"
                          aria-expanded={openForm?.externalId === row.original.externalId && openForm.kind === 'course'}
                          onClick={() => toggleForm(row.original.externalId!, 'course')}
                          {...stylex.props(styles.rowAction, styles.actionCourse)}
                        >
                          <PlaceIcon width={18} height={18} />
                        </button>
                      )}

                      {/* Most discs carry no notes, so this one is often
                          disabled — which is why the icons around it are
                          coloured rather than grey. */}
                      <button
                        type="button"
                        aria-label={`Näytä kiekon ${row.original.discName} lisätiedot`}
                        title={row.original.additionalInfo ? 'Näytä lisätiedot' : 'Kiekolla ei ole lisätietoja'}
                        disabled={!row.original.additionalInfo}
                        aria-expanded={openForm?.externalId === row.original.externalId && openForm.kind === 'info'}
                        onClick={() => toggleForm(row.original.externalId!, 'info')}
                        {...stylex.props(styles.rowAction, styles.actionInfo)}
                      >
                        <InfoIcon width={18} height={18} />
                      </button>
                    </>
                  )}

                  <DeleteButton row={row.original} onDeleted={onChanged} />
                </span>
              ),
            } satisfies ColumnDef<Row>,
          ]
        : []),
    ],
    [isLoggedIn, onChanged, openForm, pendingRetrievals, showCourse],
  );

  const [sorting, setSorting] = useState<SortingState>([{ id: 'addedAt', desc: true }]);

  // TanStack Table returns functions the React Compiler cannot memoize, so it
  // skips this component. Nothing here is passed to a memoized consumer, and
  // the alternative is a table library change.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    // The external id, so a tick follows its disc through a re-sort rather
    // than sticking to a row position. Rows without one cannot be selected.
    getRowId: (row) => row.externalId ?? `row-${row.id}`,
    // An id to address the disc by is all a selection needs. A missing number
    // only rules out the message batch, which leaves those discs out itself —
    // marking a disc returned or deleting it has no use for one.
    //
    // Unlimited on purpose: ticking a disc changes nothing, and the actions
    // that do are capped where they are chosen.
    enableRowSelection: (row) => !!row.original.externalId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    columnResizeMode: 'onChange',
    enableColumnResizing: true,
  });

  // Taken from the rows on screen, in the order they are shown: a batch then
  // works through the discs the way the admin sees them, and the count in the
  // bar can never stand for discs a filter has since hidden.
  const selectedDiscs: SelectedDisc[] = table
    .getRowModel()
    .rows.filter((row) => row.getIsSelected())
    .map((row) => row.original)
    .filter((disc): disc is Row & { externalId: string } => disc.externalId != null)
    .map((disc) => ({ externalId: disc.externalId, hasPhoneNumber: hasPhoneNumber(disc) }));

  // The newest day is the whole list's, but the discs ticked are the ones on
  // screen, as the bar counts them: the list's filters have already been
  // applied to the discs this table is given. A filter that hides the newest
  // day leaves nothing to tick rather than making an older day "newest".
  const newestIds = newestDiscIdsWithPhoneNumber(rows, newestDay);

  const selectNewest = (): void =>
    setRowSelection(Object.fromEntries(newestIds.map((externalId) => [externalId, true])));

  return (
    <>
      {isLoggedIn && (
        <div className="mb-4">
          <Button variant="outlined" disabled={newestIds.length === 0} onClick={selectNewest}>
            Valitse uusimmat
          </Button>
        </div>
      )}

      <SelectedDiscsActions selected={selectedDiscs} onClear={() => table.resetRowSelection()} onChanged={onChanged} />

      <table {...stylex.props(styles.table)}>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const tight = isTightColumn(header.column.id);
                return (
                  <th
                    key={header.id}
                    {...stylex.props(
                      styles.th,
                      header.column.getCanSort() && styles.thSortable,
                      sorted && styles.thSorted,
                      tight && styles.tight,
                    )}
                    style={tight ? undefined : { width: header.getSize() }}
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {sorted && (
                      <span {...stylex.props(styles.sortIcon)}>
                        {sorted === 'asc' ? (
                          <ArrowUpwardIcon width={16} height={16} />
                        ) : (
                          <ArrowDownwardIcon width={16} height={16} />
                        )}
                      </span>
                    )}
                    {header.column.getCanResize() && (
                      // Pointer-only column resize handle, hidden from assistive
                      // tech (resizing isn't keyboard-operated, as with the grid).
                      <div
                        aria-hidden="true"
                        {...stylex.props(styles.resizer)}
                        onMouseDown={header.getResizeHandler()}
                        onTouchStart={header.getResizeHandler()}
                        onClick={(e) => e.stopPropagation()}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row, index) => {
            const externalId = row.original.externalId;
            const open = externalId != null && openForm?.externalId === externalId ? openForm : null;

            return (
              <Fragment key={row.id}>
                <tr {...stylex.props(index % 2 === 1 && styles.rowEven)}>
                  {row.getVisibleCells().map((cell) => {
                    const tight = isTightColumn(cell.column.id);
                    return (
                      <td
                        key={cell.id}
                        {...stylex.props(styles.td, tight && styles.tight)}
                        style={tight ? undefined : { width: cell.column.getSize() }}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>

                {/* A mark form, or a disc's notes, opens as a row of its own
                  under the disc it belongs to, rather than as a modal. */}
                {open && (
                  <tr {...stylex.props(index % 2 === 1 && styles.rowEven)}>
                    <td colSpan={row.getVisibleCells().length} {...stylex.props(styles.td)}>
                      {open.kind === 'info' ? (
                        <AdditionalInfoPanel row={row.original} />
                      ) : open.kind === 'retrieval' ? (
                        <RetrievalMethodForm
                          discName={row.original.discName}
                          idPrefix={`retrieval-${open.externalId}`}
                          isOnList={row.original.retrieval !== null}
                          current={retrievalErrandMethod(row.original.retrieval)}
                          onCancel={() => setOpenForm(null)}
                          onSubmit={async (retrievalMethod) => {
                            const result = await markForRetrieval({ externalId: open.externalId, retrievalMethod });

                            if (result.status === 'error') {
                              return result.message;
                            }

                            setOpenForm(null);
                            onChanged?.();

                            return null;
                          }}
                        />
                      ) : open.kind === 'course' ? (
                        <CourseForm
                          discName={row.original.discName}
                          current={row.original.course || null}
                          courses={courses}
                          idPrefix={`course-${open.externalId}`}
                          onCancel={() => setOpenForm(null)}
                          onSubmit={async (course) => {
                            const result = await setDiscCourse({ externalId: open.externalId, course });

                            if (result.status === 'error') {
                              return result.message;
                            }

                            setOpenForm(null);
                            onChanged?.();

                            return null;
                          }}
                        />
                      ) : (
                        <MarkForm
                          row={row.original}
                          externalId={open.externalId}
                          kind={open.kind}
                          onCancel={() => setOpenForm(null)}
                          onDone={() => {
                            setOpenForm(null);
                            onChanged?.();
                          }}
                        />
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

// Dark table theme matching the previous react-data-grid rendering: a dark base
// with light text, the header slightly darker, and even rows a subtly lighter
// shade — not the harsh white/dark zebra of a light base. The values live in
// the `dark` tokens; the two row dividers below are still literal because a
// translucent white carries no brand identity.
const styles = stylex.create({
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    marginTop: space.md,
    fontSize: font.sizeSm,
    backgroundColor: dark.surface,
    color: dark.bodyText,
  },
  th: {
    position: 'relative',
    boxSizing: 'border-box',
    textAlign: 'left',
    fontWeight: font.weightBold,
    paddingBlock: space.sm,
    paddingInline: space.smd,
    color: dark.headingText,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: 'rgba(255,255,255,0.15)',
    userSelect: 'none',
    backgroundColor: { default: dark.cell, ':hover': dark.cellHover },
  },
  thSortable: { cursor: 'pointer' },
  thSorted: { backgroundColor: dark.cellSorted },
  // Shrink a column to its content width (used for the "#" column).
  tight: { width: '1%', whiteSpace: 'nowrap' },
  td: {
    boxSizing: 'border-box',
    paddingBlock: space.sm,
    paddingInline: space.smd,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  // Even rows a subtle shade lighter than the base, as in the old grid.
  rowEven: { backgroundColor: dark.rowAlt },
  // The row actions. Each hue is part of the label, not decoration: an admin
  // picks the right icon at a glance on a phone.
  rowAction: { display: 'inline-flex' },
  actionDelete: {
    color: { default: icon.delete, ':hover': icon.deleteHover },
    opacity: { default: 1, ':disabled': 0.4 },
  },
  // The neutral grey: the edit link, and the retrieval marker on a disc that is
  // not on the list. It means "no state to report", which is why one style
  // serves both.
  actionNeutral: { color: { default: icon.edit, ':hover': icon.editHover } },
  actionReturned: { color: { default: icon.returned, ':hover': icon.returnedHover } },
  actionSellable: { color: { default: icon.sellable, ':hover': icon.sellableHover } },
  actionRetrieval: { color: { default: icon.retrieval, ':hover': icon.retrievalHover } },
  actionCourse: { color: { default: icon.course, ':hover': icon.courseHover } },
  // `:disabled:hover` is spelled out because StyleX ranks `:hover` above
  // `:disabled`, so the pair alone would let a disabled button light up under
  // the pointer. See specs/15-design-system-tokens.md.
  actionInfo: {
    color: {
      default: icon.info,
      ':hover': icon.infoHover,
      ':disabled': icon.disabled,
      ':disabled:hover': icon.disabled,
    },
    cursor: { default: 'pointer', ':disabled': 'not-allowed' },
  },
  sortIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    verticalAlign: 'middle',
    marginInlineStart: space.xs,
  },
  resizer: {
    position: 'absolute',
    top: 0,
    right: 0,
    height: '100%',
    width: '5px',
    cursor: 'col-resize',
    userSelect: 'none',
    touchAction: 'none',
  },
});
