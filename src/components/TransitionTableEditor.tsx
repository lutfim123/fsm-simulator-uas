import { useEffect, useState } from 'react';
import { EPSILON, makeTransitionKey, parseFSM, serializeFSM } from '../engine/fsmEngine';
import type { FSMDefinition } from '../types/fsm';

interface TransitionTableEditorProps {
  fsm: FSMDefinition | null;
  syncVersion: number;
  onValidFSMChange: (fsm: FSMDefinition, serializedText: string) => void;
}

interface TableDraft {
  states: string[];
  initial: string;
  accepting: string[];
  alphabet: string[];
  cells: Record<string, string>;
}

function createDraftFromFSM(fsm: FSMDefinition | null): TableDraft {
  if (!fsm) {
    return {
      states: ['q0'],
      initial: 'q0',
      accepting: [],
      alphabet: ['a'],
      cells: {}
    };
  }

  const cells: Record<string, string> = {};
  const cols = [...fsm.alphabet, EPSILON];
  for (const st of fsm.states) {
    for (const sym of cols) {
      const key = makeTransitionKey(st, sym);
      const targets = fsm.transitionMap.get(key) || [];
      cells[key] = targets.join(', ');
    }
  }

  return {
    states: [...fsm.states],
    initial: fsm.initial,
    accepting: [...fsm.accepting],
    alphabet: [...fsm.alphabet],
    cells
  };
}

export function TransitionTableEditor({
  fsm,
  syncVersion,
  onValidFSMChange
}: TransitionTableEditorProps) {
  const [draft, setDraft] = useState<TableDraft>(() => createDraftFromFSM(fsm));
  const [newStateName, setNewStateName] = useState('');
  const [newSymbolName, setNewSymbolName] = useState('');
  const [tableError, setTableError] = useState('');

  useEffect(() => {
    if (fsm) {
      setDraft(createDraftFromFSM(fsm));
      setTableError('');
    }
    // Hanya sinkronkan ulang saat definisi berubah dari editor Teks Formal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncVersion]);

  function emitFromDraft(nextDraft: TableDraft) {
    const lines: string[] = [];
    lines.push('#states');
    nextDraft.states.forEach((s) => lines.push(s));
    lines.push('#initial');
    if (nextDraft.initial) lines.push(nextDraft.initial);
    lines.push('#accepting');
    nextDraft.accepting.forEach((a) => lines.push(a));
    lines.push('#alphabet');
    nextDraft.alphabet.forEach((sym) => lines.push(sym));
    lines.push('#transitions');

    const cols = [...nextDraft.alphabet, EPSILON];
    for (const st of nextDraft.states) {
      for (const sym of cols) {
        const rawVal = (nextDraft.cells[makeTransitionKey(st, sym)] || '').trim();
        const cleanTargets = rawVal
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        if (cleanTargets.length > 0) {
          lines.push(`${st}:${sym}>${cleanTargets.join(',')}`);
        }
      }
    }

    const parsed = parseFSM(lines.join('\n'));
    if (!parsed.ok) {
      setTableError(parsed.errors.join(' '));
      return;
    }

    setTableError('');
    onValidFSMChange(parsed.fsm, serializeFSM(parsed.fsm));
  }

  function handleAddState() {
    const name = newStateName.trim();
    if (!name) {
      setTableError('Masukkan nama state terlebih dahulu.');
      return;
    }
    if (/[:>,]/.test(name)) {
      setTableError('Nama state tidak boleh mengandung ":", ">", atau ",".');
      return;
    }
    if (draft.states.includes(name)) {
      setTableError(`State "${name}" sudah ada.`);
      return;
    }

    const nextDraft: TableDraft = {
      ...draft,
      states: [...draft.states, name],
      initial: draft.initial || name
    };
    setNewStateName('');
    setDraft(nextDraft);
    emitFromDraft(nextDraft);
  }

  function handleDeleteState(stateName: string) {
    if (draft.states.length <= 1) {
      setTableError('Minimal harus ada 1 state dalam mesin.');
      return;
    }

    const nextStates = draft.states.filter((s) => s !== stateName);
    const nextAccepting = draft.accepting.filter((s) => s !== stateName);
    const nextInitial = draft.initial === stateName ? nextStates[0] : draft.initial;

    const nextCells: Record<string, string> = {};
    for (const [key, val] of Object.entries(draft.cells)) {
      const [fromState] = key.split('\0');
      if (fromState === stateName) continue;
      const filteredTargets = val
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t && t !== stateName);
      if (filteredTargets.length > 0) {
        nextCells[key] = filteredTargets.join(', ');
      }
    }

    const nextDraft: TableDraft = {
      states: nextStates,
      initial: nextInitial,
      accepting: nextAccepting,
      alphabet: draft.alphabet,
      cells: nextCells
    };
    setDraft(nextDraft);
    emitFromDraft(nextDraft);
  }

  function handleAddSymbol() {
    const sym = newSymbolName.trim();
    if (!sym) {
      setTableError('Masukkan simbol alfabet terlebih dahulu.');
      return;
    }
    if (sym === '$' || sym === EPSILON) {
      setTableError('Simbol epsilon sudah tersedia di kolom "ε", tidak perlu ditambahkan ke alfabet.');
      return;
    }
    if (/[:>,]/.test(sym)) {
      setTableError('Simbol alfabet tidak boleh mengandung ":", ">", atau ",".');
      return;
    }
    if (draft.alphabet.includes(sym)) {
      setTableError(`Simbol "${sym}" sudah ada di alfabet.`);
      return;
    }

    const nextDraft: TableDraft = {
      ...draft,
      alphabet: [...draft.alphabet, sym]
    };
    setNewSymbolName('');
    setDraft(nextDraft);
    emitFromDraft(nextDraft);
  }

  function handleDeleteSymbol(sym: string) {
    if (draft.alphabet.length <= 1) {
      setTableError('Minimal harus ada 1 simbol dalam alfabet.');
      return;
    }

    const nextCells = { ...draft.cells };
    for (const st of draft.states) {
      delete nextCells[makeTransitionKey(st, sym)];
    }

    const nextDraft: TableDraft = {
      ...draft,
      alphabet: draft.alphabet.filter((s) => s !== sym),
      cells: nextCells
    };
    setDraft(nextDraft);
    emitFromDraft(nextDraft);
  }

  function handleInitialChange(st: string) {
    const nextDraft: TableDraft = { ...draft, initial: st };
    setDraft(nextDraft);
    emitFromDraft(nextDraft);
  }

  function handleAcceptingToggle(st: string, checked: boolean) {
    const nextAccepting = checked
      ? draft.accepting.includes(st)
        ? draft.accepting
        : [...draft.accepting, st]
      : draft.accepting.filter((x) => x !== st);
    const nextDraft: TableDraft = { ...draft, accepting: nextAccepting };
    setDraft(nextDraft);
    emitFromDraft(nextDraft);
  }

  function handleCellChange(st: string, sym: string, val: string) {
    const key = makeTransitionKey(st, sym);
    const nextDraft: TableDraft = {
      ...draft,
      cells: {
        ...draft.cells,
        [key]: val
      }
    };
    setDraft(nextDraft);
    emitFromDraft(nextDraft);
  }

  const columns = [...draft.alphabet, EPSILON];

  return (
    <div className="card-body card-body-grow">
      <div className="table-toolbar">
        <div className="inline-add">
          <input
            type="text"
            className="text-input input-sm"
            placeholder="State baru (mis. q3)"
            aria-label="State baru"
            value={newStateName}
            onChange={(e) => setNewStateName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddState();
              }
            }}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="btn btn-sm btn-secondary" onClick={handleAddState}>
            + Tambah State
          </button>
        </div>

        <div className="inline-add">
          <input
            type="text"
            className="text-input input-sm"
            placeholder="Simbol baru (mis. c)"
            aria-label="Simbol baru"
            value={newSymbolName}
            onChange={(e) => setNewSymbolName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddSymbol();
              }
            }}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="btn btn-sm btn-secondary" onClick={handleAddSymbol}>
            + Tambah Simbol
          </button>
        </div>
      </div>

      {tableError && (
        <div className="alert alert-error" role="alert">
          {tableError}
        </div>
      )}

      <div className="table-scroll">
        <table className="transition-table">
          <thead>
            <tr>
              <th title="State Awal">Awal</th>
              <th title="State Akhir">Akhir</th>
              <th title="Nama State">State</th>
              {draft.alphabet.map((sym) => (
                <th key={sym} className="col-symbol">
                  <div className="th-symbol-wrap">
                    <span>{sym}</span>
                    <button
                      type="button"
                      className="mini-del-btn"
                      title={`Hapus simbol "${sym}"`}
                      onClick={() => handleDeleteSymbol(sym)}
                    >
                      ×
                    </button>
                  </div>
                </th>
              ))}
              <th className="col-symbol col-epsilon" title="Transisi Epsilon (ε)">
                {EPSILON}
              </th>
            </tr>
          </thead>
          <tbody>
            {draft.states.map((st) => (
              <tr key={st}>
                <td className="cell-center">
                  <input
                    type="radio"
                    name="fsm-table-initial"
                    checked={draft.initial === st}
                    aria-label={`Jadikan ${st} state awal`}
                    onChange={() => handleInitialChange(st)}
                  />
                </td>
                <td className="cell-center">
                  <input
                    type="checkbox"
                    checked={draft.accepting.includes(st)}
                    aria-label={`Jadikan ${st} state akhir`}
                    onChange={(e) => handleAcceptingToggle(st, e.target.checked)}
                  />
                </td>
                <td className="cell-state">
                  <div className="state-cell-wrap">
                    <span className="state-name">{st}</span>
                    <button
                      type="button"
                      className="mini-del-btn"
                      title={`Hapus state "${st}"`}
                      onClick={() => handleDeleteState(st)}
                    >
                      ×
                    </button>
                  </div>
                </td>
                {columns.map((sym) => {
                  const cellKey = makeTransitionKey(st, sym);
                  return (
                    <td key={sym}>
                      <input
                        type="text"
                        className="cell-input"
                        placeholder="—"
                        spellCheck={false}
                        aria-label={`Transisi dari ${st} dengan simbol ${sym}`}
                        value={draft.cells[cellKey] || ''}
                        onChange={(e) => handleCellChange(st, sym, e.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="table-hint">
        Pisahkan beberapa state tujuan dengan koma (misal: <code>q0, q1</code>). Perubahan langsung
        tersinkronisasi dengan Teks Formal.
      </p>
    </div>
  );
}
