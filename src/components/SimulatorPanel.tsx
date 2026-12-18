import { useMemo, useState } from 'react';
import { evaluateString, formatStateSet } from '../engine/fsmEngine';
import type { FSMDefinition, SimulationResult } from '../types/fsm';

interface SimulatorPanelProps {
  fsm: FSMDefinition | null;
  testString: string;
  simulation: SimulationResult | null;
  currentStepIndex: number;
  maxReachedStepIndex: number;
  isPlaying: boolean;
  speedMs: number;
  batchInput: string;
  onTestStringChange: (val: string) => void;
  onStartReset: () => void;
  onStepBackward: () => void;
  onStepForward: () => void;
  onRunAll: () => void;
  onToggleAutoPlay: () => void;
  onSpeedChange: (ms: number) => void;
  onJumpToStep: (stepIdx: number) => void;
  onBatchInputChange: (val: string) => void;
  onSimulateFromBatch: (str: string) => void;
}

export function SimulatorPanel({
  fsm,
  testString,
  simulation,
  currentStepIndex,
  maxReachedStepIndex,
  isPlaying,
  speedMs,
  batchInput,
  onTestStringChange,
  onStartReset,
  onStepBackward,
  onStepForward,
  onRunAll,
  onToggleAutoPlay,
  onSpeedChange,
  onJumpToStep,
  onBatchInputChange,
  onSimulateFromBatch
}: SimulatorPanelProps) {
  const [activeTab, setActiveTab] = useState<'step-sim' | 'batch-test'>('step-sim');
  const [appliedBatchText, setAppliedBatchText] = useState(batchInput);

  const simOk = simulation && simulation.ok ? simulation : null;
  const simError = simulation && !simulation.ok ? simulation.error : null;

  const totalSteps = simOk ? simOk.steps.length - 1 : 0;
  const safeIdx = simOk ? Math.min(currentStepIndex, totalSteps) : 0;
  const currentStep = simOk ? simOk.steps[safeIdx] : null;

  let bannerKind = 'status-idle';
  let bannerText = 'Siap disimulasikan.';
  let bannerIcon: 'check' | 'cross' | 'info' = 'info';

  if (!fsm) {
    bannerText = 'Perbaiki definisi mesin terlebih dahulu.';
  } else if (!simOk) {
    bannerText = 'Perbaiki string uji atau tekan "Mulai / Reset".';
  } else if (currentStep?.status === 'ACCEPTED') {
    bannerKind = 'status-accepted';
    bannerText = 'ACCEPTED — String Diterima';
    bannerIcon = 'check';
  } else if (currentStep?.status === 'REJECTED') {
    bannerKind = 'status-rejected';
    bannerText = 'REJECTED — String Ditolak';
    bannerIcon = 'cross';
  } else if (currentStep) {
    bannerKind = 'status-running';
    bannerText = `Berjalan — Siap membaca simbol '${simOk.tokens[currentStep.index]}'`;
  }

  const batchResults = useMemo(() => {
    if (!fsm) return null;
    const lines = appliedBatchText.replace(/\r\n/g, '\n').split('\n');
    let acceptedCount = 0;
    let rejectedCount = 0;
    let errorCount = 0;

    const rows = lines.map((str, idx) => {
      const res = evaluateString(fsm, str);
      if (!res.ok) errorCount += 1;
      else if (res.accepted) acceptedCount += 1;
      else rejectedCount += 1;
      return { index: idx + 1, str, res };
    });

    return {
      rows,
      total: lines.length,
      acceptedCount,
      rejectedCount,
      errorCount
    };
  }, [fsm, appliedBatchText]);

  const speedSecText = (speedMs / 1000).toFixed(2).replace('.', ',');
  const traceLimit = simOk ? Math.min(maxReachedStepIndex, totalSteps) : -1;

  return (
    <section className="sim-section" aria-labelledby="heading-simulator">
      <article className="card card-full-height">
        <header className="card-header card-header-between">
          <h2 id="heading-simulator">3. Simulator Pengujian String</h2>

          <div className="tab-bar" role="tablist" aria-label="Mode simulasi string">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'step-sim'}
              className={`tab-btn ${activeTab === 'step-sim' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('step-sim')}
            >
              Simulasi Langkah
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'batch-test'}
              className={`tab-btn ${activeTab === 'batch-test' ? 'is-active' : ''}`}
              onClick={() => {
                setAppliedBatchText(batchInput);
                setActiveTab('batch-test');
              }}
            >
              Uji Massal (Batch)
            </button>
          </div>
        </header>

        {activeTab === 'step-sim' ? (
          <div className="card-body">
            <div className="sim-top-row">
              <label htmlFor="test-string-input" className="field-group">
                <span className="field-label">String Uji</span>
                <input
                  type="text"
                  id="test-string-input"
                  className="text-input"
                  placeholder="Contoh: aabb"
                  autoComplete="off"
                  spellCheck={false}
                  value={testString}
                  onChange={(e) => onTestStringChange(e.target.value)}
                />
              </label>

              <div className="field-group">
                <span className="field-label">Pita Input</span>
                <div className="input-tape" aria-live="polite">
                  {!simOk || simOk.tokens.length === 0 ? (
                    <span className="tape-cell tape-empty">ε (string kosong)</span>
                  ) : (
                    simOk.tokens.map((tok, idx) => {
                      let cls = 'tape-cell';
                      if (idx < safeIdx) cls += ' is-consumed';
                      else if (idx === safeIdx) cls += ' is-current';
                      return (
                        <span key={idx} className={cls}>
                          {tok}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {simError && (
              <div className="alert alert-error" role="alert">
                <ul>
                  <li>{simError}</li>
                </ul>
              </div>
            )}

            <div className="sim-controls-row">
              <div className="sim-controls">
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={!fsm}
                  onClick={onStartReset}
                >
                  Mulai / Reset
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={!simOk || safeIdx <= 0}
                  onClick={onStepBackward}
                >
                  Mundur 1 Simbol
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={!simOk || safeIdx >= totalSteps}
                  onClick={onStepForward}
                >
                  Maju 1 Simbol
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-accent"
                  disabled={!simOk || safeIdx >= totalSteps}
                  onClick={onRunAll}
                >
                  Jalankan Semua
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-play ${isPlaying ? 'is-playing' : ''}`}
                  disabled={!simOk || totalSteps === 0}
                  onClick={onToggleAutoPlay}
                >
                  {isPlaying ? 'Jeda' : 'Putar Otomatis'}
                </button>
              </div>

              <label className="speed-control">
                <span className="speed-value">Kecepatan: {speedSecText} dtk</span>
                <input
                  type="range"
                  min={250}
                  max={1500}
                  step={50}
                  value={speedMs}
                  aria-label="Kecepatan putar otomatis"
                  onChange={(e) => onSpeedChange(Number(e.target.value))}
                />
              </label>
            </div>

            <div className="sim-meta">
              <span className="meta-pill">
                Langkah: {currentStep ? `${currentStep.index} / ${totalSteps}` : '-'}
              </span>
              <span className="meta-pill">
                State Aktif: {currentStep ? formatStateSet(currentStep.activeStates) : '-'}
              </span>
            </div>

            <div className={`status-banner ${bannerKind}`} role="status" aria-live="polite">
              <span className="banner-icon" aria-hidden="true">
                {bannerIcon === 'check' && (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                )}
                {bannerIcon === 'cross' && (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                )}
                {bannerIcon === 'info' && (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 8 12 12 14 14" />
                  </svg>
                )}
              </span>
              <span>{bannerText}</span>
            </div>

            <div className="trace-section">
              <h3 className="trace-heading">Jejak Eksekusi</h3>
              <ul className="trace-list">
                {!simOk || traceLimit < 0 ? (
                  <li className="trace-empty">Belum ada jejak eksekusi.</li>
                ) : (
                  simOk.steps.slice(0, traceLimit + 1).map((st) => {
                    const rowClasses = ['trace-item'];
                    if (st.index === safeIdx) rowClasses.push('is-active');
                    if (st.status === 'ACCEPTED') rowClasses.push('is-accepted');
                    if (st.status === 'REJECTED') rowClasses.push('is-rejected');

                    return (
                      <li key={st.index} className={rowClasses.join(' ')}>
                        <button
                          type="button"
                          className="trace-btn"
                          onClick={() => onJumpToStep(st.index)}
                        >
                          <span className="trace-title">
                            {st.index === 0
                              ? `Langkah 0 (Awal): ${formatStateSet(st.activeStates)}`
                              : `Langkah ${st.index} ('${st.symbol}'): ${formatStateSet(st.fromStates)} → ${formatStateSet(st.activeStates)}`}
                          </span>
                          {(st.status === 'ACCEPTED' || st.status === 'REJECTED') && (
                            <span
                              className={`trace-tag ${st.status === 'ACCEPTED' ? 'tag-acc' : 'tag-rej'}`}
                            >
                              {st.status}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          </div>
        ) : (
          <div className="card-body">
            <label htmlFor="batch-input" className="field-group">
              <span className="field-label">
                Daftar String Uji (satu string per baris; baris kosong dianggap ε)
              </span>
              <textarea
                id="batch-input"
                className="code-textarea code-textarea-sm"
                rows={5}
                spellCheck={false}
                value={batchInput}
                onChange={(e) => onBatchInputChange(e.target.value)}
              />
            </label>

            <div className="batch-toolbar">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!fsm}
                onClick={() => setAppliedBatchText(batchInput)}
              >
                Uji Semua String
              </button>
              <span className="batch-summary">
                {!batchResults
                  ? 'Mesin belum valid.'
                  : [
                      `Total: ${batchResults.total}`,
                      `Diterima: ${batchResults.acceptedCount}`,
                      `Ditolak: ${batchResults.rejectedCount}`,
                      ...(batchResults.errorCount > 0
                        ? [`Error Simbol: ${batchResults.errorCount}`]
                        : [])
                    ].join(' | ')}
              </span>
            </div>

            <div className="table-scroll">
              <table className="batch-table">
                <thead>
                  <tr>
                    <th className="col-no">No</th>
                    <th>String Uji</th>
                    <th>State Akhir</th>
                    <th>Status</th>
                    <th className="col-action">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {batchResults?.rows.map((row) => (
                    <tr key={row.index}>
                      <td className="mono">{row.index}</td>
                      <td className="mono">{row.str === '' ? 'ε (kosong)' : row.str}</td>
                      <td className="mono">
                        {row.res.ok ? formatStateSet(row.res.finalStates) : '-'}
                      </td>
                      <td>
                        {!row.res.ok ? (
                          <span
                            className="batch-badge badge-error"
                            title={row.res.error || ''}
                          >
                            ERROR
                          </span>
                        ) : row.res.accepted ? (
                          <span className="batch-badge badge-acc">ACCEPTED</span>
                        ) : (
                          <span className="batch-badge badge-rej">REJECTED</span>
                        )}
                      </td>
                      <td className="col-action">
                        <button
                          type="button"
                          className="btn btn-xs btn-secondary"
                          onClick={() => {
                            onSimulateFromBatch(row.str);
                            setActiveTab('step-sim');
                          }}
                        >
                          Simulasikan
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </article>
    </section>
  );
}
