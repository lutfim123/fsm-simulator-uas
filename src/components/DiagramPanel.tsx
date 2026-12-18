import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { classifyMachine } from '../engine/fsmEngine';
import type {
  FSMDefinition,
  Point2D,
  SimulationStep,
  ThemeMode,
  TraversedEdge
} from '../types/fsm';
import { exportPNG, exportSVG } from '../utils/exporter';

const NODE_RADIUS = 34;
const INNER_RADIUS = 27;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;

const PALETTES = {
  light: {
    canvasBg: '#FFFFFF',
    dotGrid: '#CBD5E1',
    dotOpacity: '0.55',
    nodeFill: '#FFFFFF',
    nodeStroke: '#334155',
    nodeText: '#0F172A',
    edgeStroke: '#334155',
    edgeLabelBg: '#FFFFFF',
    edgeLabelBorder: '#E2E8F0',
    edgeLabelText: '#0F172A',
    activeFill: '#FEF08A',
    activeStroke: '#CA8A04',
    activeText: '#713F12',
    activeEdge: '#D97706',
    activeLabelBg: '#FEF08A',
    activeLabelText: '#713F12',
    acceptFill: '#BBF7D0',
    acceptStroke: '#16A34A',
    acceptText: '#166534',
    rejectFill: '#FECACA',
    rejectStroke: '#DC2626',
    rejectText: '#991B1B',
    initialColor: '#2563EB'
  },
  dark: {
    canvasBg: '#0F172A',
    dotGrid: '#1E293B',
    dotOpacity: '1',
    nodeFill: '#1E293B',
    nodeStroke: '#94A3B8',
    nodeText: '#F8FAFC',
    edgeStroke: '#94A3B8',
    edgeLabelBg: '#1E293B',
    edgeLabelBorder: '#334155',
    edgeLabelText: '#F8FAFC',
    activeFill: '#422006',
    activeStroke: '#EAB308',
    activeText: '#FEF08A',
    activeEdge: '#EAB308',
    activeLabelBg: '#422006',
    activeLabelText: '#FEF08A',
    acceptFill: '#052E16',
    acceptStroke: '#22C55E',
    acceptText: '#BBF7D0',
    rejectFill: '#450A0A',
    rejectStroke: '#EF4444',
    rejectText: '#FECACA',
    initialColor: '#60A5FA'
  }
} as const;

interface GroupedEdge {
  from: string;
  to: string;
  symbols: string[];
}

function computeStaticLayout(fsm: FSMDefinition): Map<string, Point2D> {
  const layers = new Map<string, number>();
  const queue: string[] = [];

  if (fsm.initial) {
    layers.set(fsm.initial, 0);
    queue.push(fsm.initial);
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLayer = layers.get(curr)!;
    for (const tr of fsm.transitions) {
      if (tr.from === curr && !layers.has(tr.to)) {
        layers.set(tr.to, currLayer + 1);
        queue.push(tr.to);
      }
    }
  }

  let maxLayer = 0;
  for (const l of layers.values()) {
    if (l > maxLayer) maxLayer = l;
  }

  const unvisited = fsm.states.filter((s) => !layers.has(s));
  if (unvisited.length > 0) {
    const extraLayer = layers.size > 0 ? maxLayer + 1 : 0;
    for (const s of unvisited) {
      layers.set(s, extraLayer);
    }
    maxLayer = extraLayer;
  }

  const byLayer = new Map<number, string[]>();
  for (const state of fsm.states) {
    const l = layers.get(state) || 0;
    if (!byLayer.has(l)) byLayer.set(l, []);
    byLayer.get(l)!.push(state);
  }

  const positions = new Map<string, Point2D>();
  const horizontalGap = 210;
  const verticalGap = 140;
  const startX = 140;
  const centerY = 195;

  for (let l = 0; l <= maxLayer; l++) {
    const group = byLayer.get(l) || [];
    const totalHeight = (group.length - 1) * verticalGap;
    group.forEach((state, idx) => {
      const x = startX + l * horizontalGap;
      const y = centerY - totalHeight / 2 + idx * verticalGap;
      positions.set(state, { x, y });
    });
  }

  return positions;
}

function groupEdges(fsm: FSMDefinition): GroupedEdge[] {
  const map = new Map<string, GroupedEdge>();
  for (const tr of fsm.transitions) {
    const key = `${tr.from}\0${tr.to}`;
    if (!map.has(key)) {
      map.set(key, {
        from: tr.from,
        to: tr.to,
        symbols: []
      });
    }
    const entry = map.get(key)!;
    if (!entry.symbols.includes(tr.symbol)) {
      entry.symbols.push(tr.symbol);
    }
  }
  return Array.from(map.values());
}

function isEdgeTraversed(edge: GroupedEdge, traversedEdges: TraversedEdge[]): boolean {
  if (!traversedEdges || traversedEdges.length === 0) return false;
  return traversedEdges.some(
    (te) => te.from === edge.from && te.to === edge.to && edge.symbols.includes(te.symbol)
  );
}

function computeEdgeGeometry(
  edge: GroupedEdge,
  positions: Map<string, Point2D>,
  edgeLookup: Set<string>
): { pathD: string; labelX: number; labelY: number } | null {
  const p1 = positions.get(edge.from);
  const p2 = positions.get(edge.to);
  if (!p1 || !p2) return null;

  if (edge.from === edge.to) {
    const sx = p1.x - 16;
    const sy = p1.y - NODE_RADIUS + 4;
    const ex = p1.x + 16;
    const ey = p1.y - NODE_RADIUS + 4;
    const c1x = p1.x - 36;
    const c1y = p1.y - 96;
    const c2x = p1.x + 36;
    const c2y = p1.y - 96;
    return {
      pathD: `M ${sx.toFixed(2)} ${sy.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${ex.toFixed(2)} ${ey.toFixed(2)}`,
      labelX: p1.x,
      labelY: p1.y - 88
    };
  }

  const hasReverse = edgeLookup.has(`${edge.to}\0${edge.from}`);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  if (!hasReverse) {
    const sx = p1.x + ux * NODE_RADIUS;
    const sy = p1.y + uy * NODE_RADIUS;
    const ex = p2.x - ux * (NODE_RADIUS + 2);
    const ey = p2.y - uy * (NODE_RADIUS + 2);
    const mx = (sx + ex) / 2 + nx * 16;
    const my = (sy + ey) / 2 + ny * 16;
    return {
      pathD: `M ${sx.toFixed(2)} ${sy.toFixed(2)} L ${ex.toFixed(2)} ${ey.toFixed(2)}`,
      labelX: mx,
      labelY: my
    };
  }

  const curveOffset = 38;
  const midX = (p1.x + p2.x) / 2 + nx * curveOffset;
  const midY = (p1.y + p2.y) / 2 + ny * curveOffset;

  const startDx = midX - p1.x;
  const startDy = midY - p1.y;
  const startLen = Math.hypot(startDx, startDy) || 1;
  const sx = p1.x + (startDx / startLen) * NODE_RADIUS;
  const sy = p1.y + (startDy / startLen) * NODE_RADIUS;

  const endDx = p2.x - midX;
  const endDy = p2.y - midY;
  const endLen = Math.hypot(endDx, endDy) || 1;
  const ex = p2.x - (endDx / endLen) * (NODE_RADIUS + 2);
  const ey = p2.y - (endDy / endLen) * (NODE_RADIUS + 2);

  const labelX = 0.25 * sx + 0.5 * midX + 0.25 * ex + nx * 12;
  const labelY = 0.25 * sy + 0.5 * midY + 0.25 * ey + ny * 12;

  return {
    pathD: `M ${sx.toFixed(2)} ${sy.toFixed(2)} Q ${midX.toFixed(2)} ${midY.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`,
    labelX,
    labelY
  };
}

interface DiagramPanelProps {
  fsm: FSMDefinition | null;
  currentStep: SimulationStep | null;
  theme: ThemeMode;
}

type DragMode =
  | {
      type: 'node';
      stateName: string;
      offsetX: number;
      offsetY: number;
      pointerId: number;
    }
  | {
      type: 'pan';
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
      pointerId: number;
    };

export function DiagramPanel({ fsm, currentStep, theme }: DiagramPanelProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [nodePositions, setNodePositions] = useState<Map<string, Point2D>>(() =>
    fsm ? computeStaticLayout(fsm) : new Map()
  );
  const [view, setView] = useState({ panX: 0, panY: 0, zoom: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<DragMode | null>(null);
  const hasInitialFitRef = useRef(false);

  const palette = PALETTES[theme];

  const fitToPositions = useCallback(
    (positionsMap: Map<string, Point2D>, initialName: string | null) => {
      const svgEl = svgRef.current;
      if (!svgEl || positionsMap.size === 0) return;

      const rect = svgEl.getBoundingClientRect();
      const viewW = rect.width || 720;
      const viewH = rect.height || 360;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (const [st, pos] of positionsMap.entries()) {
        const leftExtra = st === initialName ? 92 : 44;
        if (pos.x - leftExtra < minX) minX = pos.x - leftExtra;
        if (pos.x + 44 > maxX) maxX = pos.x + 44;
        if (pos.y - 100 < minY) minY = pos.y - 100;
        if (pos.y + 48 > maxY) maxY = pos.y + 48;
      }

      const contentW = Math.max(140, maxX - minX);
      const contentH = Math.max(140, maxY - minY);
      const pad = 34;

      const scaleX = (viewW - pad * 2) / contentW;
      const scaleY = (viewH - pad * 2) / contentH;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(1.15, Math.min(scaleX, scaleY)));

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      setView({
        zoom: nextZoom,
        panX: viewW / 2 - cx * nextZoom,
        panY: viewH / 2 - cy * nextZoom
      });
    },
    []
  );

  // Rekonsiliasi posisi node saat daftar state FSM berubah
  useEffect(() => {
    if (!fsm) {
      setNodePositions(new Map());
      return;
    }

    const freshLayout = computeStaticLayout(fsm);
    let hadExisting = false;
    const merged = new Map<string, Point2D>();

    setNodePositions((prev) => {
      for (const st of fsm.states) {
        const existing = prev.get(st);
        if (existing) {
          merged.set(st, existing);
          hadExisting = true;
        } else {
          merged.set(st, freshLayout.get(st)!);
        }
      }
      return merged;
    });

    if (!hadExisting || !hasInitialFitRef.current) {
      hasInitialFitRef.current = true;
      requestAnimationFrame(() => {
        fitToPositions(merged.size > 0 ? merged : freshLayout, fsm.initial);
      });
    }
  }, [fsm, fitToPositions]);

  const zoomAt = useCallback((factor: number, clientX: number, clientY: number) => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    setView((prev) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
      if (Math.abs(nextZoom - prev.zoom) < 0.001) return prev;
      const worldX = (localX - prev.panX) / prev.zoom;
      const worldY = (localY - prev.panY) / prev.zoom;
      return {
        zoom: nextZoom,
        panX: localX - worldX * nextZoom,
        panY: localY - worldY * nextZoom
      };
    });
  }, []);

  // Non-passive wheel zoom pada kanvas SVG
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const onWheel = (e: WheelEvent) => {
      if (!fsm) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      zoomAt(factor, e.clientX, e.clientY);
    };

    svgEl.addEventListener('wheel', onWheel, { passive: false });
    return () => svgEl.removeEventListener('wheel', onWheel);
  }, [fsm, zoomAt]);

  function zoomCenter(factor: number) {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function handleAutoLayout() {
    if (!fsm) return;
    const fresh = computeStaticLayout(fsm);
    setNodePositions(fresh);
    fitToPositions(fresh, fsm.initial);
  }

  function handleResetView() {
    if (!fsm) return;
    fitToPositions(nodePositions, fsm.initial);
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !fsm || !svgRef.current) return;
    const target = e.target as Element;
    const nodeGroup = target.closest('.fsm-node');
    const rect = svgRef.current.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    if (nodeGroup) {
      const stateName = nodeGroup.getAttribute('data-state');
      if (!stateName) return;
      const pos = nodePositions.get(stateName);
      if (!pos) return;
      const worldX = (localX - view.panX) / view.zoom;
      const worldY = (localY - view.panY) / view.zoom;
      dragRef.current = {
        type: 'node',
        stateName,
        offsetX: pos.x - worldX,
        offsetY: pos.y - worldY,
        pointerId: e.pointerId
      };
    } else {
      dragRef.current = {
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: view.panX,
        startPanY: view.panY,
        pointerId: e.pointerId
      };
    }

    svgRef.current.setPointerCapture(e.pointerId);
    setIsDragging(true);
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId || !svgRef.current) return;

    if (drag.type === 'node') {
      const rect = svgRef.current.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      const worldX = (localX - view.panX) / view.zoom;
      const worldY = (localY - view.panY) / view.zoom;

      setNodePositions((prev) => {
        const next = new Map(prev);
        next.set(drag.stateName, {
          x: worldX + drag.offsetX,
          y: worldY + drag.offsetY
        });
        return next;
      });
    } else {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      setView((prev) => ({
        ...prev,
        panX: drag.startPanX + dx,
        panY: drag.startPanY + dy
      }));
    }
  }

  function handlePointerEnd(e: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Abaikan jika pointer capture sudah lepas
    }
    dragRef.current = null;
    setIsDragging(false);
  }

  const classification = useMemo(() => (fsm ? classifyMachine(fsm) : null), [fsm]);
  const edges = useMemo(() => (fsm ? groupEdges(fsm) : []), [fsm]);
  const edgeLookup = useMemo(
    () => new Set(edges.map((ed) => `${ed.from}\0${ed.to}`)),
    [edges]
  );

  const activeSet = useMemo(
    () => new Set(currentStep ? currentStep.activeStates : []),
    [currentStep]
  );
  const traversedEdges = currentStep ? currentStep.traversedEdges : [];
  const simStatus = currentStep ? currentStep.status : null;

  let badgeClass = 'badge-neutral';
  if (classification?.type === 'DFA') badgeClass = 'badge-dfa';
  else if (classification?.type === 'NFA') badgeClass = 'badge-nfa';
  else if (classification?.type === 'ε-NFA') badgeClass = 'badge-enfa';

  const initPos = fsm && fsm.initial ? nodePositions.get(fsm.initial) : undefined;

  return (
    <section aria-labelledby="heading-diagram">
      <article className="card">
        <header className="card-header card-header-between">
          <div className="diagram-title-wrap">
            <h2 id="heading-diagram">2. Visualisasi Diagram Grafis</h2>
            <span className={`machine-badge ${badgeClass}`}>
              {classification ? classification.type : 'Tidak Valid'}
            </span>
          </div>

          <div className="diagram-toolbar">
            <div className="zoom-group" role="group" aria-label="Kontrol zoom diagram">
              <button
                type="button"
                className="zoom-btn"
                aria-label="Perkecil diagram"
                title="Perkecil"
                onClick={() => zoomCenter(1 / 1.18)}
              >
                −
              </button>
              <span className="zoom-label">{Math.round(view.zoom * 100)}%</span>
              <button
                type="button"
                className="zoom-btn"
                aria-label="Perbesar diagram"
                title="Perbesar"
                onClick={() => zoomCenter(1.18)}
              >
                +
              </button>
            </div>

            <button type="button" className="btn btn-xs btn-secondary" onClick={handleResetView}>
              Pas Layar
            </button>
            <button type="button" className="btn btn-xs btn-secondary" onClick={handleAutoLayout}>
              Auto-Layout
            </button>

            <span className="toolbar-sep" aria-hidden="true" />

            <button
              type="button"
              className="btn btn-xs btn-secondary"
              disabled={!fsm}
              onClick={() => {
                if (svgRef.current && fsm) {
                  exportSVG(svgRef.current, palette.canvasBg, 'fsm-diagram.svg');
                }
              }}
            >
              Ekspor SVG
            </button>
            <button
              type="button"
              className="btn btn-xs btn-secondary"
              disabled={!fsm}
              onClick={() => {
                if (svgRef.current && fsm) {
                  void exportPNG(svgRef.current, palette.canvasBg, 'fsm-diagram.png');
                }
              }}
            >
              Ekspor PNG
            </button>
          </div>
        </header>

        <div className="machine-reason-bar">
          <strong>Deteksi Tipe Mesin:</strong>{' '}
          <span>
            {classification
              ? classification.reasons.join(' ')
              : 'Perbaiki definisi mesin untuk mendeteksi tipe.'}
          </span>
        </div>

        <div className="svg-wrapper">
          <svg
            ref={svgRef}
            className="fsm-svg"
            role="img"
            aria-label="Diagram Transisi Finite State Machine Interaktif"
            style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
          >
            {fsm && fsm.states.length > 0 && (
              <>
                <defs>
                  <pattern
                    id="dot-grid"
                    width="20"
                    height="20"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle
                      cx="10"
                      cy="10"
                      r="1"
                      fill={palette.dotGrid}
                      opacity={palette.dotOpacity}
                    />
                  </pattern>

                  <marker
                    id="arrow-normal"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={palette.edgeStroke} />
                  </marker>
                  <marker
                    id="arrow-active"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={palette.activeEdge} />
                  </marker>
                  <marker
                    id="arrow-initial"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={palette.initialColor} />
                  </marker>
                </defs>

                <rect
                  className="fsm-grid-bg"
                  width="100%"
                  height="100%"
                  fill="url(#dot-grid)"
                />

                <g
                  className="fsm-viewport"
                  transform={`translate(${view.panX.toFixed(2)}, ${view.panY.toFixed(2)}) scale(${view.zoom.toFixed(4)})`}
                >
                  <g className="fsm-edges">
                    {edges.map((edge) => {
                      const geom = computeEdgeGeometry(edge, nodePositions, edgeLookup);
                      if (!geom) return null;
                      const active = isEdgeTraversed(edge, traversedEdges);
                      const labelText = edge.symbols.join(', ');
                      const pillWidth = Math.max(26, labelText.length * 8.2 + 16);
                      const key = `${edge.from}->${edge.to}`;

                      return (
                        <g key={key}>
                          <path
                            d={geom.pathD}
                            fill="none"
                            stroke={active ? palette.activeEdge : palette.edgeStroke}
                            strokeWidth={active ? '2.5' : '1.9'}
                            markerEnd={active ? 'url(#arrow-active)' : 'url(#arrow-normal)'}
                          />
                          <rect
                            x={(geom.labelX - pillWidth / 2).toFixed(2)}
                            y={(geom.labelY - 11).toFixed(2)}
                            width={pillWidth.toFixed(2)}
                            height="22"
                            rx="6"
                            fill={active ? palette.activeLabelBg : palette.edgeLabelBg}
                            stroke={active ? palette.activeEdge : palette.edgeLabelBorder}
                            strokeWidth="1"
                          />
                          <text
                            x={geom.labelX.toFixed(2)}
                            y={(geom.labelY + 4).toFixed(2)}
                            textAnchor="middle"
                            fontFamily='"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
                            fontSize="12"
                            fontWeight={active ? '600' : '500'}
                            fill={active ? palette.activeLabelText : palette.edgeLabelText}
                          >
                            {labelText}
                          </text>
                        </g>
                      );
                    })}

                    {initPos && (
                      <g>
                        <line
                          x1={(initPos.x - NODE_RADIUS - 54).toFixed(2)}
                          y1={initPos.y.toFixed(2)}
                          x2={(initPos.x - NODE_RADIUS - 2).toFixed(2)}
                          y2={initPos.y.toFixed(2)}
                          stroke={palette.initialColor}
                          strokeWidth="2.2"
                          markerEnd="url(#arrow-initial)"
                        />
                        <text
                          x={(initPos.x - NODE_RADIUS - 32).toFixed(2)}
                          y={(initPos.y - 12).toFixed(2)}
                          textAnchor="middle"
                          fontFamily='"Inter", system-ui, -apple-system, sans-serif'
                          fontSize="12"
                          fontWeight="600"
                          fill={palette.initialColor}
                        >
                          Awal
                        </text>
                      </g>
                    )}
                  </g>

                  <g className="fsm-nodes">
                    {fsm.states.map((stateName) => {
                      const pos = nodePositions.get(stateName);
                      if (!pos) return null;
                      const isAccepting = fsm.acceptingSet.has(stateName);
                      const isActive = activeSet.has(stateName);

                      let fill: string = palette.nodeFill;
                      let stroke: string = palette.nodeStroke;
                      let strokeWidth = '2';
                      let textColor: string = palette.nodeText;

                      if (isActive) {
                        if (simStatus === 'ACCEPTED' && isAccepting) {
                          fill = palette.acceptFill;
                          stroke = palette.acceptStroke;
                          strokeWidth = '2.5';
                          textColor = palette.acceptText;
                        } else if (simStatus === 'REJECTED') {
                          fill = palette.rejectFill;
                          stroke = palette.rejectStroke;
                          strokeWidth = '2.5';
                          textColor = palette.rejectText;
                        } else {
                          fill = palette.activeFill;
                          stroke = palette.activeStroke;
                          strokeWidth = '2.5';
                          textColor = palette.activeText;
                        }
                      }

                      return (
                        <g
                          key={stateName}
                          className="fsm-node"
                          data-state={stateName}
                          style={{ cursor: 'grab' }}
                        >
                          <circle
                            cx={pos.x.toFixed(2)}
                            cy={pos.y.toFixed(2)}
                            r={NODE_RADIUS}
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={strokeWidth}
                          />
                          {isAccepting && (
                            <circle
                              cx={pos.x.toFixed(2)}
                              cy={pos.y.toFixed(2)}
                              r={INNER_RADIUS}
                              fill="none"
                              stroke={stroke}
                              strokeWidth="1.8"
                            />
                          )}
                          <text
                            x={pos.x.toFixed(2)}
                            y={(pos.y + 5).toFixed(2)}
                            textAnchor="middle"
                            fontFamily='"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
                            fontSize={stateName.length > 4 ? '12' : '15'}
                            fontWeight="600"
                            fill={textColor}
                            style={{ pointerEvents: 'none', userSelect: 'none' }}
                          >
                            {stateName}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </g>
              </>
            )}
          </svg>
        </div>

        <footer className="diagram-footer">
          <div className="legend" aria-label="Legenda warna diagram">
            <span className="legend-item">
              <span className="swatch swatch-normal" /> Biasa
            </span>
            <span className="legend-item">
              <span className="swatch swatch-accepting">
                <span />
              </span>{' '}
              Akhir (Lingkaran Ganda)
            </span>
            <span className="legend-item">
              <span className="swatch swatch-initial" /> Awal
            </span>
            <span className="legend-item">
              <span className="swatch swatch-active" /> Aktif
            </span>
            <span className="legend-item">
              <span className="swatch swatch-accepted" /> Diterima
            </span>
            <span className="legend-item">
              <span className="swatch swatch-rejected" /> Ditolak
            </span>
          </div>
          <span className="drag-tip">Seret node untuk memindah, gulir untuk zoom</span>
        </footer>
      </article>
    </section>
  );
}
