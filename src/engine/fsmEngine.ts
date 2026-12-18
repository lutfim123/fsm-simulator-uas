import type {
  BatchEvalResult,
  FSMDefinition,
  MachineClassification,
  ParseResult,
  SimulationResult,
  SimulationStep,
  TransitionRule,
  TraversedEdge
} from '../types/fsm.ts';

export const EPSILON = 'ε';

export const DEFAULT_FSM_TEXT = `#states
q0
q1
q2
#initial
q0
#accepting
q2
#alphabet
a
b
#transitions
q0:a>q0,q1
q0:b>q0
q1:b>q2`;

export const DEFAULT_BATCH_TEXT = `ab
aab
abb
b
baab
`;

function splitItems(lines: string[]): string[] {
  const items: string[] = [];
  for (const rawLine of lines) {
    const parts = rawLine
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const p of parts) {
      items.push(p);
    }
  }
  return items;
}

function uniquePreserveOrder<T>(arr: T[]): T[] {
  const seen = new Set<T>();
  const out: T[] = [];
  for (const item of arr) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function normalizeSymbol(sym: string): string {
  const trimmed = sym.trim();
  if (trimmed === '$' || trimmed === 'ε') {
    return EPSILON;
  }
  return trimmed;
}

export function formatStateSet(states: string[]): string {
  if (!states || states.length === 0) {
    return '∅ (kosong)';
  }
  return `{${states.join(', ')}}`;
}

export function makeTransitionKey(from: string, symbol: string): string {
  return `${from}\0${symbol}`;
}

export function parseFSM(text: string): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (typeof text !== 'string' || !text.trim()) {
    return {
      ok: false,
      errors: [
        'Definisi mesin masih kosong. Masukkan bagian #states, #initial, #accepting, #alphabet, dan #transitions.'
      ]
    };
  }

  type SectionName = 'states' | 'initial' | 'accepting' | 'alphabet' | 'transitions';
  const sections: Record<SectionName, Array<{ text: string; lineNum: number }> | null> = {
    states: null,
    initial: null,
    accepting: null,
    alphabet: null,
    transitions: null
  };

  const validHeaders = new Set<SectionName>([
    'states',
    'initial',
    'accepting',
    'alphabet',
    'transitions'
  ]);
  let currentSection: SectionName | null = null;

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const line = lines[idx].trim();

    if (!line || line.startsWith('//')) {
      continue;
    }

    if (line.startsWith('#')) {
      const header = line.slice(1).trim().toLowerCase() as SectionName;
      if (!validHeaders.has(header)) {
        errors.push(
          `Baris ${lineNum}: Header bagian "#${header}" tidak dikenal. Gunakan #states, #initial, #accepting, #alphabet, atau #transitions.`
        );
        currentSection = null;
        continue;
      }
      currentSection = header;
      if (sections[currentSection] === null) {
        sections[currentSection] = [];
      }
      continue;
    }

    if (!currentSection) {
      errors.push(
        `Baris ${lineNum}: Konten "${line}" berada di luar bagian mana pun. Awali dengan header seperti #states.`
      );
      continue;
    }

    sections[currentSection]!.push({ text: line, lineNum });
  }

  if (sections.states === null) {
    errors.push('Bagian #states wajib ada.');
  }
  if (sections.initial === null) {
    errors.push('Bagian #initial wajib ada.');
  }
  if (sections.alphabet === null) {
    errors.push('Bagian #alphabet wajib ada.');
  }

  if (
    errors.length > 0 &&
    (sections.states === null || sections.initial === null || sections.alphabet === null)
  ) {
    return { ok: false, errors };
  }

  const states = uniquePreserveOrder(splitItems((sections.states || []).map((l) => l.text)));
  if (states.length === 0) {
    errors.push('Himpunan #states tidak boleh kosong. Minimal harus ada 1 state.');
  }

  for (const s of states) {
    if (/[:>,]/.test(s)) {
      errors.push(`Nama state "${s}" tidak boleh mengandung karakter ':', '>', atau ','.`);
    }
  }

  const stateSet = new Set(states);

  const initialList = uniquePreserveOrder(splitItems((sections.initial || []).map((l) => l.text)));
  let initial = '';
  if (initialList.length === 0) {
    errors.push('Bagian #initial harus menentukan tepat 1 state awal.');
  } else if (initialList.length > 1) {
    errors.push(
      `Bagian #initial hanya boleh berisi 1 state awal, ditemukan ${initialList.length} (${initialList.join(', ')}).`
    );
  } else {
    initial = initialList[0];
    if (!stateSet.has(initial)) {
      errors.push(`State awal "${initial}" pada #initial tidak terdaftar di #states.`);
    }
  }

  const accepting = uniquePreserveOrder(splitItems((sections.accepting || []).map((l) => l.text)));
  for (const acc of accepting) {
    if (!stateSet.has(acc)) {
      errors.push(`State akhir "${acc}" pada #accepting tidak terdaftar di #states.`);
    }
  }
  const acceptingSet = new Set(accepting);

  const rawAlphabet = uniquePreserveOrder(splitItems((sections.alphabet || []).map((l) => l.text)));
  const alphabet: string[] = [];
  for (const sym of rawAlphabet) {
    if (sym === '$' || sym === EPSILON) {
      errors.push(
        'Simbol epsilon ("$" atau "ε") tidak boleh dimasukkan ke #alphabet. Gunakan langsung pada #transitions.'
      );
      continue;
    }
    if (/[:>,]/.test(sym)) {
      errors.push(`Simbol alfabet "${sym}" tidak boleh mengandung karakter ':', '>', atau ','.`);
      continue;
    }
    if (stateSet.has(sym)) {
      warnings.push(`Simbol alfabet "${sym}" memiliki nama yang sama dengan salah satu state.`);
    }
    alphabet.push(sym);
  }

  if (alphabet.length === 0) {
    errors.push('Bagian #alphabet harus memiliki minimal 1 simbol input.');
  }
  const alphabetSet = new Set(alphabet);

  const transitions: TransitionRule[] = [];
  const transitionMap = new Map<string, string[]>();
  const seenEdges = new Set<string>();

  for (const entry of sections.transitions || []) {
    const { text: rawTrans, lineNum } = entry;
    const colonIdx = rawTrans.indexOf(':');
    const arrowIdx = rawTrans.indexOf('>');

    if (colonIdx === -1 || arrowIdx === -1 || arrowIdx < colonIdx) {
      errors.push(
        `Baris ${lineNum}: Format transisi "${rawTrans}" tidak valid. Gunakan format stateAsal:simbol>stateTujuan (contoh: q0:a>q1).`
      );
      continue;
    }

    const fromState = rawTrans.slice(0, colonIdx).trim();
    const rawSymbolsPart = rawTrans.slice(colonIdx + 1, arrowIdx).trim();
    const rawTargetsPart = rawTrans.slice(arrowIdx + 1).trim();

    if (!fromState) {
      errors.push(`Baris ${lineNum}: State asal pada transisi "${rawTrans}" tidak boleh kosong.`);
      continue;
    }
    if (!stateSet.has(fromState)) {
      errors.push(`Baris ${lineNum}: State asal "${fromState}" tidak terdaftar di #states.`);
    }

    if (!rawSymbolsPart) {
      errors.push(`Baris ${lineNum}: Simbol input pada transisi "${rawTrans}" tidak boleh kosong.`);
      continue;
    }

    const symbols = rawSymbolsPart.split(',').map(normalizeSymbol).filter(Boolean);
    if (symbols.length === 0) {
      errors.push(`Baris ${lineNum}: Simbol input pada transisi "${rawTrans}" tidak valid.`);
      continue;
    }

    for (const sym of symbols) {
      if (sym !== EPSILON && !alphabetSet.has(sym)) {
        errors.push(`Baris ${lineNum}: Simbol "${sym}" tidak terdaftar di #alphabet.`);
      }
    }

    if (!rawTargetsPart) {
      errors.push(`Baris ${lineNum}: State tujuan pada transisi "${rawTrans}" tidak boleh kosong.`);
      continue;
    }

    const targets = rawTargetsPart
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (targets.length === 0) {
      errors.push(`Baris ${lineNum}: State tujuan pada transisi "${rawTrans}" tidak valid.`);
      continue;
    }

    for (const toState of targets) {
      if (!stateSet.has(toState)) {
        errors.push(`Baris ${lineNum}: State tujuan "${toState}" tidak terdaftar di #states.`);
      }
    }

    for (const sym of symbols) {
      const key = makeTransitionKey(fromState, sym);
      if (!transitionMap.has(key)) {
        transitionMap.set(key, []);
      }
      const bucket = transitionMap.get(key)!;
      for (const toState of targets) {
        const edgeKey = `${fromState}\0${sym}\0${toState}`;
        if (!seenEdges.has(edgeKey)) {
          seenEdges.add(edgeKey);
          bucket.push(toState);
          transitions.push({ from: fromState, symbol: sym, to: toState });
        }
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const stateOrder = new Map<string, number>();
  states.forEach((s, i) => stateOrder.set(s, i));

  return {
    ok: true,
    warnings,
    fsm: {
      states,
      initial,
      accepting,
      acceptingSet,
      alphabet,
      alphabetSet,
      transitions,
      transitionMap,
      stateOrder
    }
  };
}

export function serializeFSM(fsm: FSMDefinition): string {
  const lines: string[] = [];
  lines.push('#states');
  for (const s of fsm.states) {
    lines.push(s);
  }

  lines.push('#initial');
  if (fsm.initial) {
    lines.push(fsm.initial);
  }

  lines.push('#accepting');
  for (const acc of fsm.accepting) {
    lines.push(acc);
  }

  lines.push('#alphabet');
  for (const sym of fsm.alphabet) {
    lines.push(sym);
  }

  lines.push('#transitions');
  const symbolsWithEps = [...fsm.alphabet, EPSILON];
  for (const fromState of fsm.states) {
    for (const sym of symbolsWithEps) {
      const targets = fsm.transitionMap.get(makeTransitionKey(fromState, sym));
      if (targets && targets.length > 0) {
        lines.push(`${fromState}:${sym}>${targets.join(',')}`);
      }
    }
  }

  return lines.join('\n');
}

export function classifyMachine(fsm: FSMDefinition): MachineClassification {
  const epsilonTransitions = fsm.transitions.filter((t) => t.symbol === EPSILON);
  if (epsilonTransitions.length > 0) {
    const sample = epsilonTransitions
      .slice(0, 3)
      .map((t) => `${t.from}:${EPSILON}>${t.to}`)
      .join(', ');
    return {
      type: 'ε-NFA',
      reasons: [
        `Terdapat ${epsilonTransitions.length} transisi epsilon (${sample}${
          epsilonTransitions.length > 3 ? ', ...' : ''
        }).`
      ]
    };
  }

  const branching: string[] = [];
  const missing: string[] = [];

  for (const s of fsm.states) {
    for (const sym of fsm.alphabet) {
      const targets = fsm.transitionMap.get(makeTransitionKey(s, sym)) || [];
      if (targets.length > 1) {
        branching.push(`${s}:${sym}>${targets.join(',')}`);
      } else if (targets.length === 0) {
        missing.push(`(${s}, ${sym})`);
      }
    }
  }

  if (branching.length > 0 || missing.length > 0) {
    const reasons: string[] = [];
    if (branching.length > 0) {
      reasons.push(
        `Transisi bercabang (>1 tujuan): ${branching.slice(0, 3).join('; ')}${
          branching.length > 3 ? ', ...' : ''
        }.`
      );
    }
    if (missing.length > 0) {
      reasons.push(
        `Fungsi transisi belum lengkap untuk: ${missing.slice(0, 4).join(', ')}${
          missing.length > 4 ? ` (+${missing.length - 4} lainnya)` : ''
        }.`
      );
    }
    return {
      type: 'NFA',
      reasons
    };
  }

  return {
    type: 'DFA',
    reasons: [
      'Setiap state memiliki tepat satu transisi untuk setiap simbol alfabet dan tidak ada transisi epsilon.'
    ]
  };
}

function sortStatesByOrder(fsm: FSMDefinition, stateList: string[]): string[] {
  return uniquePreserveOrder(stateList).sort((a, b) => {
    const ia = fsm.stateOrder.has(a) ? fsm.stateOrder.get(a)! : Number.MAX_SAFE_INTEGER;
    const ib = fsm.stateOrder.has(b) ? fsm.stateOrder.get(b)! : Number.MAX_SAFE_INTEGER;
    return ia - ib;
  });
}

export function tokenizeInput(
  fsm: FSMDefinition,
  inputString: string
): { ok: true; tokens: string[] } | { ok: false; error: string } {
  const str = typeof inputString === 'string' ? inputString : '';
  if (str.length === 0) {
    return { ok: true, tokens: [] };
  }

  const sortedAlphabet = [...fsm.alphabet].sort((a, b) => b.length - a.length);
  const tokens: string[] = [];
  let pos = 0;

  while (pos < str.length) {
    let matched: string | null = null;
    for (const sym of sortedAlphabet) {
      if (str.startsWith(sym, pos)) {
        matched = sym;
        break;
      }
    }

    if (matched === null) {
      const badChar = str[pos];
      return {
        ok: false,
        error: `Simbol '${badChar}' (posisi ${pos + 1}) tidak terdapat dalam alfabet {${fsm.alphabet.join(', ')}}.`
      };
    }

    tokens.push(matched);
    pos += matched.length;
  }

  return { ok: true, tokens };
}

export function epsilonClosure(
  fsm: FSMDefinition,
  startStates: string[]
): { states: string[]; traversedEdges: TraversedEdge[] } {
  const visited = new Set<string>(startStates);
  const queue = [...startStates];
  const traversedEdges: TraversedEdge[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const nextStates = fsm.transitionMap.get(makeTransitionKey(curr, EPSILON)) || [];
    for (const next of nextStates) {
      traversedEdges.push({ from: curr, to: next, symbol: EPSILON, isEpsilon: true });
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return {
    states: sortStatesByOrder(fsm, Array.from(visited)),
    traversedEdges
  };
}

export function createSimulation(fsm: FSMDefinition, inputString: string): SimulationResult {
  const tokResult = tokenizeInput(fsm, inputString);
  if (!tokResult.ok) {
    return { ok: false, error: tokResult.error };
  }

  const tokens = tokResult.tokens;
  const steps: SimulationStep[] = [];

  const initialClosure = epsilonClosure(fsm, [fsm.initial]);
  const isZeroLen = tokens.length === 0;
  const initialAccepted = initialClosure.states.some((s) => fsm.acceptingSet.has(s));

  steps.push({
    index: 0,
    symbol: null,
    fromStates: [fsm.initial],
    activeStates: initialClosure.states,
    traversedEdges: initialClosure.traversedEdges,
    status: isZeroLen ? (initialAccepted ? 'ACCEPTED' : 'REJECTED') : 'RUNNING'
  });

  let currentStates = initialClosure.states;

  for (let i = 0; i < tokens.length; i++) {
    const sym = tokens[i];
    const directTargets: string[] = [];
    const stepEdges: TraversedEdge[] = [];

    for (const fromState of currentStates) {
      const targets = fsm.transitionMap.get(makeTransitionKey(fromState, sym)) || [];
      for (const toState of targets) {
        directTargets.push(toState);
        stepEdges.push({ from: fromState, to: toState, symbol: sym, isEpsilon: false });
      }
    }

    const closure = epsilonClosure(fsm, directTargets);
    const allEdges = stepEdges.concat(closure.traversedEdges);
    const nextStates = closure.states;
    const isLast = i === tokens.length - 1;
    const isAccepted = nextStates.some((s) => fsm.acceptingSet.has(s));

    steps.push({
      index: i + 1,
      symbol: sym,
      fromStates: currentStates,
      activeStates: nextStates,
      traversedEdges: allEdges,
      status: isLast ? (isAccepted ? 'ACCEPTED' : 'REJECTED') : 'RUNNING'
    });

    currentStates = nextStates;
  }

  return {
    ok: true,
    tokens,
    steps
  };
}

export function evaluateString(fsm: FSMDefinition, inputString: string): BatchEvalResult {
  const sim = createSimulation(fsm, inputString);
  if (!sim.ok) {
    return {
      ok: false,
      accepted: false,
      status: 'ERROR',
      finalStates: [],
      error: sim.error
    };
  }

  const lastStep = sim.steps[sim.steps.length - 1];
  return {
    ok: true,
    accepted: lastStep.status === 'ACCEPTED',
    status: lastStep.status,
    finalStates: lastStep.activeStates,
    error: null
  };
}
