import { useState } from 'react';
import type { FSMDefinition } from '../types/fsm';
import { TransitionTableEditor } from './TransitionTableEditor';

interface DefinitionPanelProps {
  rawText: string;
  fsm: FSMDefinition | null;
  syncVersion: number;
  errors: string[];
  warnings: string[];
  onRawTextChange: (nextText: string) => void;
  onApplyText: () => void;
  onTableFSMChange: (fsm: FSMDefinition, serializedText: string) => void;
}

export function DefinitionPanel({
  rawText,
  fsm,
  syncVersion,
  errors,
  warnings,
  onRawTextChange,
  onApplyText,
  onTableFSMChange
}: DefinitionPanelProps) {
  const [activeTab, setActiveTab] = useState<'formal-text' | 'transition-table'>('formal-text');

  return (
    <section className="left-column" aria-labelledby="heading-definition">
      <article className="card card-full-height">
        <header className="card-header card-header-between">
          <h2 id="heading-definition">1. Definisi Mesin</h2>

          <div className="tab-bar" role="tablist" aria-label="Mode definisi mesin">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'formal-text'}
              className={`tab-btn ${activeTab === 'formal-text' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('formal-text')}
            >
              Teks Formal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'transition-table'}
              className={`tab-btn ${activeTab === 'transition-table' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('transition-table')}
            >
              Tabel Transisi
            </button>
          </div>
        </header>

        {activeTab === 'formal-text' ? (
          <div className="card-body card-body-grow">
            <label htmlFor="fsm-definition" className="field-group field-group-grow">
              <span className="field-label">Teks Formal Tupel FSM</span>
              <textarea
                id="fsm-definition"
                className="code-textarea"
                rows={14}
                spellCheck={false}
                aria-describedby="syntax-help"
                value={rawText}
                onChange={(e) => onRawTextChange(e.target.value)}
              />
            </label>

            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={onApplyText}
            >
              Terapkan Definisi
            </button>

            {errors.length > 0 && (
              <div className="alert alert-error" role="alert">
                <ul>
                  {errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {warnings.length > 0 && (
              <div className="alert alert-warning" role="status">
                <ul>
                  {warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div id="syntax-help" className="help-box">
              <h3>Panduan Format Input</h3>
              <ul>
                <li>
                  <code>#states</code>
                  <span>Daftar nama state (satu per baris)</span>
                </li>
                <li>
                  <code>#initial</code>
                  <span>Satu state awal mesin</span>
                </li>
                <li>
                  <code>#accepting</code>
                  <span>Daftar state akhir / penerima</span>
                </li>
                <li>
                  <code>#alphabet</code>
                  <span>Simbol alfabet input yang valid</span>
                </li>
                <li>
                  <code>#transitions</code>
                  <span>
                    Aturan <code>asal:simbol&gt;tujuan1,tujuan2</code>
                  </span>
                </li>
              </ul>
            </div>
          </div>
        ) : (
          <TransitionTableEditor
            fsm={fsm}
            syncVersion={syncVersion}
            onValidFSMChange={onTableFSMChange}
          />
        )}
      </article>
    </section>
  );
}
