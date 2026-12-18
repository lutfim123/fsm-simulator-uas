import { useEffect, useMemo, useRef, useState } from 'react';
import { DefinitionPanel } from './components/DefinitionPanel';
import { DiagramPanel } from './components/DiagramPanel';
import { Header } from './components/Header';
import { SimulatorPanel } from './components/SimulatorPanel';
import {
  createSimulation,
  DEFAULT_BATCH_TEXT,
  DEFAULT_FSM_TEXT,
  parseFSM
} from './engine/fsmEngine';
import type { FSMDefinition, ThemeMode } from './types/fsm';

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('fsm-theme');
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function App() {
  const initialParsed = useMemo(() => parseFSM(DEFAULT_FSM_TEXT), []);

  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [rawText, setRawText] = useState(DEFAULT_FSM_TEXT);
  const [fsm, setFsm] = useState<FSMDefinition | null>(
    initialParsed.ok ? initialParsed.fsm : null
  );
  const [parseErrors, setParseErrors] = useState<string[]>(
    initialParsed.ok ? [] : initialParsed.errors
  );
  const [parseWarnings, setParseWarnings] = useState<string[]>(
    initialParsed.ok ? initialParsed.warnings : []
  );
  const [syncVersion, setSyncVersion] = useState(0);

  const [testString, setTestString] = useState('aab');
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [maxReachedStepIndex, setMaxReachedStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(700);
  const [batchInput, setBatchInput] = useState(DEFAULT_BATCH_TEXT);

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('fsm-theme', theme);
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, [theme]);

  const simulation = useMemo(() => {
    if (!fsm) return null;
    return createSimulation(fsm, testString);
  }, [fsm, testString]);

  const totalSteps = simulation && simulation.ok ? simulation.steps.length - 1 : 0;
  const safeStepIndex = Math.min(currentStepIndex, totalSteps);
  const currentStep =
    simulation && simulation.ok ? simulation.steps[safeStepIndex] : null;

  useEffect(() => {
    if (!isPlaying) return;
    if (!simulation || !simulation.ok || totalSteps === 0) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      setCurrentStepIndex((prev) => {
        const next = prev + 1;
        setMaxReachedStepIndex((prevMax) => Math.max(prevMax, Math.min(next, totalSteps)));
        if (next >= totalSteps) {
          setIsPlaying(false);
          return totalSteps;
        }
        return next;
      });
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, simulation, totalSteps, speedMs]);

  function resetSimulationProgress() {
    setIsPlaying(false);
    setCurrentStepIndex(0);
    setMaxReachedStepIndex(0);
  }

  function handleRawTextChange(nextText: string) {
    setRawText(nextText);
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      const parsed = parseFSM(nextText);
      if (parsed.ok) {
        setFsm(parsed.fsm);
        setParseErrors([]);
        setParseWarnings(parsed.warnings);
        setSyncVersion((v) => v + 1);
        resetSimulationProgress();
      }
    }, 280);
  }

  function handleApplyText() {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    const parsed = parseFSM(rawText);
    if (!parsed.ok) {
      setFsm(null);
      setParseErrors(parsed.errors);
      setParseWarnings([]);
      resetSimulationProgress();
      return;
    }
    setFsm(parsed.fsm);
    setParseErrors([]);
    setParseWarnings(parsed.warnings);
    setSyncVersion((v) => v + 1);
    resetSimulationProgress();
  }

  function handleTableFSMChange(nextFsm: FSMDefinition, serializedText: string) {
    setFsm(nextFsm);
    setRawText(serializedText);
    setParseErrors([]);
    setParseWarnings([]);
    resetSimulationProgress();
  }

  function handleTestStringChange(val: string) {
    setTestString(val);
    resetSimulationProgress();
  }

  function handleStepForward() {
    setIsPlaying(false);
    if (!simulation || !simulation.ok) return;
    const next = Math.min(safeStepIndex + 1, totalSteps);
    setCurrentStepIndex(next);
    setMaxReachedStepIndex((m) => Math.max(m, next));
  }

  function handleStepBackward() {
    setIsPlaying(false);
    if (!simulation || !simulation.ok) return;
    setCurrentStepIndex(Math.max(0, safeStepIndex - 1));
  }

  function handleRunAll() {
    setIsPlaying(false);
    if (!simulation || !simulation.ok) return;
    setCurrentStepIndex(totalSteps);
    setMaxReachedStepIndex(totalSteps);
  }

  function handleToggleAutoPlay() {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (!simulation || !simulation.ok || totalSteps === 0) return;
    if (safeStepIndex >= totalSteps) {
      setCurrentStepIndex(0);
      setMaxReachedStepIndex(0);
    }
    setIsPlaying(true);
  }

  return (
    <div className="app-shell">
      <Header
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <main className="main-grid">
        <DefinitionPanel
          rawText={rawText}
          fsm={fsm}
          syncVersion={syncVersion}
          errors={parseErrors}
          warnings={parseWarnings}
          onRawTextChange={handleRawTextChange}
          onApplyText={handleApplyText}
          onTableFSMChange={handleTableFSMChange}
        />

        <div className="right-column">
          <DiagramPanel fsm={fsm} currentStep={currentStep} theme={theme} />

          <SimulatorPanel
            fsm={fsm}
            testString={testString}
            simulation={simulation}
            currentStepIndex={safeStepIndex}
            maxReachedStepIndex={maxReachedStepIndex}
            isPlaying={isPlaying}
            speedMs={speedMs}
            batchInput={batchInput}
            onTestStringChange={handleTestStringChange}
            onStartReset={resetSimulationProgress}
            onStepBackward={handleStepBackward}
            onStepForward={handleStepForward}
            onRunAll={handleRunAll}
            onToggleAutoPlay={handleToggleAutoPlay}
            onSpeedChange={setSpeedMs}
            onJumpToStep={(idx) => {
              setIsPlaying(false);
              setCurrentStepIndex(idx);
            }}
            onBatchInputChange={setBatchInput}
            onSimulateFromBatch={(str) => {
              setTestString(str);
              resetSimulationProgress();
            }}
          />
        </div>
      </main>
    </div>
  );
}
