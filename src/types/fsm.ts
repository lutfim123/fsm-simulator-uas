export type ThemeMode = 'light' | 'dark';

export type MachineType = 'DFA' | 'NFA' | 'ε-NFA';

export type SimulationStatus = 'RUNNING' | 'ACCEPTED' | 'REJECTED';

export interface TransitionRule {
  from: string;
  symbol: string;
  to: string;
}

export interface FSMDefinition {
  states: string[];
  initial: string;
  accepting: string[];
  acceptingSet: Set<string>;
  alphabet: string[];
  alphabetSet: Set<string>;
  transitions: TransitionRule[];
  transitionMap: Map<string, string[]>;
  stateOrder: Map<string, number>;
}

export type ParseResult =
  | {
      ok: true;
      fsm: FSMDefinition;
      warnings: string[];
    }
  | {
      ok: false;
      errors: string[];
    };

export interface TraversedEdge {
  from: string;
  to: string;
  symbol: string;
  isEpsilon: boolean;
}

export interface SimulationStep {
  index: number;
  symbol: string | null;
  fromStates: string[];
  activeStates: string[];
  traversedEdges: TraversedEdge[];
  status: SimulationStatus;
}

export type SimulationResult =
  | {
      ok: true;
      tokens: string[];
      steps: SimulationStep[];
    }
  | {
      ok: false;
      error: string;
    };

export interface MachineClassification {
  type: MachineType;
  reasons: string[];
}

export interface BatchEvalResult {
  ok: boolean;
  accepted: boolean;
  status: SimulationStatus | 'ERROR';
  finalStates: string[];
  error: string | null;
}

export interface Point2D {
  x: number;
  y: number;
}
